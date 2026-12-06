const request = require('supertest');
const bcrypt = require('bcryptjs');
const { openDatabase } = require('../src/db');
const { createApp } = require('../src/app');
const { createToken } = require('../src/auth');
const { SAFETY_RULES } = require('../src/ai/prompts');

const JWT_SECRET = 'test-secret';
// Monday 30 Nov – Sunday 6 Dec 2026.
const WEEK = '2026-12-02';

// Stands in for the AI module and remembers what it was sent.
function createFakeAi({ fail = false } = {}) {
  const calls = [];
  return {
    provider: 'fake',
    calls,
    async generateSummary(input) {
      calls.push(input);
      if (fail) {
        throw new Error('provider down');
      }
      return `Summary for ${input.audience}`;
    },
  };
}

describe('M8 Summary API (/api/children/:childId/summary)', () => {
  let db;
  let ai;
  let app;
  let parent;
  let otherParent;
  let specialist;
  let unlinkedSpecialist;
  let childUser;
  let child;
  let ids;

  beforeEach(() => {
    db = openDatabase(':memory:');
    ai = createFakeAi();
    app = createApp(db, { jwtSecret: JWT_SECRET, aiClient: ai });
    const hash = bcrypt.hashSync('pass123', 4);

    const insertUser = db.prepare(
      'INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)'
    );
    const makeUser = (name, email, role) => ({
      id: insertUser.run(name, email, hash, role).lastInsertRowid,
      role,
    });
    parent = makeUser('Ayse Parent', 'parent@test.com', 'parent');
    otherParent = makeUser('Mehmet Other', 'other@test.com', 'parent');
    specialist = makeUser('Dr. Can', 'spec@test.com', 'specialist');
    unlinkedSpecialist = makeUser('Dr. Zeynep', 'unlinked@test.com', 'specialist');
    childUser = makeUser('Deniz Child', 'child@test.com', 'child');

    const insertChild = db.prepare(
      'INSERT INTO children (parent_id, user_id, name) VALUES (?, ?, ?)'
    );
    child = { id: insertChild.run(parent.id, childUser.id, 'Deniz').lastInsertRowid };
    const otherChildId = insertChild.run(otherParent.id, null, 'Ece').lastInsertRowid;
    db.prepare(
      'INSERT INTO specialist_links (child_id, specialist_id, specialist_type) VALUES (?, ?, ?)'
    ).run(child.id, specialist.id, 'Speech therapist');

    const insertTask = db.prepare(
      `INSERT INTO tasks (title, description, development_area, due_date, status, child_id, assigned_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );
    const insertEntry = db.prepare(
      `INSERT INTO entries (child_id, specialist_id, entry_date, entry_type, development_area, title, notes)
       VALUES (?, ?, ?, 'session', ?, ?, ?)`
    );
    ids = {
      doneTask: insertTask.run('Read a book', 'One chapter', 'Language', '2026-12-01', 'done', child.id, parent.id).lastInsertRowid,
      openTask: insertTask.run('Count to 50', null, 'Cognitive', '2026-12-06', 'pending', child.id, specialist.id).lastInsertRowid,
      lastWeekTask: insertTask.run('Old task', null, 'Motor', '2026-11-29', 'done', child.id, parent.id).lastInsertRowid,
      otherChildTask: insertTask.run('Other child task', null, 'Motor', '2026-12-02', 'pending', otherChildId, otherParent.id).lastInsertRowid,
      entry: insertEntry.run(child.id, specialist.id, '2026-12-03', 'Language', 'Speech session', 'Used short sentences.').lastInsertRowid,
      nextWeekEntry: insertEntry.run(child.id, specialist.id, '2026-12-07', 'Social', 'Next week entry', 'Later.').lastInsertRowid,
    };
  });

  afterEach(() => {
    db.close();
  });

  function getSummary(user, week = WEEK, childId = child.id) {
    return request(app)
      .get(`/api/children/${childId}/summary?week=${week}`)
      .set({ Authorization: `Bearer ${createToken(user, JWT_SECRET)}` });
  }

  test('a parent gets the weekly summary with its label and sources (FR-M8-01, FR-M8-03, FR-M8-04)', async () => {
    const res = await getSummary(parent);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      weekStart: '2026-11-30',
      weekEnd: '2026-12-06',
      audience: 'parent',
      label: 'AI-generated',
      provider: 'fake',
      summary: 'Summary for parent',
      sources: {
        tasks: [
          { id: ids.doneTask, title: 'Read a book', dueDate: '2026-12-01', status: 'done' },
          { id: ids.openTask, title: 'Count to 50', dueDate: '2026-12-06', status: 'pending' },
        ],
        entries: [{ id: ids.entry, title: 'Speech session', entryDate: '2026-12-03' }],
      },
    });
    expect(res.body.generatedAt).toEqual(expect.any(String));
  });

  test("sends the AI only this child's records of the week, without people's names (FR-M8-05)", async () => {
    await getSummary(specialist);

    expect(ai.calls).toHaveLength(1);
    const { recordsText, tasks, entries } = ai.calls[0];
    expect(tasks.map((task) => task.id)).toEqual([ids.doneTask, ids.openTask]);
    expect(entries.map((entry) => entry.id)).toEqual([ids.entry]);
    expect(recordsText).toContain(`[T${ids.doneTask}] Read a book`);
    expect(recordsText).toContain(`[E${ids.entry}] Speech session`);
    for (const hidden of ['Old task', 'Other child task', 'Next week entry', 'Ayse', 'Dr. Can', 'Deniz']) {
      expect(recordsText).not.toContain(hidden);
    }
  });

  test('uses different prompts for parents and specialists (FR-M8-02)', async () => {
    await getSummary(parent);
    await getSummary(specialist);

    const [forParent, forSpecialist] = ai.calls;
    expect(forParent.audience).toBe('parent');
    expect(forSpecialist.audience).toBe('specialist');
    expect(forParent.systemPrompt).toContain('help a parent');
    expect(forSpecialist.systemPrompt).toContain('help a specialist');
    expect(forParent.systemPrompt).not.toBe(forSpecialist.systemPrompt);
  });

  test('every prompt says not to decide or suggest a diagnosis or treatment (FR-M8-06)', async () => {
    await getSummary(parent);
    await getSummary(specialist);

    for (const { systemPrompt } of ai.calls) {
      for (const rule of SAFETY_RULES) {
        expect(systemPrompt).toContain(rule);
      }
      expect(systemPrompt).toMatch(/diagnosis/);
      expect(systemPrompt).toMatch(/suggestion/);
    }
  });

  test('rejects summary requests made with a child account (FR-M8-07)', async () => {
    const res = await getSummary(childUser);

    expect(res.status).toBe(403);
    expect(ai.calls).toHaveLength(0);
  });

  test('rejects users who are not linked to the child, without calling the AI', async () => {
    const unlinked = await getSummary(unlinkedSpecialist);
    const otherFamily = await getSummary(otherParent);
    const noLogin = await request(app).get(`/api/children/${child.id}/summary`);

    expect(unlinked.status).toBe(403);
    expect(otherFamily.status).toBe(403);
    expect(noLogin.status).toBe(401);
    expect(ai.calls).toHaveLength(0);
  });

  test('returns no summary and does not call the AI for a week without records', async () => {
    const res = await getSummary(parent, '2026-10-14');

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      weekStart: '2026-10-12',
      summary: null,
      sources: { tasks: [], entries: [] },
    });
    expect(ai.calls).toHaveLength(0);
  });

  test('rejects an invalid week', async () => {
    const res = await getSummary(parent, '2026-13-01');

    expect(res.status).toBe(400);
    expect(ai.calls).toHaveLength(0);
  });

  test('answers 502 when the AI service fails', async () => {
    const failingAi = createFakeAi({ fail: true });
    app = createApp(db, { jwtSecret: JWT_SECRET, aiClient: failingAi });
    const errorLog = jest.spyOn(console, 'error').mockImplementation(() => {});

    const res = await getSummary(parent);

    expect(res.status).toBe(502);
    expect(res.body.error).toBe('The AI summary could not be created. Please try again later.');
    expect(errorLog).toHaveBeenCalled();
    errorLog.mockRestore();
  });

  test('uses the mock AI when no AI key is set (NFR-04)', async () => {
    const saved = { ...process.env };
    delete process.env.AI_PROVIDER;
    delete process.env.GEMINI_API_KEY;
    try {
      app = createApp(db, { jwtSecret: JWT_SECRET });

      const res = await getSummary(parent);

      expect(res.status).toBe(200);
      expect(res.body.provider).toBe('mock');
      expect(res.body.summary).toContain(`[T${ids.doneTask}]`);
      expect(res.body.summary).toContain('öneri');
    } finally {
      process.env = saved;
    }
  });
});
