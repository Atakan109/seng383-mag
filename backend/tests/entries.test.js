const request = require('supertest');
const bcrypt = require('bcryptjs');
const { openDatabase } = require('../src/db');
const { createApp } = require('../src/app');
const { createToken } = require('../src/auth');

const JWT_SECRET = 'test-secret';

describe('M5 Entries API (/api/children/:childId/entries)', () => {
  let db;
  let app;
  let parent;
  let otherParent;
  let specialist;
  let secondSpecialist;
  let unlinkedSpecialist;
  let childUser;
  let child;

  const validEntry = {
    entryDate: '2026-12-01',
    entryType: 'session',
    developmentArea: 'Language',
    title: 'Speech session',
    notes: 'Used two-word sentences during play.',
  };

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
    secondSpecialist = makeUser('Dr. Elif', 'spec2@test.com', 'specialist');
    unlinkedSpecialist = makeUser('Dr. Zeynep', 'unlinked@test.com', 'specialist');
    childUser = makeUser('Deniz Child', 'child@test.com', 'child');

    child = {
      id: db
        .prepare('INSERT INTO children (parent_id, user_id, name) VALUES (?, ?, ?)')
        .run(parent.id, childUser.id, 'Deniz').lastInsertRowid,
    };

    const link = db.prepare(
      'INSERT INTO specialist_links (child_id, specialist_id, specialist_type) VALUES (?, ?, ?)'
    );
    link.run(child.id, specialist.id, 'Speech therapist');
    link.run(child.id, secondSpecialist.id, 'Psychologist');
  });

  afterEach(() => {
    db.close();
  });

  function authHeader(user) {
    return { Authorization: `Bearer ${createToken(user, JWT_SECRET)}` };
  }

  function createEntry(user = specialist, body = validEntry) {
    return request(app)
      .post(`/api/children/${child.id}/entries`)
      .set(authHeader(user))
      .send(body);
  }

  test('a linked specialist creates an entry (FR-M5-01)', async () => {
    const res = await createEntry();

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      childId: child.id,
      entryDate: '2026-12-01',
      entryType: 'session',
      developmentArea: 'Language',
      title: 'Speech session',
      notes: 'Used two-word sentences during play.',
      edited: false,
      specialist: { id: specialist.id, name: 'Dr. Can' },
    });
  });

  test('entry type defaults to observation', async () => {
    const res = await createEntry(specialist, { ...validEntry, entryType: undefined });

    expect(res.status).toBe(201);
    expect(res.body.entryType).toBe('observation');
  });

  test.each([
    ['title is missing', { title: undefined }],
    ['title is blank', { title: '   ' }],
    ['notes are missing', { notes: undefined }],
    ['notes are blank', { notes: '' }],
  ])('rejects an entry when %s (FR-M5-02)', async (_name, change) => {
    const res = await createEntry(specialist, { ...validEntry, ...change });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Title and notes are required');
    expect(db.prepare('SELECT COUNT(*) AS n FROM entries').get().n).toBe(0);
  });

  test('rejects an entry without a valid date', async () => {
    const missing = await createEntry(specialist, { ...validEntry, entryDate: undefined });
    const invalid = await createEntry(specialist, { ...validEntry, entryDate: '2026-02-30' });

    expect(missing.status).toBe(400);
    expect(invalid.status).toBe(400);
  });

  test('a parent cannot create an entry', async () => {
    const res = await createEntry(parent);
    expect(res.status).toBe(403);
  });

  test('an unlinked specialist cannot create or list entries', async () => {
    const post = await createEntry(unlinkedSpecialist);
    const get = await request(app)
      .get(`/api/children/${child.id}/entries`)
      .set(authHeader(unlinkedSpecialist));

    expect(post.status).toBe(403);
    expect(get.status).toBe(403);
  });

  test('the parent and linked specialists see the entries (FR-M5-05)', async () => {
    await createEntry(specialist, { ...validEntry, entryDate: '2026-11-28', title: 'Older' });
    await createEntry(secondSpecialist, { ...validEntry, title: 'Newer' });

    for (const user of [parent, specialist, secondSpecialist]) {
      const res = await request(app)
        .get(`/api/children/${child.id}/entries`)
        .set(authHeader(user));

      expect(res.status).toBe(200);
      expect(res.body.map((entry) => entry.title)).toEqual(['Newer', 'Older']);
    }
  });

  test('another parent cannot see the entries', async () => {
    await createEntry();
    const res = await request(app)
      .get(`/api/children/${child.id}/entries`)
      .set(authHeader(otherParent));

    expect(res.status).toBe(403);
  });

  test('the child account is rejected on every entry request (FR-M5-06)', async () => {
    const created = await createEntry();
    const headers = authHeader(childUser);

    const get = await request(app).get(`/api/children/${child.id}/entries`).set(headers);
    const post = await request(app)
      .post(`/api/children/${child.id}/entries`)
      .set(headers)
      .send(validEntry);
    const put = await request(app)
      .put(`/api/children/${child.id}/entries/${created.body.id}`)
      .set(headers)
      .send(validEntry);

    expect(get.status).toBe(403);
    expect(post.status).toBe(403);
    expect(put.status).toBe(403);
  });

  test('the author edits an entry and it is marked as edited (FR-M5-03, FR-M5-04)', async () => {
    const created = await createEntry();

    const res = await request(app)
      .put(`/api/children/${child.id}/entries/${created.body.id}`)
      .set(authHeader(specialist))
      .send({ ...validEntry, notes: 'Updated notes.' });

    expect(res.status).toBe(200);
    expect(res.body.notes).toBe('Updated notes.');
    expect(res.body.edited).toBe(true);

    const list = await request(app)
      .get(`/api/children/${child.id}/entries`)
      .set(authHeader(parent));
    expect(list.body[0].edited).toBe(true);
  });

  test('the edited label stays after a later edit (FR-M5-04)', async () => {
    const created = await createEntry();
    const url = `/api/children/${child.id}/entries/${created.body.id}`;

    await request(app).put(url).set(authHeader(specialist)).send(validEntry);
    const res = await request(app).put(url).set(authHeader(specialist)).send(validEntry);

    expect(res.body.edited).toBe(true);
  });

  test('another specialist cannot edit the entry', async () => {
    const created = await createEntry();

    const res = await request(app)
      .put(`/api/children/${child.id}/entries/${created.body.id}`)
      .set(authHeader(secondSpecialist))
      .send({ ...validEntry, notes: 'Changed by someone else' });

    expect(res.status).toBe(403);
    expect(db.prepare('SELECT notes, edited FROM entries').get()).toEqual({
      notes: validEntry.notes,
      edited: 0,
    });
  });

  test('an edit without title or notes is rejected', async () => {
    const created = await createEntry();

    const res = await request(app)
      .put(`/api/children/${child.id}/entries/${created.body.id}`)
      .set(authHeader(specialist))
      .send({ ...validEntry, notes: ' ' });

    expect(res.status).toBe(400);
    expect(db.prepare('SELECT edited FROM entries').get().edited).toBe(0);
  });

  test('editing a missing entry returns 404', async () => {
    const res = await request(app)
      .put(`/api/children/${child.id}/entries/999`)
      .set(authHeader(specialist))
      .send(validEntry);

    expect(res.status).toBe(404);
  });

  test('an unknown child returns 404', async () => {
    const res = await request(app).get('/api/children/999/entries').set(authHeader(parent));
    expect(res.status).toBe(404);
  });

  test('requests without a token get 401', async () => {
    const res = await request(app).get(`/api/children/${child.id}/entries`);
    expect(res.status).toBe(401);
  });
});
