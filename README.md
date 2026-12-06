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

- 📸 Photo → code using Claude vision (camera on phones, drag-drop, or Ctrl+V a screenshot)
- ✨ Highlight → popup → **Explain** (quick) or **Go deeper**
- 🧵 Side threads with follow-up questions, separate from the main view
- 💸 **Cost-aware model routing**
  - Quick explanations → Claude Haiku 5.5 ($0.10 / $0.50 per 1M tokens)
  - Deep explanations, follow-ups and large code blocks → Claude Sonnet 5.5
  - Only the highlight + 2 lines around it are sent, not the whole program
  - In-memory cache: repeated questions (many students highlight the same thing) cost nothing
  - Live counter: requests, cache hits, money spent, and % saved compared to sending everything to one large model
- 🧪 **Demo mode:** runs without an API key using realistic mock answers

## Tech stack

| Layer | Tech |
|---|---|
| Frontend | React 19, Vite, Tailwind CSS v4 |
| Backend | Node.js, Express, Multer (image upload) |
| AI | Anthropic Claude API (`@anthropic-ai/sdk`): Haiku 5.5 + Sonnet 5.5 |
| Deploy | Vercel (frontend) + Railway (backend), or the backend alone serving the built frontend |

## Run it locally

You need Node.js 20 or newer.

```bash
cd classlens
npm install        # installs root, server and client dependencies
npm run dev        # starts the API (port 4000) and the web app together
```

Open <http://localhost:5173>. For real AI answers, copy `server/.env.example` to `server/.env` and set
`ANTHROPIC_API_KEY` (leave it empty for demo mode), then restart `npm run dev`.

Get an API key at <https://console.anthropic.com> (you pay per use; this app's quick explanations cost about
$0.0001 each).

## API

| Method | Route | What it does |
|---|---|---|
| `POST` | `/api/capture` | multipart `image` → `{ code, language, model, costUsd }` |
| `POST` | `/api/explain` | `{ selection, context, mode: "quick"\|"deep", history?, question? }` → `{ answer, model, tier, cached, costUsd }` |
| `GET` | `/api/stats` | requests, cache hits, spend, % saved |
| `GET` | `/api/sample` | sample code for demos |
| `GET` | `/api/health` | `{ ok, mock }` |

## How the routing works

```
highlight ──► is it a follow-up, "go deeper", or a big code block?
                 │ no                          │ yes
                 ▼                             ▼
          Claude Haiku 5.5              Claude Sonnet 5.5
          (2-3 sentences)               (detailed, ~150 words)
                 │                             │
                 └──── cache first-turn answers ┘
```

## Deploy

**Option A: one Railway service.** Build the client (`cd client && npm run build`), then deploy `server/`.
Express serves `client/dist` automatically. Set `ANTHROPIC_API_KEY` in Railway's variables.

**Option B: split.** Deploy `client/` to Vercel with `VITE_API_URL=https://<your-railway-app>`, and `server/` to
Railway with `CLIENT_ORIGIN=https://<your-vercel-app>`.

## Project structure

```
server/src/
  index.js     Express routes, validation, error handling
  ai.js        Claude calls: capture (vision) + explain (routing, cache)
  pricing.js   model choice, prices, cost/savings stats
  mock.js      demo mode answers
client/src/
  App.jsx                 state: code + side threads
  components/CapturePanel photo / paste / sample
  components/CodeView     code display, highlight detection, popup
  components/ThreadCard   one side thread with follow-ups
  components/StatsBar     live cost savings
```
