# MAG – AI-Assisted Child Development Platform

SENG 383 Software Project III term project (Fall 2026) · Team **MAG** · Group 8 · Section 2

A web-based decision support platform that brings parents and specialists together around one shared weekly schedule, task list and record of observations for a child, with a role-based AI summary that supports decisions but never makes them.

## Team

| Name | GitHub | Role |
|---|---|---|
| Atakan Yurdasucu | Atakan109 | Project Manager, Developer |
| Gökhan Kara | gokhankaraa | Developer |
| Yasin Mirza Bozkurt | ymirzabzkrt | Developer, Tester |

## Technology

React (Vite) · Node.js + Express · SQLite · Jest + Supertest · Vitest · GitHub Actions

## Requirements

- Node.js 22 or newer
- npm

## How to run

Open two terminals.

**1. Backend** (http://localhost:3001)

```bash
cd backend
npm install
cp .env.example .env
npm run seed
npm start
```

On the first run, open `backend/.env` and set `JWT_SECRET` to any long random text. `.env` is not committed.

The weekly AI summary (M8) uses a mock AI by default, so it works without a key or internet. To use Google Gemini, set `GEMINI_API_KEY` in `backend/.env` (see `backend/.env.example`). The key stays on the backend.

To get a free key, open https://aistudio.google.com and click **Get API key**. Put it only in `backend/.env`, never in the code, GitHub or chat. The default model in the code (`gemini-2.5-flash`) no longer works with new keys (HTTP 404), so add `GEMINI_MODEL=gemini-3.1-flash-lite` to `backend/.env` as well. If Gemini is busy (HTTP 503), click **Özeti oluştur** again, or set `AI_PROVIDER=mock` to use the mock AI.

Sample users (synthetic): `parent@mag.test`, `specialist@mag.test`, `child@mag.test`. Their test password is `SAMPLE_PASSWORD` in `backend/src/seed.js`.

`npm run seed` also adds synthetic demo data dated around the week it is run: tasks for last week and this week, weekly schedule events, specialist observation entries and two documents (a PDF and a PNG). It replaces all data in the local database, so run it on the day of a demo.

**2. Frontend** (http://localhost:5173)

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173 in the browser and log in with one of the sample users. Each role sees its own home page: a parent sees their children, a specialist sees the linked children, a child sees the child home page.

## Tests

From the project root:

```bash
cd backend
npm test
cd ../frontend
npm test
```

The same tests run automatically on every pull request (GitHub Actions).

**End-to-end tests (Playwright).** There is one test file for each module (M1–M8) in `e2e/`. After the setup above, stop the backend and frontend, then run from the project root:

```bash
npm install
npx playwright install chromium
npm --prefix backend run seed
npx playwright test
```

Playwright starts the backend (always with the mock AI) and the frontend by itself. The tests change the local data, so run `npm run seed` again before a demo.

## Project structure

```
backend/    Express API, SQLite database, seed script, tests
frontend/   React (Vite) app, tests
e2e/        Playwright end-to-end tests (one file per module)
docs/       SRS.md, SDD.md, PMP.md
.github/    CI workflow
```

## Links

- Jira board: https://seng383-mag.atlassian.net/jira/software/projects/MAG/boards/1
- Documents: [SRS](docs/SRS.md) · [SDD](docs/SDD.md) · [PMP](docs/PMP.md)
- Demo video script: [DEMO_SCRIPT](docs/DEMO_SCRIPT.md)

All data in this project is synthetic and created by the seed script.
