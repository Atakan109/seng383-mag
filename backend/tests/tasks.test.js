const request = require('supertest');
const { openDatabase } = require('../src/db');
const { createApp } = require('../src/app');
const { seed } = require('../src/seed');

describe('Walking skeleton API', () => {
  let db;
  let app;

  beforeEach(() => {
    db = openDatabase(':memory:');
    app = createApp(db, { jwtSecret: 'test-secret' });
  });

  afterEach(() => {
    db.close();
  });

  test('GET /api/health returns ok', async () => {
    const res = await request(app).get('/api/health');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  // The old open task list is gone: tasks are only read through
  // /api/children/:childId/tasks with a token (FR-M1-04, NFR-02).
  test('GET /api/tasks without a token does not return any tasks', async () => {
    seed(db);

    const res = await request(app).get('/api/tasks');

    expect(res.status).toBe(404);
    expect(JSON.stringify(res.body)).not.toContain('Read for 20 minutes');
  });
});
