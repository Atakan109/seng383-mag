const express = require('express');
const { requireRole } = require('./auth');
const { childAccess } = require('./childAccess');
const { getWeek } = require('./statistics');
const { buildRecordsText, buildSystemPrompt } = require('./ai/prompts');

// Shown with every summary (FR-M8-03).
const SUMMARY_LABEL = 'AI-generated';

// Weekly AI summary of one child (M8).
// aiClient is the AI module (real provider or mock), given by app.js.
function createSummaryRouter(db, auth, aiClient) {
  const router = express.Router();
  const canSeeChild = childAccess(db);

  // Summary of the child's tasks and specialist entries in the selected week
  // (FR-M8-01). ?week= may be any day of the week; without it, this week.
  // Children get 403 (FR-M8-07). The parent and linked specialists may see all
  // tasks (M4) and entries (M5) of the child, and childAccess checks that link,
  // so the AI gets only records the reader is allowed to see (FR-M8-05).
  router.get(
    '/children/:childId/summary',
    auth,
    requireRole('parent', 'specialist'),
    canSeeChild,
    async (req, res) => {
      const week = getWeek(req.query.week);
      if (!week) {
        return res.status(400).json({ error: 'Invalid week date format (expected YYYY-MM-DD)' });
      }

      const tasks = db
        .prepare(
          `SELECT id, title, description, development_area AS developmentArea,
                  due_date AS dueDate, status
           FROM tasks
           WHERE child_id = ? AND due_date >= ? AND due_date <= ?
           ORDER BY due_date, id`
        )
        .all(req.child.id, week.weekStart, week.weekEnd);
      const entries = db
        .prepare(
          `SELECT id, entry_date AS entryDate, entry_type AS entryType,
                  development_area AS developmentArea, title, notes
           FROM entries
           WHERE child_id = ? AND entry_date >= ? AND entry_date <= ?
           ORDER BY entry_date, id`
        )
        .all(req.child.id, week.weekStart, week.weekEnd);

      // The records the summary is based on, so the page can link to them (FR-M8-04).
      const result = {
        ...week,
        audience: req.user.role,
        label: SUMMARY_LABEL,
        provider: aiClient.provider,
        sources: {
          tasks: tasks.map(({ id, title, dueDate, status }) => ({ id, title, dueDate, status })),
          entries: entries.map(({ id, title, entryDate }) => ({ id, title, entryDate })),
        },
      };

      // Nothing to summarise: do not call the AI at all.
      if (tasks.length === 0 && entries.length === 0) {
        return res.json({ ...result, summary: null });
      }

      // Separate prompts for parents and specialists (FR-M8-02); both say
      // not to decide or suggest a diagnosis or treatment (FR-M8-06).
      let summary;
      try {
        summary = await aiClient.generateSummary({
          audience: req.user.role,
          systemPrompt: buildSystemPrompt(req.user.role),
          recordsText: buildRecordsText({ ...week, tasks, entries }),
          tasks,
          entries,
        });
      } catch (error) {
        console.error(`AI summary failed: ${error.message}`);
        return res
          .status(502)
          .json({ error: 'The AI summary could not be created. Please try again later.' });
      }

      return res.json({ ...result, summary, generatedAt: new Date().toISOString() });
    }
  );

  return router;
}

module.exports = { createSummaryRouter, SUMMARY_LABEL };
