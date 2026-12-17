const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const multer = require('multer');
const { requireRole } = require('./auth');
const { childAccess } = require('./childAccess');

const DEFAULT_UPLOAD_DIR = path.join(__dirname, '..', 'data', 'uploads');
const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB

// The only accepted file types (FR-M6-02). The type is decided by the first
// bytes of the file, not by its name or the type the browser sends, so a
// renamed file of another type is still rejected.
const FILE_TYPES = [
  { mimeType: 'application/pdf', extension: '.pdf', signature: [0x25, 0x50, 0x44, 0x46, 0x2d] },
  {
    mimeType: 'image/png',
    extension: '.png',
    signature: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
  },
  { mimeType: 'image/jpeg', extension: '.jpg', signature: [0xff, 0xd8, 0xff] },
];

function detectFileType(buffer) {
  return (
    FILE_TYPES.find(
      ({ signature }) =>
        buffer.length >= signature.length && signature.every((byte, i) => buffer[i] === byte)
    ) || null
  );
}

// Keeps only the last part of the name (no folders) and removes control
// characters. The name is only shown and used for downloads; the file is
// saved under a random name, so it never decides where the file goes.
function cleanFileName(name, extension) {
  const lastPart = path.basename(String(name || '').replace(/\\/g, '/'));
  const cleaned = lastPart.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 200);
  return cleaned || `document${extension}`;
}

const SELECT_DOCUMENTS = `
  SELECT documents.id, documents.child_id AS childId, documents.file_name AS fileName,
         documents.mime_type AS mimeType, documents.uploaded_at AS uploadedAt,
         documents.stored_name AS storedName,
         documents.uploaded_by AS uploaderId, users.name AS uploaderName
  FROM documents
  JOIN users ON users.id = documents.uploaded_by`;

// Turns a database row into the JSON shape the frontend uses.
// storedName stays on the server.
function toDocument({ storedName, uploaderId, uploaderName, ...document }) {
  return { ...document, uploadedBy: { id: uploaderId, name: uploaderName } };
}

// Reads one file from the "file" field into memory, with a size limit.
// Wrong field names, more than one file and too large files get a clear 4xx.
function createFileReceiver() {
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_FILE_SIZE, files: 1 },
    defParamCharset: 'utf8',
  }).single('file');

  return (req, res, next) => {
    upload(req, res, (error) => {
      if (error instanceof multer.MulterError) {
        if (error.code === 'LIMIT_FILE_SIZE') {
          return res.status(413).json({ error: 'The file must be 10 MB or smaller' });
        }
        return res.status(400).json({ error: 'Send exactly one file in the "file" field' });
      }
      return next(error);
    });
  };
}

// Routes for the documents of one child (M6).
// Children never see documents (FR-M6-05), so every route allows only parents
// and specialists; childAccess then checks the link to the child.
function createDocumentsRouter(db, auth, { uploadDir = DEFAULT_UPLOAD_DIR } = {}) {
  const router = express.Router();
  const canSeeChild = childAccess(db);
  const onlyParentOrSpecialist = requireRole('parent', 'specialist');
  const receiveFile = createFileReceiver();
  const filesDir = path.resolve(uploadDir);

  function findDocument(documentId, childId) {
    return db
      .prepare(`${SELECT_DOCUMENTS} WHERE documents.id = ? AND documents.child_id = ?`)
      .get(documentId, childId);
  }

  // The child's documents with name, type, uploader and date, newest first (FR-M6-03).
  router.get(
    '/children/:childId/documents',
    auth,
    onlyParentOrSpecialist,
    canSeeChild,
    (req, res) => {
      const rows = db
        .prepare(
          `${SELECT_DOCUMENTS} WHERE documents.child_id = ?
           ORDER BY documents.uploaded_at DESC, documents.id DESC`
        )
        .all(req.child.id);
      res.json(rows.map(toDocument));
    }
  );

  // A parent or a linked specialist uploads a PDF, JPEG or PNG (FR-M6-01, FR-M6-02).
  // The checks run before the file is read, so a user without access never
  // gets a file onto the server.
  router.post(
    '/children/:childId/documents',
    auth,
    onlyParentOrSpecialist,
    canSeeChild,
    receiveFile,
    (req, res) => {
      if (!req.file) {
        return res.status(400).json({ error: 'A file is required' });
      }
      const fileType = detectFileType(req.file.buffer);
      if (!fileType) {
        return res.status(400).json({ error: 'Only PDF, JPEG or PNG files are allowed' });
      }

      const storedName = `${crypto.randomUUID()}${fileType.extension}`;
      fs.mkdirSync(filesDir, { recursive: true });
      fs.writeFileSync(path.join(filesDir, storedName), req.file.buffer, { flag: 'wx' });

      let result;
      try {
        result = db
          .prepare(
            `INSERT INTO documents (child_id, uploaded_by, file_name, stored_name, mime_type)
             VALUES (?, ?, ?, ?, ?)`
          )
          .run(
            req.child.id,
            req.user.id,
            cleanFileName(req.file.originalname, fileType.extension),
            storedName,
            fileType.mimeType
          );
      } catch (error) {
        // Do not leave a file on disk that no row points to.
        fs.rmSync(path.join(filesDir, storedName), { force: true });
        throw error;
      }

      return res.status(201).json(toDocument(findDocument(result.lastInsertRowid, req.child.id)));
    }
  );

  // Sends the file to view it in the browser, or with ?download=1 to save it (FR-M6-04).
  router.get(
    '/children/:childId/documents/:documentId/file',
    auth,
    onlyParentOrSpecialist,
    canSeeChild,
    (req, res) => {
      const document = findDocument(req.params.documentId, req.child.id);
      if (!document) {
        return res.status(404).json({ error: 'Document not found' });
      }
      const filePath = path.join(filesDir, document.storedName);
      if (!fs.existsSync(filePath)) {
        return res.status(404).json({ error: 'File not found' });
      }

      if (req.query.download === '1') {
        res.attachment(document.fileName);
      } else {
        res.set('Content-Disposition', 'inline');
      }
      // The browser must use the type checked at upload, not guess another one.
      res.set('X-Content-Type-Options', 'nosniff');
      res.type(document.mimeType);
      return res.sendFile(filePath);
    }
  );

  return router;
}

module.exports = { createDocumentsRouter, detectFileType, DEFAULT_UPLOAD_DIR, MAX_FILE_SIZE };
