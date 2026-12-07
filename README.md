# ClassLens

**Capture code from the classroom screen, understand any line instantly, without breaking your flow.**

Students often can't keep up when a teacher shows code on a projector: they miss lines while typing, and when
they don't understand something, asking about it (to a person or a chatbot) interrupts the flow. ClassLens fixes both:

1. **Capture:** snap a photo of the screen; a vision model turns it into editable code.
2. **Understand:** highlight any word or line and get an explanation in a **side thread**. The main view stays
   clean, and every question has its own small conversation.

> Status: **V1** (student core). Next: login and memory (V2), live classroom mode with a teacher confusion
> dashboard (V3), explanations grounded in the teacher's course notes using RAG (V4).

## Features (V1)

- 📸 Photo → code using a vision model (camera on phones, drag-drop, or Ctrl+V a screenshot)
- ✨ Highlight → popup → **Explain** (quick) or **Go deeper**
- 🧵 Side threads with follow-up questions, separate from the main view
- 🔌 **Swappable AI provider:** Gemini (free tier) by default, Claude by changing one setting
- 💸 **Cost-aware model routing**
  - Quick explanations → a small, fast model (Gemini 3.5 Flash-Lite)
  - Deep explanations, follow-ups and large code blocks → a stronger model (Gemini 4 Hydrogen)
  - Only the highlight + 2 lines around it are sent, not the whole program
  - In-memory cache: repeated questions (many students highlight the same thing) cost nothing
  - Live counter: requests, estimated cost at list price, and % saved compared to sending everything to one large model
- 🧪 **Demo mode:** runs without an API key using realistic mock answers

## Tech stack

| Layer | Tech |
|---|---|
| Frontend | React 19, Vite, Tailwind CSS v4 |
| Backend | Node.js, Express, Multer (image upload) |
| AI | Google Gemini API (`@google/genai`), with Anthropic Claude (`@anthropic-ai/sdk`) as an alternative |
| Deploy | Vercel (frontend) + Railway (backend), or the backend alone serving the built frontend |

## Run it locally

You need Node.js 22 or newer.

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
| `GET` | `/api/stats` | requests, cache hits, spend, % saved |
| `GET` | `/api/sample` | sample code for demos |
| `GET` | `/api/health` | `{ ok, mock, provider }` |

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

## Deploy

**Option A: one Railway service.** Build the client (`cd client && npm run build`), then deploy `server/`.
Express serves `client/dist` automatically. Set `GEMINI_API_KEY` in Railway's variables.

**Option B: split.** Deploy `client/` to Vercel with `VITE_API_URL=https://<your-railway-app>`, and `server/` to
Railway with `CLIENT_ORIGIN=https://<your-vercel-app>`.

## Project structure

```
server/src/
  index.js     Express routes, validation, error handling
  ai.js        prompts, routing and cache (knows nothing about a specific AI company)
  providers/   gemini.js and claude.js: same generate() function, different APIs
  pricing.js   prices, cost/savings stats
  mock.js      demo mode answers
client/src/
  App.jsx                 state: code + side threads
  components/CapturePanel photo / paste / sample
  components/CodeView     code display, highlight detection, popup
  components/ThreadCard   one side thread with follow-ups
  components/StatsBar     live cost savings
```
