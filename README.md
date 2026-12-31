# StudyCompanion

StudyCompanion is a personal study workspace built with React and TypeScript. Upload a lecture, ask questions alongside the original PDF, and turn the material into practice questions and revision cards. Each lecture has one conversation, so you can follow a topic across pages without switching chats.

The app runs in your browser and stores study data on your device. Online tutoring requires a connection to an AI provider.

## Quick start

### Windows release ZIP

1. Install Node.js 24 and extract the entire ZIP into a new folder.
2. Close any previous StudyCompanion terminal.
3. Double-click **Start StudyCompanion.cmd** and leave the terminal open.
4. Open [StudyCompanion](http://localhost:5173/) if the browser does not open automatically.

The release includes a production build in `dist/`. You can run it without installing project dependencies. On other systems with Node.js 24, run `node server/ready.mjs` from the extracted folder and open the same address.

### Connect the tutor

Open **Tutor → Sign in to AI**, allow the Puter sign-in window, then select **Test connection**. The test sends a short request without your lecture notes. A successful sign-in confirms your account session. A successful test confirms that the provider answered.

Puter does not require you to enter a separate API key. Account eligibility, usage limits and charges depend on the provider. You can still read imported notes, run focus sessions and use local relaxation tools without connecting AI.

## Your first study session

1. **Import a lecture.** Open a course and select **Upload lecture**. Supported formats include PDF, DOCX, PPTX, TXT, Markdown and ZIP archives containing supported files.
2. **Check the text.** For scanned pages, review the OCR output against the original. Handwriting, equations and diagrams can be misread. Correct important errors before generating study materials.
3. **Ask a question.** In a DBMS lecture, try *“Explain physical data independence using the student table from my slides.”* Follow up with *“What could change without affecting my SQL query?”*
4. **Practise.** Generate questions, submit your reasoning and request hints. Use the mistake notebook to revisit concepts you struggled with.
5. **Resume later.** Mark the lecture complete or save it for revision. The dashboard lets you reopen a recent lecture and search previous conversations.

## Study tools

| Area | What you can do |
| --- | --- |
| Learn | Read a PDF alongside chat, follow page references and ask about selected text. |
| Practice and revision | Choose a difficulty, work through hints, review flashcards and take mock exams. |
| Dashboard | Set daily goals and exam dates, check course progress and review recurring mistakes. |
| Focus sessions | Start a countdown, pause or resume, and include or skip scheduled breaks. Focus time excludes breaks. |
| Break Room | Mix ambient sounds, play mini-games and open entertainment shortcuts. |
| Support Space | Start guided breathing from **I’m overwhelmed**, try body relaxation or use Companion Chat. |

**How progress works.** A question counts once per section after you submit a reasoning step. Revealing the answer alone does not count. An independent solve requires a correct attempt without revealing the solution. Marking a lecture complete updates all its parts.

AI can make mistakes. Check explanations against your course materials. Support Space offers general wellbeing tools and cannot diagnose conditions or provide emergency care.

## Data and privacy

- Study records and uploaded files are stored in the browser using IndexedDB. Use the same browser profile and [localhost address](http://localhost:5173/) after upgrading. Clearing site data can erase your work.
- **Settings → Export JSON backup** saves study records, extracted notes, lecture chats and progress. Keep the JSON private and retain the original documents separately. Backups exclude original uploads, Companion conversations, timer sessions and sound preferences.
- Restoring a backup asks for confirmation and saves a recovery snapshot first. Restore keeps the current device’s AI settings. If saving fails, keep the tab open and use **Retry saving**.
- AI requests can include your question, recent turns and relevant study material. Keep the privacy guard enabled to limit lecture context to the active lecture. Avoid sharing sensitive information.
- Direct API keys stay in memory for the current tab. Puter manages its own sign-in session. Never put keys in chat, endpoint URLs, source code or a shared ZIP.

## Development

Use Node.js 24 and npm. From the project root, run

```sh
npm ci
npm run dev
```

The development launcher starts Vite at `http://localhost:5173` and the AI proxy at `http://127.0.0.1:8787`. Stop the release launcher first to free both ports.

### Optional server configuration

For the local proxy, copy `server/.env.example` to `server/.env` and set one authorised provider key using `OPENAI_API_KEY` or `GEMINI_API_KEY`. Restart the server, select the proxy in AI settings and test the connection. Keep `server/.env` out of version control and shared archives.

### Checks and production build

```sh
npm test
npm run lint
npm run build
```

The build runs TypeScript checks and writes the production app to `dist/`. Rebuild after source changes before using the release launcher. On Windows, `Verify Windows.cmd` installs the locked dependencies and runs the checks.

### Project structure

| Path | Purpose |
| --- | --- |
| `src/components/` | Study screens, tutor controls, focus sessions and support tools |
| `src/ai/` | Provider connections, streaming, tutoring and practice generation |
| `src/data/` | Document extraction, source references, progress and storage |
| `server/` | Development and production launchers, optional AI proxy |
| `tests/` | Automated checks for study workflows, chat, timers and games |
| `verification/` | Audit results and command logs |

The project uses Vite, React and TypeScript. PDF.js, Mammoth, JSZip and Tesseract.js handle document processing. React Markdown and KaTeX render formatted answers and maths.

## Verification scope

The audited release passed tests, lint and the production build on Linux with Node.js 24. Headless Chromium checks covered narrow-screen navigation, upload persistence, completion, snapshots and recovery after a simulated storage failure. The PDF reader and Puter SDK still trigger large-chunk warnings and load on demand for new profiles.

AI checks used mocks. Live provider responses, external integrations and Windows execution remain unverified. See `verification/results.txt` for the audit details.
