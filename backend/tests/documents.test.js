const fs = require('fs');
const os = require('os');
const path = require('path');
const request = require('supertest');
const bcrypt = require('bcryptjs');
const { openDatabase } = require('../src/db');
const { createApp } = require('../src/app');
const { createToken } = require('../src/auth');
const { MAX_FILE_SIZE } = require('../src/documents');

const JWT_SECRET = 'test-secret';

// Small files that start with the real bytes of each type.
const PDF = Buffer.from('%PDF-1.4\n% test document\n');
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
const TEXT = Buffer.from('just some text');

describe('M6 Documents API (/api/children/:childId/documents)', () => {
  let db;
  let app;
  let uploadDir;
  let parent;
  let otherParent;
  let specialist;
  let unlinkedSpecialist;
  let childUser;
  let child;
  let otherChild;

  beforeEach(() => {
    db = openDatabase(':memory:');
    uploadDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mag-documents-'));
    app = createApp(db, { jwtSecret: JWT_SECRET, uploadDir });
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
    otherChild = { id: insertChild.run(otherParent.id, null, 'Ece').lastInsertRowid };

    db.prepare(
      'INSERT INTO specialist_links (child_id, specialist_id, specialist_type) VALUES (?, ?, ?)'
    ).run(child.id, specialist.id, 'Speech therapist');
  });

  afterEach(() => {
    db.close();
    fs.rmSync(uploadDir, { recursive: true, force: true });
  });

  function authHeader(user) {
    return { Authorization: `Bearer ${createToken(user, JWT_SECRET)}` };
  }

  function upload(user, content, fileName, { childId = child.id, contentType } = {}) {
    return request(app)
      .post(`/api/children/${childId}/documents`)
      .set(authHeader(user))
      .attach('file', content, { filename: fileName, contentType });
  }

  function storedFiles() {
    return fs.readdirSync(uploadDir);
  }

  test('a parent uploads a PDF for their child (FR-M6-01)', async () => {
    const res = await upload(parent, PDF, 'report.pdf');

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      childId: child.id,
      fileName: 'report.pdf',
      mimeType: 'application/pdf',
      uploadedBy: { id: parent.id, name: 'Ayse Parent' },
    });
    expect(res.body.uploadedAt).toEqual(expect.any(String));
    // The name the file is saved under stays on the server.
    expect(res.body.storedName).toBeUndefined();
    expect(storedFiles()).toHaveLength(1);
  });

  test('a linked specialist uploads PNG and JPEG images (FR-M6-01)', async () => {
    const png = await upload(specialist, PNG, 'drawing.png');
    const jpeg = await upload(specialist, JPEG, 'photo.jpeg');

    expect(png.status).toBe(201);
    expect(png.body).toMatchObject({ mimeType: 'image/png', uploadedBy: { id: specialist.id } });
    expect(jpeg.status).toBe(201);
    expect(jpeg.body.mimeType).toBe('image/jpeg');
  });

  test('keeps Turkish characters and drops folders in the file name', async () => {
    const turkish = await upload(parent, PDF, 'Gelişim raporu – Ağustos.pdf');
    const withFolders = await upload(parent, PDF, '../../secret/plan.pdf');

    expect(turkish.body.fileName).toBe('Gelişim raporu – Ağustos.pdf');
    expect(withFolders.body.fileName).toBe('plan.pdf');
  });

  test('rejects a file that is not a PDF, JPEG or PNG (FR-M6-02)', async () => {
    const text = await upload(parent, TEXT, 'notes.txt', { contentType: 'text/plain' });
    // Renaming a file does not change what it is.
    const renamed = await upload(parent, TEXT, 'notes.pdf', { contentType: 'application/pdf' });

    for (const res of [text, renamed]) {
      expect(res.status).toBe(400);
      expect(res.body.error).toBe('Only PDF, JPEG or PNG files are allowed');
    }
    expect(storedFiles()).toHaveLength(0);
  });

  test('rejects a request without a file or with the wrong field name', async () => {
    const noFile = await request(app)
      .post(`/api/children/${child.id}/documents`)
      .set(authHeader(parent))
      .field('note', 'no file here');
    const wrongField = await request(app)
      .post(`/api/children/${child.id}/documents`)
      .set(authHeader(parent))
      .attach('document', PDF, 'report.pdf');

    expect(noFile.status).toBe(400);
    expect(noFile.body.error).toBe('A file is required');
    expect(wrongField.status).toBe(400);
    expect(wrongField.body.error).toBe('Send exactly one file in the "file" field');
  });

  test('rejects a file larger than 10 MB', async () => {
    const tooLarge = Buffer.concat([PDF, Buffer.alloc(MAX_FILE_SIZE)]);

    const res = await upload(parent, tooLarge, 'big.pdf');

    expect(res.status).toBe(413);
    expect(storedFiles()).toHaveLength(0);
  });

  test('lists the documents with name, type, uploader and date, newest first (FR-M6-03)', async () => {
    await upload(parent, PDF, 'first.pdf');
    await upload(specialist, PNG, 'second.png');
    await upload(otherParent, PDF, 'other-child.pdf', { childId: otherChild.id });

    const res = await request(app)
      .get(`/api/children/${child.id}/documents`)
      .set(authHeader(specialist));

    expect(res.status).toBe(200);
    expect(res.body.map((document) => document.fileName)).toEqual(['second.png', 'first.pdf']);
    expect(res.body[0]).toEqual({
      id: expect.any(Number),
      childId: child.id,
      fileName: 'second.png',
      mimeType: 'image/png',
      uploadedAt: expect.any(String),
      uploadedBy: { id: specialist.id, name: 'Dr. Can' },
    });
  });

  test('sends the file to view it, or to download it with ?download=1 (FR-M6-04)', async () => {
    const { body: document } = await upload(parent, PDF, 'report.pdf');
    const url = `/api/children/${child.id}/documents/${document.id}/file`;

    const view = await request(app).get(url).set(authHeader(specialist));
    const download = await request(app).get(`${url}?download=1`).set(authHeader(parent));

    expect(view.status).toBe(200);
    expect(view.headers['content-type']).toBe('application/pdf');
    expect(view.headers['content-disposition']).toBe('inline');
    expect(view.headers['x-content-type-options']).toBe('nosniff');
    expect(Buffer.from(view.body).equals(PDF)).toBe(true);
    expect(download.status).toBe(200);
    expect(download.headers['content-disposition']).toBe('attachment; filename=report.pdf');
  });

  test('keeps a Turkish file name when downloading', async () => {
    const { body: document } = await upload(parent, PDF, 'Gelişim raporu.pdf');

    const res = await request(app)
      .get(`/api/children/${child.id}/documents/${document.id}/file?download=1`)
      .set(authHeader(parent));

    expect(res.headers['content-disposition']).toContain(
      "filename*=UTF-8''Geli%C5%9Fim%20raporu.pdf"
    );
  });

  test('returns 404 for a document of another child or a missing file', async () => {
    const { body: otherDocument } = await upload(otherParent, PDF, 'other.pdf', {
      childId: otherChild.id,
    });
    const { body: document } = await upload(parent, PDF, 'report.pdf');
    // The row stays, but the file is gone from the disk.
    for (const file of storedFiles()) {
      fs.rmSync(path.join(uploadDir, file));
    }

    const fromOtherChild = await request(app)
      .get(`/api/children/${child.id}/documents/${otherDocument.id}/file`)
      .set(authHeader(parent));
    const missingFile = await request(app)
      .get(`/api/children/${child.id}/documents/${document.id}/file`)
      .set(authHeader(parent));

    expect(fromOtherChild.status).toBe(404);
    expect(fromOtherChild.body.error).toBe('Document not found');
    expect(missingFile.status).toBe(404);
    expect(missingFile.body.error).toBe('File not found');
  });

  test('rejects every document request made with a child account (FR-M6-05)', async () => {
    const { body: document } = await upload(parent, PDF, 'report.pdf');
    const asChild = authHeader(childUser);

    const list = await request(app).get(`/api/children/${child.id}/documents`).set(asChild);
    const file = await request(app)
      .get(`/api/children/${child.id}/documents/${document.id}/file`)
      .set(asChild);
    const uploadRes = await upload(childUser, PDF, 'mine.pdf');

    for (const res of [list, file, uploadRes]) {
      expect(res.status).toBe(403);
    }
    expect(storedFiles()).toHaveLength(1);
  });

  test('rejects users who are not linked to the child (NFR-02)', async () => {
    const { body: document } = await upload(parent, PDF, 'report.pdf');

    const unlinkedList = await request(app)
      .get(`/api/children/${child.id}/documents`)
      .set(authHeader(unlinkedSpecialist));
    const otherParentFile = await request(app)
      .get(`/api/children/${child.id}/documents/${document.id}/file`)
      .set(authHeader(otherParent));
    const unlinkedUpload = await upload(unlinkedSpecialist, PDF, 'x.pdf');

    for (const res of [unlinkedList, otherParentFile, unlinkedUpload]) {
      expect(res.status).toBe(403);
    }
    expect(storedFiles()).toHaveLength(1);
  });

  test('an unlinked specialist loses access at once', async () => {
    db.prepare('DELETE FROM specialist_links WHERE specialist_id = ?').run(specialist.id);

    const res = await request(app)
      .get(`/api/children/${child.id}/documents`)
      .set(authHeader(specialist));

    expect(res.status).toBe(403);
  });

  test('requires a login and returns 404 for an unknown child', async () => {
    const noLogin = await request(app).get(`/api/children/${child.id}/documents`);
    const unknownChild = await request(app)
      .get('/api/children/999/documents')
      .set(authHeader(parent));

    expect(noLogin.status).toBe(401);
    expect(unknownChild.status).toBe(404);
  });
});
