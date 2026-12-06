# Software Design Document (SDD)

**Team name:** MAG  
**Version:** ☐ First version (Week 6) ☒ Final (Week 10)  
**Last updated:** 2026-12-05

> Keep this file at `docs/SDD.md`. Describe how the system is built; the SRS describes what it does.
> Diagrams can be written in Mermaid (renders directly on GitHub) or added as images from `docs/img/`.
> Delete the guidance notes (lines starting with `>`) when you fill in a section.

---

## 1. Architecture Overview

The system is a layered client–server web application that runs on a local computer. The React frontend runs in the browser and talks to the Express backend only through a REST API (JSON over HTTP). The backend checks identity (JWT), permission (role and the current parent/specialist–child link) and the data, then reads or writes the SQLite database. The AI summary (M8) is one backend module that calls the external AI provider, or a mock in tests and CI; the frontend never calls the AI provider directly.

```mermaid
flowchart LR
    User((User)) --> FE["React frontend (Vite)<br/>pages per role"]
    FE -- "REST API + JWT" --> API["Express backend<br/>routes"]
    API --> AUTH["Auth & access control<br/>(JWT, role, child link)"]
    AUTH --> SVC["Route modules<br/>(tasks, schedule, entries, documents, stats)"]
    SVC --> DB[(SQLite)]
    SVC --> AI["AI module<br/>(real provider or mock)"]
    AI -.-> EXT["External AI provider<br/>(Gemini / GitHub Models)"]
```

### Technology Stack

| Layer | Technology |
|---|---|
| Frontend | React (Vite); `HomePage` opens the pages of each role (no router) |
| Backend | Node.js 22, Express, JWT (jsonwebtoken), bcryptjs |
| Database | SQLite (better-sqlite3), seed script with synthetic data |
| Testing | Jest + Supertest (backend), Vitest (frontend), Playwright (end-to-end) |
| CI | GitHub Actions |

---

## 2. Module Design

> One row per module (M1–M8, same as your SRS and Jira epics). Name the main components (classes, services, pages) that implement each module.

| Module | Main components | Implements requirements |
|---|---|---|
| M1 | Backend: `app.js` (`POST /api/auth/login`, `GET /api/auth/me`), `auth.js` (`createToken`, `requireAuth` to verify the JWT, `requireRole`). Frontend: `LoginPage`, `session.js` (keeps the token and user), `App` and `HomePage` (role-based home page, logout) | FR-M1-01 … FR-M1-06 |
| M2 | Backend: `specialistLinks.js` (child list, link, unlink), `childAccess.js` (checks the current link on every request about a child). Frontend: `SpecialistsPage` (parent), linked children list on `HomePage` (specialist) | FR-M2-01 … FR-M2-06 |
| M3 | Backend: `routes/schedule`, `services/scheduleService`. Frontend: `WeeklySchedulePage`, `AddEventModal` (parent, specialist), `ChildScheduleView` (child) | FR-M3-01 … FR-M3-06 |
| M4 | Backend: `routes/tasks`, `services/taskService`. Frontend: `ChildTasksPage` (child), `AssignTaskForm`, `AssignedTasksPage` (parent, specialist) | FR-M4-01 … FR-M4-06 |
| M5 | Backend: `routes/entries`, `services/entryService`. Frontend: `SpecialistEntriesPage`, `NewEntryForm`, `EditEntryModal` | FR-M5-01 … FR-M5-06 |
| M6 | Backend: `documents.js` (list, upload with `multer`, view or download; the file type is checked by its first bytes and files are saved under a random name in `backend/data/uploads/`). Frontend: `DocumentsPage` (list, view, download), `UploadDocumentForm` (parent, specialist) | FR-M6-01 … FR-M6-05 |
| M7 | Backend: `routes/statistics`, `services/statisticsService`. Frontend: `WeeklyStatsCard` (parent dashboard), `ChildProgressWidget` (child dashboard) | FR-M7-01 … FR-M7-06 |
| M8 | Backend: `summary.js` (reads the week's tasks and entries the reader may see), `ai/aiClient.js` (the single AI module: Google Gemini with `GEMINI_API_KEY`, otherwise the mock used in tests and CI), `ai/prompts.js` (parent and specialist prompts with the same safety rules). Frontend: `WeeklySummaryPage` (parent, specialist: week selection, "AI-generated" label, links to the source records) | FR-M8-01 … FR-M8-07 |

---

## 3. Data Model

Every child-related record has a `child_id`, so the backend can check access to the child before it reads or writes the record.

```mermaid
erDiagram
    USER ||--o{ CHILD : "parent of"
    USER ||--o| CHILD : "child account"
    CHILD ||--o{ SPECIALIST_LINK : has
    USER ||--o{ SPECIALIST_LINK : "specialist in"
    CHILD ||--o{ EVENT : has
    CHILD ||--o{ TASK : has
    CHILD ||--o{ ENTRY : has
    CHILD ||--o{ DOCUMENT : has
    USER {
        int id
        string name
        string email
        string password_hash
        string role "parent | specialist | child"
    }
    CHILD {
        int id
        int parent_id
        int user_id "child's own account"
        string name
    }
    SPECIALIST_LINK {
        int id
        int child_id
        int specialist_id
        string specialist_type
        datetime linked_at
    }
    EVENT {
        int id
        int child_id
        int created_by
        string title
        datetime starts_at
        datetime ends_at
        string event_type
    }
    TASK {
        int id
        int child_id
        int assigned_by
        string title
        string description
        string development_area
        date due_date
        string status "pending | done"
    }
    ENTRY {
        int id
        int child_id
        int specialist_id
        date entry_date
        string entry_type
        string development_area
        string title
        string notes
        boolean edited
        datetime created_at
    }
    DOCUMENT {
        int id
        int child_id
        int uploaded_by
        string file_name
        string stored_name
        string mime_type
        datetime uploaded_at
    }
```

---

## 4. API / Interfaces

All endpoints except `/api/health` and `/api/auth/login` need a valid JWT. Endpoints with `:childId` also check that the user is the child's parent, a currently linked specialist, or the child.

| Method | Endpoint | Description | Module |
|---|---|---|---|
| GET | `/api/health` | Health check | – |
| POST | `/api/auth/login` | Log in with email and password, returns a JWT and the user's role | M1 |
| GET | `/api/auth/me` | Returns the logged-in user | M1 |
| GET | `/api/children` | Parent: own children · Specialist: linked children · Child: self | M2 |
| GET | `/api/children/:childId/specialists` | List linked specialists (parent only) | M2 |
| POST | `/api/children/:childId/specialists` | Link a registered specialist by email and type (parent only) | M2 |
| DELETE | `/api/children/:childId/specialists/:specialistId` | Unlink a specialist (parent only) | M2 |
| GET | `/api/children/:childId/tasks` | List the child's tasks (parent, linked specialist, child) | M4 |
| POST | `/api/children/:childId/tasks` | Assign a task (parent, linked specialist) | M4 |
| PATCH | `/api/children/:childId/tasks/:taskId` | Mark a task as done (child) | M4 |
| GET | `/api/children/:childId/documents` | List documents (parent, linked specialist) | M6 |
| POST | `/api/children/:childId/documents` | Upload a PDF, JPEG or PNG (parent, linked specialist) | M6 |
| GET | `/api/children/:childId/documents/:documentId/file` | View or download a document (parent, linked specialist) | M6 |
| GET | `/api/children/:childId/summary?week=...` | Get the weekly summary with source record ids (parent, linked specialist) | M8 |
| GET | `/api/children/:childId/events?week=...` | List schedule events for the selected week (parent, linked specialist, child) | M3 |
| POST | `/api/children/:childId/events` | Create a schedule event (parent, linked specialist) | M3 |
| PUT | `/api/children/:childId/events/:eventId` | Update a schedule event (event creator) | M3 |
| DELETE | `/api/children/:childId/events/:eventId` | Delete a schedule event (event creator) | M3 |
| GET | `/api/children/:childId/entries` | List specialist observation entries (parent, linked specialist) | M5 |
| POST | `/api/children/:childId/entries` | Create an observation entry (linked specialist) | M5 |
| PUT | `/api/children/:childId/entries/:entryId` | Edit an observation entry and set edited=true (authoring specialist) | M5 |
| GET | `/api/children/:childId/statistics/weekly?week=...` | Get weekly task completion rate overall and by area for the Monday–Sunday week of the given day (parent, linked specialist, child) | M7 |

---

## 5. Critical Flows

### Flow 1: Linking and unlinking a specialist

```mermaid
sequenceDiagram
    actor Parent
    participant FE as React
    participant API as Express
    participant DB as SQLite
    Parent->>FE: enter specialist email and type
    FE->>API: POST /api/children/:childId/specialists (JWT)
    API->>API: verify JWT, role = parent, parent owns child
    API->>DB: find specialist by email
    DB-->>API: specialist
    API->>DB: insert SPECIALIST_LINK
    API-->>FE: 201 Created
    FE-->>Parent: specialist appears in the list
    Parent->>FE: unlink (confirm)
    FE->>API: DELETE /api/children/:childId/specialists/:id
    API->>DB: delete SPECIALIST_LINK
    API-->>FE: 204 No Content
    Note over API,DB: Later requests of that specialist about the child return 403
```

### Flow 2: Assigning and completing a task

```mermaid
sequenceDiagram
    actor Specialist
    actor Child
    participant FE as React
    participant API as Express
    participant DB as SQLite
    Specialist->>FE: fill in the task form
    FE->>API: POST /api/children/:childId/tasks (JWT)
    API->>API: verify JWT, specialist is linked to child
    API->>DB: insert TASK (status = pending)
    API-->>FE: 201 Created
    Child->>FE: open "My tasks"
    FE->>API: GET /api/children/:childId/tasks
    API-->>FE: tasks
    Child->>FE: mark task as done
    FE->>API: PATCH /api/children/:childId/tasks/:taskId {status: done}
    API->>DB: update TASK
    API-->>FE: 200 OK
    Note over Specialist,FE: The specialist now sees the status as done
```

### Flow 3: Weekly AI summary

```mermaid
sequenceDiagram
    actor Parent
    participant FE as React
    participant API as Express
    participant DB as SQLite
    participant AI as AI module
    Parent->>FE: open weekly summary
    FE->>API: GET /api/children/:childId/summary?week=...
    API->>API: verify JWT and access to child
    API->>DB: read the week's tasks and entries the parent may see
    DB-->>API: records
    API->>AI: prompt for parent + records
    AI-->>API: summary text (mock in tests)
    API-->>FE: summary + source record ids
    FE-->>Parent: summary labelled "AI-generated" with links to sources
```

---

## 6. User Interface

| Screen | Image | Module |
|---|---|---|
| Weekly Schedule | [m3-m5-m7-sketches.jpg](img/m3-m5-m7-sketches.jpg) | M3 |
| Specialist Entries | [m3-m5-m7-sketches.jpg](img/m3-m5-m7-sketches.jpg) | M5 |
| Weekly Statistics | [m3-m5-m7-sketches.jpg](img/m3-m5-m7-sketches.jpg) | M7 |

![UI Sketches for M3, M5, and M7](img/m3-m5-m7-sketches.jpg)

---

## 7. Change Log

| Date | Change | By |
|---|---|---|
| 2026-10-27 | First version: architecture, technology stack, data model, M1/M2 design, API, critical flows | Atakan Yurdasucu |
| 2026-12-04 | Fix the UI sketches image link: move the image to `docs/img/m3-m5-m7-sketches.jpg` (MAG-56) | Yasin Mirza Bozkurt |
| 2026-12-05 | Final version: architecture, technology stack, M1/M2 components and data model checked against the code; real file names for M1 and M2, no router, bcryptjs, `event_type` in EVENT (MAG-66) | Atakan Yurdasucu |
| 2026-12-06 | M6 components checked against the code: real file names, upload folder and file type check (MAG-59) | Gökhan Kara |
| 2026-12-06 | M8 components checked against the code: real file names, Gemini or mock AI, `WeeklySummaryPage` (MAG-61) | Gökhan Kara |
