const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const request = require('supertest');
const { openDatabase } = require('../src/db');
const { createApp } = require('../src/app');
const { detectFileType } = require('../src/documents');
const { crc32 } = require('../src/demoFiles');
const {
  seed,
  sampleTasks,
  sampleEvents,
  sampleEntries,
  SAMPLE_PASSWORD,
} = require('../src/seed');

const JWT_SECRET = 'test-secret';
// A Wednesday: "this week" is Mon 14 – Sun 20 Dec 2026, "last week" 7 – 13 Dec.
const TODAY = new Date(2026, 11, 16, 12, 0, 0);

describe('Demo seed data (MAG-74)', () => {
  let db;
  let uploadDir;
  let app;

  beforeEach(() => {
    db = openDatabase(':memory:');
    uploadDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mag-seed-'));
    app = createApp(db, { jwtSecret: JWT_SECRET, uploadDir });
  });

  afterEach(() => {
    db.close();
    fs.rmSync(uploadDir, { recursive: true, force: true });
  });

  async function loginAs(email) {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email, password: SAMPLE_PASSWORD });
    return { Authorization: `Bearer ${res.body.token}` };
  }

  function childId() {
    return db.prepare('SELECT id FROM children').get().id;
  }

  test('reports what it added', () => {
    const counts = seed(db, { today: TODAY, uploadDir });

    expect(counts).toEqual({
      users: 3,
      tasks: sampleTasks.length,
      events: sampleEvents.length,
      entries: sampleEntries.length,
      documents: 2,
    });
  });

  test('dates the tasks in last week and this week, with some already done', async () => {
    seed(db, { today: TODAY, uploadDir });

    const res = await request(app)
      .get(`/api/children/${childId()}/tasks`)
      .set(await loginAs('parent@mag.test'));

    const dueDates = res.body.map((task) => task.dueDate);
    expect(dueDates[0]).toBe('2026-12-07');
    expect(dueDates.at(-1)).toBe('2026-12-18');
    expect(dueDates.every((date) => date >= '2026-12-07' && date <= '2026-12-20')).toBe(true);
    expect(res.body.map((task) => task.title)).toEqual(sampleTasks.map((task) => task.title));
    // The first task is still open, so the child can mark it as done in a demo.
    expect(res.body[0].status).toBe('pending');
    expect(res.body.some((task) => task.status === 'done')).toBe(true);
  });

  test('fills this week for the schedule, the statistics and the entries', async () => {
    seed(db, { today: TODAY, uploadDir });
    const asParent = await loginAs('parent@mag.test');
    const id = childId();

    const events = await request(app)
      .get(`/api/children/${id}/events?week=2026-12-14`)
      .set(asParent);
    const stats = await request(app)
      .get(`/api/children/${id}/statistics/weekly?week=2026-12-16`)
      .set(asParent);
    const entries = await request(app).get(`/api/children/${id}/entries`).set(asParent);

    expect(events.body.length).toBe(sampleEvents.filter((event) => event.week === 0).length);
    expect(events.body[0]).toMatchObject({ startsAt: '2026-12-15T16:00', eventType: 'therapy' });
    expect(stats.body).toMatchObject({ weekStart: '2026-12-14', total: 5, done: 2 });
    expect(entries.body).toHaveLength(sampleEntries.length);
    expect(entries.body.filter((entry) => entry.edited)).toHaveLength(1);
    expect(entries.body.every((entry) => entry.specialist.name === 'Demo Specialist')).toBe(true);
  });

  test('gives the AI summary records for this week', async () => {
    seed(db, { today: TODAY, uploadDir });

    const res = await request(app)
      .get(`/api/children/${childId()}/summary?week=2026-12-16`)
      .set(await loginAs('specialist@mag.test'));

    expect(res.status).toBe(200);
    expect(res.body.sources.tasks).toHaveLength(5);
    expect(res.body.sources.entries).toHaveLength(2);
    expect(res.body.summary).toEqual(expect.any(String));
  });

  test('adds a PDF and a PNG that can be downloaded and opened', async () => {
    seed(db, { today: TODAY, uploadDir });
    const asSpecialist = await loginAs('specialist@mag.test');
    const id = childId();

    const list = await request(app).get(`/api/children/${id}/documents`).set(asSpecialist);
    expect(list.body.map((document) => document.fileName).sort()).toEqual([
      'Development report.pdf',
      'Drawing.png',
    ]);

    for (const document of list.body) {
      const file = await request(app)
        .get(`/api/children/${id}/documents/${document.id}/file`)
        .set(asSpecialist)
        .buffer(true)
        .parse((res, callback) => {
          const chunks = [];
          res.on('data', (chunk) => chunks.push(chunk));
          res.on('end', () => callback(null, Buffer.concat(chunks)));
        });
      expect(file.status).toBe(200);
      // The same check as a real upload: the content matches the type.
      expect(detectFileType(file.body).mimeType).toBe(document.mimeType);
    }
  });

  test('makes a PDF with a correct cross-reference table and a PNG with correct checksums', () => {
    seed(db, { today: TODAY, uploadDir });
    const files = fs.readdirSync(uploadDir).map((name) => fs.readFileSync(path.join(uploadDir, name)));
    const pdf = files.find((file) => detectFileType(file).mimeType === 'application/pdf');
    const png = files.find((file) => detectFileType(file).mimeType === 'image/png');

    // Every xref offset points at the start of its object.
    const text = pdf.toString('latin1');
    const offsets = [...text.matchAll(/^(\d{10}) 00000 n $/gm)].map((match) => Number(match[1]));
    expect(offsets).toHaveLength(5);
    offsets.forEach((offset, index) => {
      expect(text.startsWith(`${index + 1} 0 obj`, offset)).toBe(true);
    });
    const startxref = Number(text.match(/startxref\n(\d+)/)[1]);
    expect(text.startsWith('xref', startxref)).toBe(true);

    // Every PNG chunk has a valid CRC, and the image data unpacks to 64 rows.
    let position = 8;
    const types = [];
    while (position < png.length) {
      const length = png.readUInt32BE(position);
      const typeAndData = png.subarray(position + 4, position + 8 + length);
      expect(png.readUInt32BE(position + 8 + length)).toBe(crc32(typeAndData));
      types.push(typeAndData.subarray(0, 4).toString('ascii'));
      if (types.at(-1) === 'IDAT') {
        expect(zlib.inflateSync(typeAndData.subarray(4)).length).toBe(64 * (1 + 64 * 3));
      }
      position += 12 + length;
    }
    expect(types).toEqual(['IHDR', 'IDAT', 'IEND']);
  });

  test('a new seed removes the old document files and keeps other files', () => {
    fs.writeFileSync(path.join(uploadDir, 'not-from-the-seed.txt'), 'keep me');
    seed(db, { today: TODAY, uploadDir });
    const firstFiles = fs.readdirSync(uploadDir);

    seed(db, { today: TODAY, uploadDir });
    const secondFiles = fs.readdirSync(uploadDir);

    expect(firstFiles).toHaveLength(3);
    expect(secondFiles).toHaveLength(3);
    expect(secondFiles).toContain('not-from-the-seed.txt');
    expect(secondFiles.filter((name) => firstFiles.includes(name))).toEqual([
      'not-from-the-seed.txt',
    ]);
  });

  test('a failed seed keeps the old data and the old files, and leaves no new files', () => {
    seed(db, { today: TODAY, uploadDir });
    const filesBefore = fs.readdirSync(uploadDir).sort();
    const documentsBefore = db.prepare('SELECT * FROM documents ORDER BY id').all();
    const usersBefore = db.prepare('SELECT id, email FROM users ORDER BY id').all();
    // Make the second seed fail while it adds the documents, after it has
    // already deleted and inserted everything else and written a file.
    db.exec(`CREATE TRIGGER fail_documents BEFORE INSERT ON documents
             BEGIN SELECT RAISE(ABORT, 'test failure'); END`);

    expect(() => seed(db, { today: TODAY, uploadDir })).toThrow('test failure');

    expect(db.prepare('SELECT * FROM documents ORDER BY id').all()).toEqual(documentsBefore);
    expect(db.prepare('SELECT id, email FROM users ORDER BY id').all()).toEqual(usersBefore);
    expect(fs.readdirSync(uploadDir).sort()).toEqual(filesBefore);
  });

  test('adds no documents and writes no files without an upload folder', () => {
    const counts = seed(db, { today: TODAY });

    expect(counts.documents).toBe(0);
    expect(db.prepare('SELECT COUNT(*) AS n FROM documents').get().n).toBe(0);
    expect(fs.readdirSync(uploadDir)).toHaveLength(0);
  });
});
