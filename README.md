# ClassLens

[![CI](https://github.com/saipalikala/classlens/actions/workflows/ci.yml/badge.svg)](https://github.com/saipalikala/classlens/actions/workflows/ci.yml)

**Capture code from the classroom screen, understand any line instantly, without breaking your flow.**

**🔗 Live demo: <https://classlens-b99w.onrender.com>** &nbsp;·&nbsp; free host, so the first visit may take ~30s to wake.

Students often can't keep up when a teacher shows code on a projector: they miss lines while typing, and when
they don't understand something, asking about it (to a person or a chatbot) interrupts the flow. ClassLens fixes both:

1. **Capture:** snap a photo of the screen; a vision model turns it into editable code.
2. **Understand:** highlight any word or line and the explanation appears **in the margin, next to that line**. The
   highlight stays on the page, so the notes slowly become the student's own.
3. **Read:** teachers share notes with a class code; students read them in the app and highlight anything unclear.
4. **See the gaps:** everything students ask shows up on the teacher's dashboard, with their name.

Sign in with Google to keep your notebooks, highlights and margin notes on every device.

> Next: live updates with WebSockets, and answers that search across all of the teacher's notes (RAG).

## Features

- 📸 Photo → code using a vision model (camera on phones, drag-drop, or Ctrl+V a screenshot)
- ✨ Highlight → **Explain** or **Ask a question**, or click anywhere in the margin to write one
- 📓 **A notebook, not a chat:** answers sit beside the line they explain, highlights are saved, the student's questions look handwritten, each class is a labelled notebook, and a ribbon marks where you stopped
- 🗣️ Replies in the language the student writes in, including Telugu-English and Hindi-English
- 📚 **Class material:** PDF (shown with its original layout), Word, text or pasted notes, read in the browser
- 🧠 **Study guide:** summary, main concepts, must-know points and practice questions, made once per material and shared by the class
- 🧑‍🏫 **Teacher dashboard:** where students get stuck, what kind of questions they ask (why, how, example, comparison…), and what they typed
- 🗓️ **Plan for the next class:** what confuses students, and how to explain it clearly and in depth
- 🔌 **Swappable AI provider:** Gemini (free tier) by default, Claude by changing one setting
- 💸 **Cost-aware model routing**
  - Quick explanations → a small, fast model (Gemini 3.5 Flash-Lite)
  - Deep explanations, follow-ups and large code blocks → a stronger model (Gemini 4 Hydrogen)
  - If the stronger model is busy or its free limit is used up, the quick model answers instead
  - Only the highlight and a little text around it are sent, not the whole document
  - In-memory cache: repeated questions (many students highlight the same thing) cost nothing
  - `/api/stats` reports requests, estimated cost at list price, and % saved compared to one large model
- 🧪 **Demo mode:** runs without an API key using realistic mock answers

## Tech stack

| Layer | Tech |
|---|---|
| Frontend | React 19, Vite, Tailwind CSS v4, react-pdf |
| Backend | Node.js, Express, Multer (uploads), Mammoth (Word files) |
| Database | Turso (libSQL / cloud SQLite); falls back to a local file for development |
| Auth | Google Sign-In (`google-auth-library`), HttpOnly session cookies (only a hash of the session id is stored) |
| AI | Google Gemini API (`@google/genai`), with Anthropic Claude (`@anthropic-ai/sdk`) as an alternative |
| Tests / CI | Node's built-in test runner (`node --test`) + GitHub Actions |
| Deploy | One service on Render (serves API + built frontend) with the database on Turso; Dockerfile included for any host |

## Run it locally

You need Node.js 22.13 or newer.

```bash
cd classlens
npm install        # installs root, server and client dependencies
npm run dev        # starts the API (port 4000) and the web app together
```

Open <http://localhost:5173>. For real AI answers, copy `server/.env.example` to `server/.env` and set
`GEMINI_API_KEY` (leave it empty for demo mode), then restart `npm run dev`.

Get a free Gemini key at <https://aistudio.google.com/apikey>. The free tier has request limits, and Google may
use free-tier content to improve its products, so don't upload anything private.

### Switching models

Everything is set in `server/.env`; no code changes are needed:

```bash
AI_PROVIDER=claude                 # use Claude instead of Gemini (needs ANTHROPIC_API_KEY)
AI_MODEL_DEEP=gemini-4-carbon      # or upgrade a single job to a stronger model (paid)
```

## API

| Method | Route | What it does |
|---|---|---|
| `POST` | `/api/capture` | multipart `image` → `{ code, language, model, costUsd }` |
| `POST` | `/api/explain` | `{ selection, context, mode: "quick"\|"deep", history?, question? }` → `{ answer, model, modelLabel, tier, cached, costUsd }` |
| `POST` | `/api/classes` | `{ name }` → `{ code, name, teacherKey }` |
| `GET` | `/api/classes/:code` | class name and list of material |
| `POST` | `/api/classes/:code/students` | join: `{ studentId, name }` |
| `GET` `DELETE` | `/api/classes/:code/students/:id` | 🔒 what one student asked, or remove them and their questions |
| `GET` | `/api/classes/:code/materials/:id` | one material (`/file` for the PDF itself) |
| `POST` | `/api/classes/:code/materials/:id/guide` | study guide; created on the first request, then reused |
| `POST` | `/api/classes/:code/materials` | 🔒 upload `file`, or `{ title, text }` |
| `DELETE` | `/api/classes/:code/materials/:id` | 🔒 delete it and its questions |
| `GET` | `/api/classes/:code/insights` | 🔒 what students highlighted and asked |
| `POST` | `/api/classes/:code/plan` | 🔒 AI plan for the next class |
| `GET` | `/api/stats` | requests, cache hits, spend, % saved |
| `GET` | `/api/sample` | sample code for demos |
| `GET` | `/api/health` | `{ ok, mock, provider }` |

🔒 = needs the `x-teacher-key` header. To ask about class material, `/api/explain` also takes `classCode`,
`materialId`, `studentId` (a random id) and `place`. Names are stored in the database for the teacher only; they are
never sent to the AI.

## How the routing works

```
highlight ──► is it a follow-up, "go deeper", or a big code block?
                 │ no                          │ yes
                 ▼                             ▼
          quick model                   deep model
          (2-3 sentences)               (detailed, ~150 words)
                 │                             │
                 └──── cache first-turn answers ┘
```

## Tests

```bash
npm test        # runs the server test suite (Node's built-in runner, no extra dependency)
```

- **Unit tests** (`server/src/pricing.test.js`) cover the cost-aware routing math: per-model pricing, the running totals behind `/api/stats`, and cache-hit accounting.
- **Integration tests** (`server/test/api.test.js`) run the real Express app against a throwaway local database with the AI in demo mode — no API key, no network, no Turso — and walk the whole class flow: create a class, join it, upload a note, ask about a highlight, and confirm it reaches the teacher's dashboard. They also check the guard rails (wrong teacher key, joining without a name, asking about class material without joining).

GitHub Actions runs the tests and a production build of the client on every push and pull request (see `.github/workflows/ci.yml`).

## Deploy

ClassLens is live on **Render + Turso** (one service serving the API and the built frontend). It also runs as **one Railway service** the same way; the steps below cover Railway, and Render is identical apart from where you click.

Keep the API and frontend on **one domain**: the sign-in cookie is only sent to the site that set it, so a frontend on another domain (for example Vercel) would never be signed in.
Keep them together: the sign-in cookie is only sent to the site that set it, so a frontend on another domain
(for example Vercel) would never be signed in.

1. **Railway:** New Project -> Deploy from GitHub repo -> `classlens`. Railway runs `npm install` (which also installs
   `server/` and `client/`), `npm run build` and `npm start` by itself.
2. **Volume:** right-click the service -> Attach volume, mount path `/data`. Classes, notes and accounts live in a
   SQLite file there; without a volume they are lost on every deploy.
3. **Variables:**

   | Name | Value |
   |---|---|
   | `GEMINI_API_KEY` | your Gemini key |
   | `GOOGLE_CLIENT_ID` | the Web client's Client ID |
   | `VITE_GOOGLE_CLIENT_ID` | the same Client ID (built into the page at build time) |
   | `TURSO_URL` | your Turso database URL (`libsql://…`) |
   | `TURSO_AUTH_TOKEN` | the Turso auth token |
   | `TRUST_PROXY` | `1` (so the usage limits can tell visitors apart, and the cookie gets `Secure`) |
   | `MOCK_AI` | `true` to run without spending any AI quota (optional) |

   With Turso set, the database lives in the cloud and no volume is needed. Without `TURSO_URL`, the server falls
   back to a local SQLite file at `DATA_DIR` (set a volume so it survives redeploys).

4. **Domain:** Settings -> Networking -> Generate Domain, e.g. `https://classlens-production.up.railway.app`.
5. **Google Cloud:** Google Auth Platform -> Clients -> your Web client -> add that address under
   *Authorized JavaScript origins*. While the app is in *Testing*, only test users can sign in; click
   *Publish app* under Audience before real students use it.

## Usage limits

| What | Limit |
|---|---|
| Questions in a class | 15 a minute per student (not per address: a class often shares one Wi-Fi) |
| Scanning without a class | 300 requests per 10 minutes per address |
| AI requests per day | 1500 in total, 500 per class, 200 for everyone without a class (change in `.env`) |
| New classes, joining, uploads, wrong codes | limited per hour or per 10 minutes, see `limits.js` |

When many students ask the same thing at the same moment, they share one AI request.

## Project structure

```
server/src/
  index.js     Express routes, validation, error handling (exports `app` for tests)
  ai.js        prompts, routing and cache (knows nothing about a specific AI company)
  providers/   gemini.js and claude.js: same generate() function, different APIs
  db.js        Turso/libSQL tables: classes, students, materials, questions, users, sessions, notes
  auth.js      Google sign-in, sessions, and linking classes/notes to an account
  classes.js   class, upload, dashboard and margin-note routes
  teaching.js  study guides, sorting questions by type, class plans (AI answers as JSON)
  limits.js    rate limits and the daily AI budget
  pricing.js   prices, cost/savings stats  (+ pricing.test.js)
  mock.js      demo mode answers
server/test/
  api.test.js  end-to-end tests over the whole class flow
client/src/
  pages/       HomePage (classes), ClassPage (notes list), ReaderPage, ScanPage, TeachPage
  anchors.js   remembers where a highlight is, so it survives reloads and other screen sizes
  components/  AnnotatedPage (page + margin), MarginNote, HighlightPopup, Notebook, StudyGuide, Insights…
  hooks/       useThreads (margin notes), useHash (tiny router)
  index.css    design tokens: colors, font, corner radius
```
