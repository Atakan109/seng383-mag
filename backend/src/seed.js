const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { openDatabase } = require('./db');
const { DEFAULT_UPLOAD_DIR } = require('./documents');
const { createDemoPdf, createDemoPng } = require('./demoFiles');

// Synthetic sample data only. No real personal data.
//
// The demo data is dated around the week the seed is run (MAG-74), so the
// weekly schedule, statistics and AI summary always have something to show:
// "last week" and "this week" mean the Monday–Sunday weeks before and of that day.

// Test-only password shared by all sample users. Never use it for a real account.
const SAMPLE_PASSWORD = 'mag-demo-123';

const sampleUsers = [
  { name: 'Demo Parent', email: 'parent@mag.test', role: 'parent' },
  { name: 'Demo Specialist', email: 'specialist@mag.test', role: 'specialist' },
  { name: 'Demo Child', email: 'child@mag.test', role: 'child' },
];

// week: -1 = last week, 0 = this week. day: 0 = Monday … 6 = Sunday.
// assignedBy is the role of the sample user who assigned the task.
// Listed in due date order, the same order the task API returns them.
const sampleTasks = [
  { title: 'Read for 20 minutes', description: 'Read one chapter of a book.', developmentArea: 'Language', week: -1, day: 0, assignedBy: 'parent', status: 'pending' },
  { title: 'Practice counting to 50', description: 'Count objects at home out loud.', developmentArea: 'Cognitive', week: -1, day: 1, assignedBy: 'specialist', status: 'done' },
  { title: 'Play catch for 10 minutes', description: 'Throw and catch a soft ball with a parent.', developmentArea: 'Motor', week: -1, day: 2, assignedBy: 'parent', status: 'done' },
  { title: 'Name the animals in a picture book', description: 'Say the name of each animal on five pages.', developmentArea: 'Language', week: 0, day: 0, assignedBy: 'specialist', status: 'done' },
  { title: 'Tidy up the toys after playing', description: 'Put the toys back in their boxes.', developmentArea: 'Social', week: 0, day: 1, assignedBy: 'parent', status: 'done' },
  { title: 'Build a tower with 10 blocks', description: null, developmentArea: 'Motor', week: 0, day: 2, assignedBy: 'specialist', status: 'pending' },
  { title: 'Tell about your day in three sentences', description: 'At dinner, tell three things you did today.', developmentArea: 'Language', week: 0, day: 3, assignedBy: 'specialist', status: 'pending' },
  { title: 'Sort the socks by colour', description: null, developmentArea: 'Cognitive', week: 0, day: 4, assignedBy: 'parent', status: 'pending' },
];

// Weekly schedule (M3). createdBy is the role of the user who added the event.
const sampleEvents = [
  { title: 'Speech therapy session', eventType: 'therapy', week: -1, day: 1, start: '16:00', end: '16:45', createdBy: 'specialist' },
  { title: 'Speech therapy session', eventType: 'therapy', week: 0, day: 1, start: '16:00', end: '16:45', createdBy: 'specialist' },
  { title: 'Reading hour at the library', eventType: 'education', week: 0, day: 2, start: '10:00', end: '11:00', createdBy: 'parent' },
  { title: 'Swimming lesson', eventType: 'sport', week: 0, day: 3, start: '17:00', end: '18:00', createdBy: 'parent' },
  { title: 'Check-up at the family doctor', eventType: 'health', week: 0, day: 4, start: '09:30', end: '10:00', createdBy: 'parent' },
];

// Observation entries written by the linked specialist (M5).
const sampleEntries = [
  { title: 'Speech session: two-word sentences', entryType: 'session', developmentArea: 'Language', week: -1, day: 1, notes: 'Used two-word sentences while playing with toy cars. Needed a model for verbs.', edited: false },
  { title: 'Play with a peer', entryType: 'observation', developmentArea: 'Social', week: -1, day: 3, notes: 'Shared blocks with another child for about five minutes and took turns.', edited: true },
  { title: 'Speech session: describing pictures', entryType: 'session', developmentArea: 'Language', week: 0, day: 1, notes: 'Described three pictures with short sentences. Asked two questions without help.', edited: false },
  { title: 'Monthly language check', entryType: 'assessment', developmentArea: 'Language', week: 0, day: 3, notes: 'Understands two-step instructions. Vocabulary grew since last month.', edited: false },
];

// Documents (M6). The files are made by demoFiles.js when the seed runs.
const sampleDocuments = [
  {
    fileName: 'Development report.pdf',
    mimeType: 'application/pdf',
    extension: '.pdf',
    uploadedBy: 'parent',
    create: () =>
      createDemoPdf([
        'MAG demo document - development report',
        'Child: Demo Child',
        'This file is synthetic sample data made by the seed script.',
        'It contains no real personal or medical information.',
      ]),
  },
  {
    fileName: 'Drawing.png',
    mimeType: 'image/png',
    extension: '.png',
    uploadedBy: 'specialist',
    create: () => createDemoPng(),
  },
];

function toIsoDate(date) {
  return date.toISOString().slice(0, 10);
}

// Monday (as a UTC date) of the week that contains the given local day.
function mondayOf(today) {
  const day = new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()));
  const daysSinceMonday = (day.getUTCDay() + 6) % 7;
  day.setUTCDate(day.getUTCDate() - daysSinceMonday);
  return day;
}

// YYYY-MM-DD of { week, day } counted from the given Monday.
function dateFor(monday, { week, day }) {
  const date = new Date(monday);
  date.setUTCDate(date.getUTCDate() + week * 7 + day);
  return toIsoDate(date);
}

// Stored file names of the documents that are in the database now.
function storedDocumentNames(db) {
  return db
    .prepare('SELECT stored_name AS storedName FROM documents')
    .all()
    .map((row) => row.storedName);
}

// Deletes the given files from the upload folder. Only these files are
// removed; nothing else in the folder is touched.
function removeFiles(uploadDir, storedNames) {
  for (const storedName of storedNames) {
    fs.rmSync(path.join(uploadDir, path.basename(storedName)), { force: true });
  }
}

// Deletes all data and inserts the sample data. seed() runs it in one
// transaction. The names of the files it writes are added to newFiles.
function replaceWithSampleData(db, { today, uploadDir, newFiles }) {
  // Records point to children and users, and children point to users,
  // so they are deleted in this order.
  db.prepare('DELETE FROM tasks').run();
  db.prepare('DELETE FROM specialist_links').run();
  db.prepare('DELETE FROM events').run();
  db.prepare('DELETE FROM entries').run();
  db.prepare('DELETE FROM documents').run();
  db.prepare('DELETE FROM children').run();
  db.prepare('DELETE FROM users').run();

  // Passwords are stored only as bcrypt hashes, never as plain text.
  const passwordHash = bcrypt.hashSync(SAMPLE_PASSWORD, 10);
  const insertUser = db.prepare(
    `INSERT INTO users (name, email, password_hash, role)
     VALUES (@name, @email, @passwordHash, @role)`
  );
  const userIds = {};
  for (const user of sampleUsers) {
    const result = insertUser.run({ ...user, passwordHash });
    userIds[user.role] = result.lastInsertRowid;
  }

  const childId = db
    .prepare('INSERT INTO children (parent_id, user_id, name) VALUES (?, ?, ?)')
    .run(userIds.parent, userIds.child, 'Demo Child').lastInsertRowid;

  db.prepare(
    'INSERT INTO specialist_links (child_id, specialist_id, specialist_type) VALUES (?, ?, ?)'
  ).run(childId, userIds.specialist, 'Speech therapist');

  const monday = mondayOf(today);

  const insertTask = db.prepare(
    `INSERT INTO tasks (title, description, development_area, due_date, status, child_id, assigned_by)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );
  for (const task of sampleTasks) {
    insertTask.run(
      task.title,
      task.description,
      task.developmentArea,
      dateFor(monday, task),
      task.status,
      childId,
      userIds[task.assignedBy]
    );
  }

  const insertEvent = db.prepare(
    `INSERT INTO events (child_id, created_by, title, starts_at, ends_at, event_type)
     VALUES (?, ?, ?, ?, ?, ?)`
  );
  for (const event of sampleEvents) {
    const date = dateFor(monday, event);
    insertEvent.run(
      childId,
      userIds[event.createdBy],
      event.title,
      `${date}T${event.start}`,
      `${date}T${event.end}`,
      event.eventType
    );
  }

  const insertEntry = db.prepare(
    `INSERT INTO entries
       (child_id, specialist_id, entry_date, entry_type, development_area, title, notes, edited)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const entry of sampleEntries) {
    insertEntry.run(
      childId,
      userIds.specialist,
      dateFor(monday, entry),
      entry.entryType,
      entry.developmentArea,
      entry.title,
      entry.notes,
      entry.edited ? 1 : 0
    );
  }

  let documentCount = 0;
  if (uploadDir) {
    fs.mkdirSync(uploadDir, { recursive: true });
    const insertDocument = db.prepare(
      `INSERT INTO documents (child_id, uploaded_by, file_name, stored_name, mime_type)
       VALUES (?, ?, ?, ?, ?)`
    );
    for (const document of sampleDocuments) {
      // Same naming as real uploads: a random name with the right extension.
      const storedName = `${crypto.randomUUID()}${document.extension}`;
      newFiles.push(storedName);
      fs.writeFileSync(path.join(uploadDir, storedName), document.create());
      insertDocument.run(
        childId,
        userIds[document.uploadedBy],
        document.fileName,
        storedName,
        document.mimeType
      );
      documentCount += 1;
    }
  }

  return {
    users: sampleUsers.length,
    tasks: sampleTasks.length,
    events: sampleEvents.length,
    entries: sampleEntries.length,
    documents: documentCount,
  };
}

// Replaces all data with the sample data.
// today decides which weeks the demo data falls in (default: the real today).
// Documents are added only when uploadDir is given, because their files are
// written there; tests that do not need files leave it out.
//
// Everything runs in one transaction, so a failure leaves the old data as it
// was. The files of the old documents are deleted only after the new data is
// saved; if the seed fails, the new files it wrote are deleted instead.
function seed(db, { today = new Date(), uploadDir } = {}) {
  const oldFiles = uploadDir ? storedDocumentNames(db) : [];
  const newFiles = [];

  let counts;
  try {
    counts = db.transaction(() => replaceWithSampleData(db, { today, uploadDir, newFiles }))();
  } catch (error) {
    if (uploadDir) {
      removeFiles(uploadDir, newFiles);
    }
    throw error;
  }

  if (uploadDir) {
    removeFiles(uploadDir, oldFiles);
  }
  return counts;
}

// Runs only with `npm run seed`, not when the file is imported.
if (require.main === module) {
  const db = openDatabase();
  const counts = seed(db, { uploadDir: process.env.UPLOAD_DIR || DEFAULT_UPLOAD_DIR });
  console.log(
    `Seeded ${counts.users} users, 1 child, 1 specialist link, ${counts.tasks} tasks, ` +
      `${counts.events} events, ${counts.entries} entries and ${counts.documents} documents`
  );
  db.close();
}

module.exports = {
  seed,
  sampleUsers,
  sampleTasks,
  sampleEvents,
  sampleEntries,
  sampleDocuments,
  SAMPLE_PASSWORD,
};
