const request = require('supertest');
const bcrypt = require('bcryptjs');
const { openDatabase } = require('../src/db');
const { createApp } = require('../src/app');
const { createToken } = require('../src/auth');
const { getWeek } = require('../src/statistics');

const JWT_SECRET = 'test-secret';

describe('getWeek', () => {
  test.each([
    ['2026-11-30', '2026-11-30'], // Monday
    ['2026-12-02', '2026-11-30'], // Wednesday
    ['2026-12-06', '2026-11-30'], // Sunday
    ['2026-12-07', '2026-12-07'], // next Monday
    ['2027-01-01', '2026-12-28'], // across the new year
  ])('%s is in the week starting %s', (day, monday) => {
    expect(getWeek(day).weekStart).toBe(monday);
  });

  test('a week runs from Monday to Sunday', () => {
    expect(getWeek('2026-12-02')).toEqual({ weekStart: '2026-11-30', weekEnd: '2026-12-06' });
  });

  test.each(['2026-02-30', '30-11-2026', 'last week', ''])('rejects "%s"', (day) => {
    expect(getWeek(day)).toBeNull();
  });

  test('uses the current week when no day is given', () => {
    const { weekStart, weekEnd } = getWeek(undefined);
    const today = new Date().toISOString().slice(0, 10);
    expect(weekStart <= today && today <= weekEnd).toBe(true);
  });
});

describe('M7 Weekly statistics API (/api/children/:childId/statistics/weekly)', () => {
  let db;
  let app;
  let parent;
  let otherParent;
  let specialist;
  let unlinkedSpecialist;
  let childUser;
  let child;
  let otherChild;

  beforeEach(() => {
    db = openDatabase(':memory:');
    app = createApp(db, { jwtSecret: JWT_SECRET });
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
    otherChild = { id: insertChild.run(otherParent.id, null, 'Ege').lastInsertRowid };

    db.prepare(
      'INSERT INTO specialist_links (child_id, specialist_id, specialist_type) VALUES (?, ?, ?)'
    ).run(child.id, specialist.id, 'Psychologist');
  });

  afterEach(() => {
    db.close();
  });

  function authHeader(user) {
    return { Authorization: `Bearer ${createToken(user, JWT_SECRET)}` };
  }

  function addTask(childId, area, dueDate, status = 'pending') {
    return db
      .prepare(
        `INSERT INTO tasks (title, development_area, due_date, status, child_id, assigned_by)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(`Task ${area} ${dueDate}`, area, dueDate, status, childId, parent.id).lastInsertRowid;
  }

  // week: any day of the week, or null to leave ?week out. (undefined would
  // take the default value, so it cannot mean "no week".)
  function getStats(user, week = '2026-11-30', childId = child.id) {
    const query = week === null ? '' : `?week=${week}`;
    return request(app)
      .get(`/api/children/${childId}/statistics/weekly${query}`)
      .set(authHeader(user));
  }

  test('calculates the overall and per-area completion rate (FR-M7-01, FR-M7-02)', async () => {
    addTask(child.id, 'Language', '2026-11-30', 'done');
    addTask(child.id, 'Language', '2026-12-02');
    addTask(child.id, 'Motor', '2026-12-03', 'done');
    addTask(child.id, 'Motor', '2026-12-04', 'done');
    addTask(child.id, 'Social', '2026-12-05');

    const res = await getStats(parent);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      weekStart: '2026-11-30',
      weekEnd: '2026-12-06',
      total: 5,
      done: 3,
      completionRate: 60,
      byArea: [
        { developmentArea: 'Language', total: 2, done: 1, completionRate: 50 },
        { developmentArea: 'Motor', total: 2, done: 2, completionRate: 100 },
        { developmentArea: 'Social', total: 1, done: 0, completionRate: 0 },
      ],
    });
  });

  test('rounds the rate to a whole percent', async () => {
    addTask(child.id, 'Language', '2026-12-01', 'done');
    addTask(child.id, 'Language', '2026-12-01');
    addTask(child.id, 'Language', '2026-12-01');

    const res = await getStats(parent);

    expect(res.body.completionRate).toBe(33);
  });

  test('counts Monday to Sunday only', async () => {
    addTask(child.id, 'Language', '2026-11-29', 'done'); // Sunday before
    addTask(child.id, 'Language', '2026-11-30'); // Monday
    addTask(child.id, 'Language', '2026-12-06', 'done'); // Sunday
    addTask(child.id, 'Language', '2026-12-07', 'done'); // next Monday

    const res = await getStats(parent);

    expect(res.body.total).toBe(2);
    expect(res.body.done).toBe(1);
  });

  test('any day of the week gives the same week (FR-M7-06)', async () => {
    addTask(child.id, 'Language', '2026-12-01', 'done');

    const res = await getStats(parent, '2026-12-04');

    expect(res.body.weekStart).toBe('2026-11-30');
    expect(res.body.total).toBe(1);
  });

  test('another week shows that week only (FR-M7-06)', async () => {
    addTask(child.id, 'Language', '2026-12-01', 'done');
    addTask(child.id, 'Motor', '2026-11-25');

    const res = await getStats(parent, '2026-11-23');

    expect(res.body).toMatchObject({ weekStart: '2026-11-23', total: 1, done: 0 });
    expect(res.body.byArea).toEqual([
      { developmentArea: 'Motor', total: 1, done: 0, completionRate: 0 },
    ]);
  });

  test('a week without tasks has no rate instead of dividing by zero', async () => {
    const res = await getStats(parent);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ total: 0, done: 0, completionRate: null, byArea: [] });
  });

  test('uses the current week when no week is given', async () => {
    const res = await getStats(parent, null);
    const today = new Date().toISOString().slice(0, 10);

    expect(res.status).toBe(200);
    expect(res.body.weekStart).toBe(getWeek(undefined).weekStart);
    expect(res.body.weekStart <= today && today <= res.body.weekEnd).toBe(true);
  });

  test('does not count the tasks of another child', async () => {
    addTask(child.id, 'Language', '2026-12-01', 'done');
    addTask(otherChild.id, 'Language', '2026-12-01');

    const res = await getStats(parent);

    expect(res.body).toMatchObject({ total: 1, done: 1, completionRate: 100 });
  });

  test('changes as soon as the child marks a task as done (FR-M7-04)', async () => {
    const taskId = addTask(child.id, 'Language', '2026-12-01');
    addTask(child.id, 'Language', '2026-12-02');

    const before = await getStats(parent);
    await request(app)
      .patch(`/api/children/${child.id}/tasks/${taskId}`)
      .set(authHeader(childUser))
      .send({ status: 'done' })
      .expect(200);
    const after = await getStats(parent);

    expect(before.body.completionRate).toBe(0);
    expect(after.body.completionRate).toBe(50);
  });

  test('the parent, the child and a linked specialist can see the statistics', async () => {
    addTask(child.id, 'Language', '2026-12-01', 'done');

    for (const user of [parent, childUser, specialist]) {
      const res = await getStats(user);
      expect(res.status).toBe(200);
      expect(res.body.completionRate).toBe(100);
    }
  });

  test('another parent and an unlinked specialist get 403', async () => {
    expect((await getStats(otherParent)).status).toBe(403);
    expect((await getStats(unlinkedSpecialist)).status).toBe(403);
  });

  test('an invalid week gives 400', async () => {
    const res = await getStats(parent, '2026-13-01');

    expect(res.status).toBe(400);
  });

  test('an unknown child gives 404', async () => {
    const res = await getStats(parent, '2026-11-30', 999);

    expect(res.status).toBe(404);
  });

  test('a request without a token gets 401', async () => {
    const res = await request(app).get(`/api/children/${child.id}/statistics/weekly`);

    expect(res.status).toBe(401);
  });
});
