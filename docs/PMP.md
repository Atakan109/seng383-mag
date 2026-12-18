# Project Management Plan (PMP)

> The purpose of this PMP is to practice planning and tracking work in Jira. Keep it short: most of the content is a summary of what you set up in Jira.
> Keep this file at `docs/PMP.md`. Each section is one Jira epic (PMP-1 … PMP-6); mark the epic Done when the section is complete.
> Save screenshots in `docs/img/`.

| Section | Content | Required by |
|---|---|---|
| PMP-1 | Project, Jira setup, team and roles | Week 6 |
| PMP-2 | Work packages (epics) and sprint plan | Week 6 |
| PMP-3 | Progress review: mid-term (v0.1) | Mid-term evaluation (Week 8 / 9) |
| PMP-4 | Progress review: v0.2 | Week 10 |
| PMP-5 | Progress review: final (v1.0) | Final evaluation |
| PMP-6 | Retrospective | Final evaluation |

---

## PMP-1. Project and Team

### Project and Jira Setup

**Project in one sentence:** A web-based decision support platform that brings parents and specialists together around one shared weekly schedule, task list and record of observations for a child, with a role-based AI summary that supports decisions but never makes them.  
**Jira project key:** MAG  
**Jira board link:** https://seng383-mag.atlassian.net/jira/software/projects/MAG/boards/1  

Jira is connected to the team repository (https://github.com/Atakan109/seng383-mag) with the GitHub for Atlassian app. Every branch name and commit message starts with its Jira issue key (e.g., `MAG-20 Add PMP template`).

### Team and Roles

| Name | Jira / GitHub username | Role |
|---|---|---|
| Atakan Yurdasucu | Atakan Yurdasucu / Atakan109 | Project Manager, Developer (M1, M2) |
| Gökhan Kara | Gökhan Kara / gokhankaraa | Developer (M4, M6, M8) |
| Yasin Mirza Bozkurt | Yasin Mirza Bozkurt / ymirzabzkrt | Developer, Tester (M3, M5, M7) |

---

## PMP-2. Plan

### Work Packages (Epics)

> Number of tasks: tasks under the epic in Jira on the date of this section. Module tasks for Sprint 2 and 3 are created at the start of each sprint.

| Epic | Owner | Number of tasks | Planned sprint(s) |
|---|---|---|---|
| M1 – Login and roles | Atakan Yurdasucu | 0 | Sprint 2 |
| M2 – Linking specialists | Atakan Yurdasucu | 0 | Sprint 2 |
| M3 – Weekly schedule | Yasin Mirza Bozkurt | 0 | Sprint 2 |
| M4 – Tasks | Gökhan Kara | 3 (walking skeleton) | Sprint 1, Sprint 2 |
| M5 – Specialist entries | Yasin Mirza Bozkurt | 0 | Sprint 3 |
| M6 – Documents | Gökhan Kara | 0 | Sprint 3 |
| M7 – Weekly statistics | Yasin Mirza Bozkurt | 0 | Sprint 3 |
| M8 – Role-based AI summary | Gökhan Kara | 0 | Sprint 3 |

Documentation epics: PMP-1 … PMP-6 (Atakan), SRS and DESIGN (each member writes the sections of their own modules).

### Sprint Plan

| Sprint | Weeks | Sprint goal | Ends with |
|---|---|---|---|
| Sprint 1 | Weeks 4–6 (24 Oct – 8 Nov) | Repository, Jira and CI set up; SRS and SDD first version; walking skeleton (SQLite → Express → React) | Walking skeleton (v0.0), Week 6 |
| Sprint 2 | Weeks 7–9 (9 – 29 Nov) | M1–M4 working end to end with tests; first end-to-end test running in CI | Release v0.1, mid-term (Week 9, Section 2) |
| Sprint 3 | Week 10 (30 Nov – 6 Dec) | M5–M8; end-to-end tests for the 3 critical flows; branch coverage ≥ 40%; SRS and SDD final | Release v0.2, Week 10 |
| Sprint 4 | Weeks 11–12 (7 – 20 Dec) | An end-to-end test for each of M1–M8; branch coverage ≥ 60%; final report and demo | Release v1.0, final (Week 12) |

---

## PMP-3. Progress Review: Mid-term (v0.1)

**Review date:** 30 November 2026, end of Sprint 2 (first review on 23 November). Release: [v0.1](https://github.com/Atakan109/seng383-mag/releases/tag/v0.1).

**Jira board screenshot (end of Sprint 2, 30 Nov):**

![Sprint 2 board on 30 Nov 2026](img/pmp3-board-2026-11-30.png)

| Epic | Planned for this point | Status (Done / In progress / Not started) |
|---|---|---|
| M1 – Login and roles | Users table, login API (JWT), login page, first e2e test | **Done** – users table (MAG-35), login API (MAG-36), login page with a home page per role (MAG-37), first e2e test (login) running in CI with Playwright (MAG-47) |
| M2 – Linking specialists | Link API with the childAccess check, parent and specialist pages | **Done** – link API and childAccess (MAG-38), page for the parent to link and unlink specialists (MAG-39); the specialist sees the linked children on the home page |
| M3 – Weekly schedule | Event API and weekly schedule page | **Done** – event API (MAG-45), weekly schedule page with the add event form (MAG-46) |
| M4 – Tasks | Task API under `/api/children/:childId/tasks`, assign and child pages | **Done** – task API (MAG-41), assign task form and assigned tasks page (MAG-42), child tasks page with mark as done (MAG-43), task pages opened from the home page (MAG-51) |
| SRS | First version; requirement numbers for the critical flows | **Done** for this point – first version merged, Flow 2 (MAG-44) and Flow 3 (MAG-48) numbers added |
| DESIGN | First version; UI sketches for M3, M5, M7 | **Done** for this point – first version merged, sketches added (MAG-49); image link to be fixed in Sprint 3 |
| PMP-1, PMP-2, PMP-3 | Project, team, plan and mid-term review | **Done** |

**Sprint 2 progress:** 17 of 17 tasks done (16 planned + MAG-51 added during the sprint). Release v0.1 tagged on 30 Nov (MAG-50).

**Changes to the plan:**
- Sprint 2 started with planning and documentation: closing Sprint 1, creating the Sprint 2 tasks in Jira (12 Nov) and finishing the remaining SRS and SDD tasks. Coding started on 15 Nov with the users table (MAG-35).
- Login (MAG-35, MAG-36) is needed by every role-based page, so it was done first. The M3 and M4 APIs were built in parallel on top of it and use the same childAccess check.
- Sprint 2 was extended by one day (29 → 30 Nov) to finish the weekly schedule (MAG-45, MAG-46) and the first e2e test (MAG-47). Sprint 3 still ends on 6 Dec.
- MAG-51 was added during the sprint: the task pages (MAG-42, MAG-43) were merged but could not be opened from the home page.
- The first e2e test failed in CI because Playwright waited for the backend on a URL that returns 404; it now waits for `/api/auth/me`.

---

## PMP-4. Progress Review: v0.2

**Review date:** 6 December 2026, end of Sprint 3. Release: [v0.2](https://github.com/Atakan109/seng383-mag/releases/tag/v0.2).

**Jira board screenshot (end of Sprint 3, 6 Dec):**

![Sprint 3 board on 6 Dec 2026](img/pmp4-board-2026-12-06.png)

| Epic | Planned for this point | Status (Done / In progress / Not started) |
|---|---|---|
| M5 – Specialist entries | Entries API and specialist entries page | **Done** – entries API (MAG-52), page to add and edit entries with the "edited" label (MAG-53) |
| M6 – Documents | Documents API and documents page | **Done** – upload (PDF, JPEG, PNG), list and download API (MAG-58), documents page (MAG-59) |
| M7 – Weekly statistics | Statistics API, statistics on the parent and child home pages | **Done** – weekly completion rate API (MAG-54), statistics on both home pages (MAG-55) |
| M8 – Weekly AI summary | Summary API with role-based prompts, summary page | **Done** – summary API with separate parent and specialist prompts and a mock AI for tests (MAG-60), summary page with the "AI-generated" label and source links (MAG-61) |
| End-to-end tests | One e2e test for each of the 3 critical flows | **Done** – Flow 1 link and unlink a specialist (MAG-62), Flow 2 assign and complete a task (MAG-57), Flow 3 weekly AI summary (MAG-63); all run in CI |
| Coverage | Branch coverage ≥ 40%, checked in CI | **Done** – CI fails below 40% (MAG-64); at v0.2 the backend has 87% and the frontend 81% branch coverage |
| SRS | Final version | **Done** – final version (MAG-65) |
| DESIGN | Final version; fix the UI sketches image link | **Done** – image link fixed (MAG-56), final version checked against the code (MAG-66) |
| PMP-4 | Progress review for v0.2 | **Done** |

**Sprint 3 progress:** 18 tasks (17 planned + MAG-69 added during the sprint). 16 were done when the screenshot was taken; MAG-67 (this review) and MAG-68 (the v0.2 tag) were closed right after it. Release v0.2 tagged on 6 Dec.

**Changes to the plan:**
- MAG-69 was added during the sprint: while the SRS was being finished, we found that the old `/api/tasks` endpoint from the walking skeleton returned all tasks without a login. It was removed and a test checks that it stays closed.
- Most pull requests were opened in the last days of the sprint (M5 and M7 on 4 Dec, M6 and M8 on 6 Dec), so reviews and merges were done on 5–6 Dec. In Sprint 4 we will open smaller pull requests earlier.
- One member was away at the end of the sprint. With their agreement, small fixes and merge conflicts in their pull requests were fixed by another member, and the M6 and M8 pull requests were reviewed by a different member than planned.
- The weekly AI summary uses the mock AI in all tests and in CI; the end-to-end tests always run with the mock. Using the real Gemini API key for the demo moves to Sprint 4.

---

## PMP-5. Progress Review: Final (v1.0)

**Review date:** 18 December 2026, end of Sprint 4. Release: [v1.0](https://github.com/Atakan109/seng383-mag/releases/tag/v1.0).

**Jira board screenshot (end of Sprint 4, 18 Dec):**

![Sprint 4 board on 18 Dec 2026](img/pmp5-board-2026-12-18.png)

| Epic | Planned for this point | Status (Done / In progress / Not started) |
|---|---|---|
| End-to-end tests | One e2e test for each of M1–M8, all in CI | **Done** – M1 login (MAG-47), M2 Flow 1 (MAG-62), M3 weekly schedule (MAG-70), M4 Flow 2 (MAG-57), M5 specialist entries (MAG-71), M6 documents (MAG-73), M7 weekly statistics (MAG-72), M8 Flow 3 (MAG-63); 14 tests run in CI |
| Coverage | Branch coverage ≥ 60% | **Done** – backend 87%, frontend 81% (CI still fails below 40%) |
| M8 – Weekly AI summary | Real Gemini API for the demo | **Done** – real Gemini key in `backend/.env` only (MAG-76); all tests and CI still use the mock AI |
| Demo | Demo data and demo video script | **Done** – seed adds demo data around the current week (MAG-74), demo video script (MAG-75) |
| README | Final version | **Done** – setup, demo users, AI key and e2e tests (MAG-79) |
| PMP-5, PMP-6 | Final review and retrospective | **Done** – PMP-6 (MAG-78), this review (MAG-77) |
| Final report | Draft before the final evaluation | **In progress** – draft (MAG-80); the final version with the demo video link is uploaded to WebOnline by 3 Jan 2027 |

**Sprint 4 progress:** 12 tasks planned, none added during the sprint. 9 were done when the screenshot was taken; MAG-77 (this review) and MAG-81 (the v1.0 tag) are closed right after it, and MAG-80 (final report draft) continues until the report is submitted.

**Changes to the plan:**
- A statistics test used a fixed week and started failing on 7 Dec, which kept CI red for every pull request until the fix was merged on 14 Dec (MAG-54). Because of this, the e2e tests were merged on 14–17 Dec instead of our internal target of 13 Dec.
- The default Gemini model in the code (`gemini-2.5-flash`) returns 404 for new API keys. The model is now set in `backend/.env` (`GEMINI_MODEL`), and the README explains it. No code change was needed.

---

## PMP-6. Retrospective

- What worked well in using Jira:
  - Every piece of work had a Jira card, and branch names and commits started with the card key (e.g. `MAG-63-...`), so each PR could be traced back to its card.
  - Fixed reviewer rotation (Atakan → Gökhan → Mirza → Atakan); the reviewer merges. When a reviewer was away, another member reviewed, so work did not stop.
  - Two-week sprints with a board review at the end of each sprint (PMP-3, PMP-4) showed early what was late.
  - CI on every PR (tests + coverage ≥ 40%) caught broken code before merge.
- What we would do differently:
  - Open smaller PRs earlier. In Sprint 3 most PRs were opened in the last two days, and some were stacked on each other, so reviews and merges piled up.
  - Add a Jira card for unplanned work as soon as it appears (like MAG-69), not later.
