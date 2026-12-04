const express = require('express');
const { childAccess } = require('./childAccess');

const DAY_MS = 24 * 60 * 60 * 1000;

function toIsoDate(date) {
  return date.toISOString().slice(0, 10);
}

// Monday..Sunday of the week that contains the given day (YYYY-MM-DD).
// Without a day, the current week is used. Returns null for an invalid day.
function getWeek(dayParam) {
  let day;
  if (dayParam === undefined) {
    day = new Date(`${toIsoDate(new Date())}T00:00:00Z`);
  } else {
    const text = String(dayParam);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) {
      return null;
    }
    day = new Date(`${text}T00:00:00Z`);
    if (Number.isNaN(day.getTime()) || toIsoDate(day) !== text) {
      return null;
    }
  }

  // getUTCDay(): Sunday = 0, Monday = 1, ... so step back to Monday.
  const daysSinceMonday = (day.getUTCDay() + 6) % 7;
  const monday = new Date(day.getTime() - daysSinceMonday * DAY_MS);
  const sunday = new Date(monday.getTime() + 6 * DAY_MS);
  return { weekStart: toIsoDate(monday), weekEnd: toIsoDate(sunday) };
}

// Completion rate as a whole percent; null when there are no tasks.
function completionRate(done, total) {
  return total === 0 ? null : Math.round((done / total) * 100);
}

// Weekly task statistics of one child (M7).
function createStatisticsRouter(db, auth) {
  const router = express.Router();
  const canSeeChild = childAccess(db);

  // Completion rate of the tasks due in the selected week, overall (FR-M7-01)
  // and by development area (FR-M7-02). Computed on every request, so a task
  // marked as done shows up at once (FR-M7-04). ?week= may be any day of the
  // week, which makes moving between weeks easy (FR-M7-06).
  // childAccess lets in the parent, the child and linked specialists.
  router.get('/children/:childId/statistics/weekly', auth, canSeeChild, (req, res) => {
    const week = getWeek(req.query.week);
    if (!week) {
      return res.status(400).json({ error: 'Invalid week date format (expected YYYY-MM-DD)' });
    }

    const rows = db
      .prepare(
        `SELECT development_area AS developmentArea,
                COUNT(*) AS total,
                SUM(CASE WHEN status = 'done' THEN 1 ELSE 0 END) AS done
         FROM tasks
         WHERE child_id = ? AND due_date >= ? AND due_date <= ?
         GROUP BY development_area
         ORDER BY development_area`
      )
      .all(req.child.id, week.weekStart, week.weekEnd);

    const total = rows.reduce((sum, row) => sum + row.total, 0);
    const done = rows.reduce((sum, row) => sum + row.done, 0);

    return res.json({
      ...week,
      total,
      done,
      completionRate: completionRate(done, total),
      byArea: rows.map((row) => ({
        developmentArea: row.developmentArea,
        total: row.total,
        done: row.done,
        completionRate: completionRate(row.done, row.total),
      })),
    });
  });

  return router;
}

module.exports = { createStatisticsRouter, getWeek };
