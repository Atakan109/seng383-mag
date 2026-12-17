# Demo Video Script

**Team name:** MAG  
**Length:** about 8 minutes  
**Last updated:** 2026-12-07

This script walks through all eight modules with the synthetic demo data from the seed script (MAG-74). Each scene lists who is logged in, what to click (the labels are the exact Turkish texts on the screen), what to say, and which requirements the scene shows. The spoken text is a suggestion; keep it short and natural.

---

## 1. Before recording

1. Run the seed **on the day of the recording**. The demo data is dated around the week the seed runs, so "this week" is filled in the schedule, the statistics and the AI summary.
   ```bash
   cd backend
   npm run seed
   npm start
   ```
   In a second terminal: `cd frontend && npm run dev`, then open http://localhost:5173.
2. AI summary: with `GEMINI_API_KEY` in `backend/.env` the summary is written by Gemini. Without a key the mock AI is used and the page shows the note *"Deneme modu"*. Decide before recording which one the video shows, and say it in scene 9.
3. Use three browser windows (or one normal and two private windows), one per role, so you do not log out between scenes:
   - Parent: `parent@mag.test`
   - Specialist: `specialist@mag.test`
   - Child: `child@mag.test`
   - Password for all: `SAMPLE_PASSWORD` in `backend/src/seed.js`.
4. Have these open in tabs for scene 10: the GitHub repository (a merged pull request and the Actions tab), the Jira board, and `docs/` (SRS, SDD, PMP). Check that the latest Actions run on `main` is green; if it is not, show only the pull request and do not show the Actions tab.
5. Zoom the browser to 125–150% so the text is readable in the video.
6. If something goes wrong during recording, run `npm run seed` again: it resets all data. Then click **Çıkış yap** and log in again in every window. The seed gives the users new ids, so a window that stays logged in no longer sees Demo Child.

---

## 2. Scenes

| # | Scene | Role | Time |
|---|---|---|---|
| 1 | Introduction | – | 0:00 – 0:30 |
| 2 | Login and roles (M1) | Parent, wrong password | 0:30 – 1:00 |
| 3 | Parent home page and weekly statistics (M7) | Parent | 1:00 – 1:30 |
| 4 | Linking a specialist – Flow 1 (M2) | Parent, Specialist | 1:30 – 2:30 |
| 5 | Weekly schedule (M3) | Parent | 2:30 – 3:10 |
| 6 | Tasks – Flow 2 (M4) | Specialist, Child | 3:10 – 4:20 |
| 7 | Specialist entries (M5) | Specialist, Parent | 4:20 – 5:10 |
| 8 | Documents (M6) | Parent, Child | 5:10 – 6:00 |
| 9 | Weekly AI summary – Flow 3 (M8) | Parent, Specialist | 6:00 – 7:20 |
| 10 | How we built it, and closing | – | 7:20 – 8:00 |

### Scene 1 – Introduction (0:00 – 0:30)

**Show:** the login page.

**Say:** "Hello, we are team MAG: Atakan Yurdasucu, Gökhan Kara and Yasin Mirza Bozkurt. Our project is a web platform where parents and specialists follow a child's development together: a shared weekly schedule, tasks, the specialists' observations, documents and a weekly summary written by AI. The AI only supports the adults; it never makes decisions. All data in this video is synthetic."

### Scene 2 – Login and roles (0:30 – 1:00) · M1

**Role:** parent window.

1. Type `parent@mag.test` with a wrong password and click **Giriş yap**. The error message appears.
2. Type the right password and click **Giriş yap**.

**Say:** "Each user logs in with an email and password. A wrong password gives the same message as an unknown email, so nobody can find out which emails are registered. Passwords are stored only as bcrypt hashes. After login, each role sees only its own pages."

**Shows:** FR-M1-01 … FR-M1-05, NFR-01.

### Scene 3 – Parent home page and weekly statistics (1:00 – 1:30) · M7

**Role:** parent.

1. Point at the **Çocuklarım** list and the module buttons next to *Demo Child*.
2. Point at the **Demo Child – Haftalık istatistik** card: the completion rate and the table by development area.
3. Click **‹ Önceki hafta** once, then **Sonraki hafta ›** to come back.

**Say:** "This is the parent's home page. The card shows how many of this week's tasks are done, overall and by development area, and we can move between weeks."

**Shows:** FR-M7-01 … FR-M7-03, FR-M7-06.

### Scene 4 – Linking a specialist, Flow 1 (1:30 – 2:30) · M2

**Role:** parent, then specialist.

1. Parent: click **Uzmanlar** for Demo Child. *Demo Specialist – Speech therapist* is in **Bağlı uzmanlar**.
2. Click **Bağlantıyı kaldır**, then **Evet, kaldır**. The list says *Henüz bağlı uzman yok.*
3. Specialist window: refresh. Demo Child is no longer in **Bağlı olduğum çocuklar**.
4. Parent: in **Uzman bağla**, type `specialist@mag.test` in **Uzmanın e-postası** and `Speech therapist` in **Uzmanlık türü**, then click **Uzmanı bağla**. The message *Demo Specialist bağlandı.* appears.
5. Specialist window: refresh. Demo Child is back.

**Say:** "Only the parent decides which specialists can see the child. When the link is removed, the specialist loses access at once, because the backend checks the link on every request, not only in the user interface."

**Shows:** FR-M2-01 … FR-M2-05, NFR-02, critical Flow 1.

### Scene 5 – Weekly schedule (2:30 – 3:10) · M3

**Role:** parent.

1. Click **Ana sayfaya dön**, then **Haftalık program** for Demo Child. This week's events from the seed are listed: the speech therapy session, the reading hour, the swimming lesson and the doctor's check-up.
2. In **Yeni etkinlik ekle**, fill in **Başlık** (e.g. *Park visit*), **Tarih** (a day this week), **Başlangıç saati**, **Bitiş saati**, choose **Spor / Aktivite** in **Tür**, and click **Etkinlik ekle**. The event appears in the list.

**Say:** "Parents and specialists share one weekly schedule for the child. Everyone who is linked to the child sees the same plan."

**Shows:** FR-M3-01, FR-M3-02, FR-M3-03.

### Scene 6 – Tasks, Flow 2 (3:10 – 4:20) · M4

**Role:** specialist, then child, then specialist.

1. Specialist: click **Görevler** for Demo Child. In **Görev ata**, fill in **Başlık** (e.g. *Describe your favourite toy*), **Gelişim alanı** (*Language*), **Bitiş tarihi** (a day this week) and click **Görevi ata**. The message *Görev atandı.* appears and the task is listed as *Bekliyor*.
2. Child window: click **Görevlerim**. The child sees only their own tasks. Click **Tamamlandı olarak işaretle** for the new task.
3. Specialist: refresh the tasks page. The task's status is now *Tamamlandı*.
4. Child: click **Ana sayfaya dön** and point at **Bu haftaki ilerlemem**; the count went up.

**Say:** "A parent or a linked specialist assigns a task with a development area and a due date. The child marks it as done, and the adult sees the new status right away. The child's progress card is updated too."

**Shows:** FR-M4-01 … FR-M4-06, FR-M7-04, FR-M7-05, critical Flow 2.

### Scene 7 – Specialist entries (4:20 – 5:10) · M5

**Role:** specialist, then parent.

1. Specialist: click **Gözlem kayıtları** for Demo Child. The seeded entries are listed; one has the *(Düzenlendi)* label.
2. In **Yeni kayıt**, choose a **Tür**, fill in **Başlık** and **Notlar** and click **Kaydı ekle**.
3. Click **Düzenle** on the new entry, change a word and click **Değişiklikleri kaydet**. The *(Düzenlendi)* label appears.
4. Parent: open **Gözlem kayıtları**. The parent reads the entries but has no form and no edit button.

**Say:** "Specialists write dated observations. An edited entry keeps a visible 'edited' label, so readers know it changed. The parent can read the entries, and the child cannot see them at all."

**Shows:** FR-M5-01 … FR-M5-06.

### Scene 8 – Documents (5:10 – 6:00) · M6

**Role:** parent, then child.

1. Parent: click **Dokümanlar** for Demo Child. The seeded *Development report.pdf* and *Drawing.png* are listed with type, uploader and date.
2. Click **Görüntüle** for *Drawing.png* (it opens in a new tab), then **İndir** for *Development report.pdf*.
3. In **Doküman yükle**, choose a text file that was renamed to `notlar.pdf` and click **Yükle**. (Prepare it before recording; the file picker may not let you choose a `.txt` file.) The backend checks the content, rejects it, and the message *Yalnızca PDF, JPEG veya PNG dosyası yüklenebilir.* appears.
4. Choose a PDF and click **Yükle**. *Doküman yüklendi.* appears and the file is at the top of the list.
5. Child window: the home page has no **Dokümanlar** button.

**Say:** "Parents and linked specialists keep reports and images in one place. Only PDF, JPEG and PNG files are accepted, and the backend checks the content of the file, not only its name. Children never see documents."

**Shows:** FR-M6-01 … FR-M6-05.

### Scene 9 – Weekly AI summary, Flow 3 (6:00 – 7:20) · M8

**Role:** parent, then specialist.

1. Parent: click **Haftalık özet** for Demo Child, then **Özeti oluştur**.
2. Point at the label **Yapay zeka tarafından üretildi (AI-generated)** and the note *Bu özet yalnızca bir öneridir…*.
3. Click one of the task references in the text, such as **[T12]** (the numbers change with every seed): the page jumps to that task in **Kaynak kayıtlar**. Click **Görevler sayfasını aç** to open the tasks page, then go back with **Ana sayfaya dön**.
4. Specialist: open **Haftalık özet** for the same week and click **Özeti oluştur**. The specialist gets a different prompt: with Gemini the text is more technical and grouped by development area; with the mock AI the suggestion at the end is for the next session (*…bir sonraki seansta…*) instead of for home.
5. Child window: there is no summary button.

**Say:** "The weekly summary is made from the child's tasks and the specialists' entries of the selected week. Parents and specialists get different prompts. Every summary is labelled as AI-generated, it links to the records it is based on, and the prompt tells the AI never to decide, diagnose or suggest a treatment. The AI only receives records the reader is allowed to see, and the API key stays on the backend."

If the video uses the mock AI, add: "Here the AI module runs in mock mode, which is also used in all automated tests; with an API key the same page shows a summary from Gemini."

**Shows:** FR-M8-01 … FR-M8-07, NFR-03, NFR-04, critical Flow 3.

### Scene 10 – How we built it, and closing (7:20 – 8:00)

**Show:** the Jira board, a merged pull request, the GitHub Actions run (only if it is green, see step 4 of section 1), and the `docs/` folder.

**Say:** "We planned the work in Jira with one epic per module and worked in short sprints. Every change went through a pull request with a review. GitHub Actions runs the backend and frontend unit tests with a branch coverage check, and Playwright end-to-end tests for the critical flows. The SRS, the design document and the project management plan are in the docs folder. Thank you for watching."

---

## 3. Checklist after recording

- [ ] Every module M1–M8 appears at least once.
- [ ] The three critical flows (scenes 4, 6 and 9) are shown from start to end.
- [ ] No real personal data, real API key or `.env` file is visible on screen.
- [ ] The "AI-generated" label is readable in scene 9.
- [ ] The video is about 8 minutes long.
