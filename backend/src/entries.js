const express = require('express');
const { requireRole } = require('./auth');
const { childAccess } = require('./childAccess');

const SELECT_ENTRIES = `
  SELECT entries.id, entries.child_id AS childId, entries.entry_date AS entryDate,
         entries.entry_type AS entryType, entries.development_area AS developmentArea,
         entries.title, entries.notes, entries.edited, entries.created_at AS createdAt,
         entries.specialist_id AS specialistId, users.name AS specialistName
  FROM entries
  JOIN users ON users.id = entries.specialist_id`;

// Turns a database row into the JSON shape the frontend uses.
function toEntry({ specialistId, specialistName, edited, ...entry }) {
  return {
    ...entry,
    edited: Boolean(edited),
    specialist: { id: specialistId, name: specialistName },
  };
}

function isFilled(value) {
  return typeof value === 'string' && value.trim() !== '';
}

// Accepts only real calendar dates written as YYYY-MM-DD.
function isValidDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

function optionalText(value) {
  return isFilled(value) ? value.trim() : null;
}

// Checks the body of a create or edit request. Returns an error message or null.
function validateEntry(body) {
  if (!isFilled(body.title) || !isFilled(body.notes)) {
    return 'Title and notes are required';
  }
  if (!isValidDate(body.entryDate)) {
    return 'Entry date is required (YYYY-MM-DD)';
  }
  return null;
}

// Routes for specialist observation entries of one child (M5).
// Children never see entries (FR-M5-06), so every route allows only
// parents and specialists; childAccess then checks the link to the child.
function createEntriesRouter(db, auth) {
  const router = express.Router();
  const canSeeChild = childAccess(db);

  function findEntry(entryId, childId) {
    const row = db
      .prepare(`${SELECT_ENTRIES} WHERE entries.id = ? AND entries.child_id = ?`)
      .get(entryId, childId);
    return row ? toEntry(row) : null;
  }

  // The parent and linked specialists see all entries of the child (FR-M5-05).
  router.get(
    '/children/:childId/entries',
    auth,
    requireRole('parent', 'specialist'),
    canSeeChild,
    (req, res) => {
      const rows = db
        .prepare(
          `${SELECT_ENTRIES} WHERE entries.child_id = ?
           ORDER BY entries.entry_date DESC, entries.id DESC`
        )
        .all(req.child.id);
      res.json(rows.map(toEntry));
    }
  );

  // A linked specialist writes a dated entry (FR-M5-01, FR-M5-02).
  router.post(
    '/children/:childId/entries',
    auth,
    requireRole('specialist'),
    canSeeChild,
    (req, res) => {
      const body = req.body || {};
      const error = validateEntry(body);
      if (error) {
        return res.status(400).json({ error });
      }

      const result = db
        .prepare(
          `INSERT INTO entries
             (child_id, specialist_id, entry_date, entry_type, development_area, title, notes)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          req.child.id,
          req.user.id,
          body.entryDate,
          optionalText(body.entryType) || 'observation',
          optionalText(body.developmentArea),
          body.title.trim(),
          body.notes.trim()
        );

      return res.status(201).json(findEntry(result.lastInsertRowid, req.child.id));
    }
  );

  // Only the specialist who wrote the entry may edit it. The entry is then
  // marked as edited for good (FR-M5-03, FR-M5-04).
  router.put(
    '/children/:childId/entries/:entryId',
    auth,
    requireRole('specialist'),
    canSeeChild,
    (req, res) => {
      const existing = findEntry(req.params.entryId, req.child.id);
      if (!existing) {
        return res.status(404).json({ error: 'Entry not found' });
      }
      if (existing.specialist.id !== req.user.id) {
        return res.status(403).json({ error: 'Only the author can edit this entry' });
      }

      const body = req.body || {};
      const error = validateEntry(body);
      if (error) {
        return res.status(400).json({ error });
      }

      db.prepare(
        `UPDATE entries
         SET entry_date = ?, entry_type = ?, development_area = ?, title = ?, notes = ?,
             edited = 1
         WHERE id = ?`
      ).run(
        body.entryDate,
        optionalText(body.entryType) || existing.entryType,
        optionalText(body.developmentArea),
        body.title.trim(),
        body.notes.trim(),
        existing.id
      );

      return res.json(findEntry(existing.id, req.child.id));
    }
  );

  return router;
}

module.exports = { createEntriesRouter };
