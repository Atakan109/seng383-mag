const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const { createToken, requireAuth } = require('./auth');
const { createSpecialistLinksRouter } = require('./specialistLinks');
const { createEventsRouter } = require('./events');
const { createTasksRouter } = require('./tasks');
const { createEntriesRouter } = require('./entries');
const { createStatisticsRouter } = require('./statistics');
const { createDocumentsRouter } = require('./documents');
const { createSummaryRouter } = require('./summary');
const { createAiClient } = require('./ai/aiClient');

// Builds the Express app. The database is passed in so tests can use
// an in-memory database instead of the real file. jwtSecret signs login tokens.
// uploadDir is where uploaded documents are saved (tests use a temporary folder).
// aiClient makes the weekly AI summaries; by default it is chosen from backend/.env
// and is the mock when no AI key is set.
function createApp(
  db,
  { jwtSecret = process.env.JWT_SECRET, uploadDir = process.env.UPLOAD_DIR, aiClient } = {}
) {
  if (!jwtSecret) {
    throw new Error('JWT_SECRET is not set. Copy backend/.env.example to backend/.env.');
  }
  const summaryAi = aiClient || createAiClient();

  const app = express();
  app.use(cors());
  app.use(express.json());

  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok' });
  });

  app.post('/api/auth/login', (req, res) => {
    const { email, password } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
    // Same message for a wrong email and a wrong password, so the answer
    // does not tell anyone which emails are registered.
    if (!user || !bcrypt.compareSync(password, user.password_hash)) {
      return res.status(401).json({ error: 'Wrong email or password' });
    }

    return res.json({
      token: createToken(user, jwtSecret),
      user: { id: user.id, name: user.name, email: user.email, role: user.role },
    });
  });

  app.get('/api/auth/me', requireAuth(jwtSecret), (req, res) => {
    const user = db
      .prepare('SELECT id, name, email, role FROM users WHERE id = ?')
      .get(req.user.id);
    if (!user) {
      return res.status(401).json({ error: 'User no longer exists' });
    }
    return res.json(user);
  });

  const auth = requireAuth(jwtSecret);
  app.use('/api', createSpecialistLinksRouter(db, auth));
  app.use('/api', createEventsRouter(db, auth));
  app.use('/api', createTasksRouter(db, auth));
  app.use('/api', createEntriesRouter(db, auth));
  app.use('/api', createStatisticsRouter(db, auth));
  app.use('/api', createDocumentsRouter(db, auth, { uploadDir }));
  app.use('/api', createSummaryRouter(db, auth, summaryAi));

  return app;
}

module.exports = { createApp };
