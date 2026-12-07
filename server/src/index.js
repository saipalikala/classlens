import express from "express";
import cors from "cors";
import multer from "multer";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { explain, capture } from "./ai.js";
import { MODELS, PROVIDER_NAME, USE_MOCK } from "./providers/index.js";
import { stats } from "./pricing.js";
import { classes, findMaterial, saveQuestion } from "./classes.js";
import { SAMPLE_CODE } from "./mock.js";

const app = express();
const PORT = process.env.PORT || 4000;

app.use(cors({ origin: process.env.CLIENT_ORIGIN || true }));
app.use(express.json({ limit: "2mb" })); // pasted class notes can be long

const ALLOWED_IMAGES = ["image/jpeg", "image/png", "image/webp"];
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => cb(null, ALLOWED_IMAGES.includes(file.mimetype)),
});

app.get("/api/health", (_req, res) => res.json({ ok: true, mock: USE_MOCK, provider: PROVIDER_NAME }));

app.get("/api/sample", (_req, res) => res.json({ code: SAMPLE_CODE, language: "python" }));

app.get("/api/stats", (_req, res) => {
  const savedPct = stats.baselineUsd > 0 ? (1 - stats.costUsd / stats.baselineUsd) * 100 : 0;
  res.json({ ...stats, savedPct });
});

app.use("/api/classes", classes);

app.post("/api/capture", upload.single("image"), async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ error: "Upload a JPG, PNG or WEBP image (max 5 MB)." });
    const result = await capture({ base64: req.file.buffer.toString("base64"), mediaType: req.file.mimetype });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

app.post("/api/explain", async (req, res, next) => {
  try {
    const { selection, context = "", mode = "quick", history = [], question } = req.body || {};
    if (typeof selection !== "string" || !selection.trim()) {
      return res.status(400).json({ error: "Highlight some text first." });
    }
    if (selection.length > 2000) {
      return res.status(400).json({ error: "That selection is too long. Highlight a smaller part." });
    }
    const safeHistory = Array.isArray(history)
      ? history
          .filter((m) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
          .slice(-10)
      : [];
    const ask = {
      selection: selection.trim(),
      context: String(context).slice(0, 1500),
      mode: mode === "deep" ? "deep" : "quick",
      question: typeof question === "string" && question.trim() ? question.trim().slice(0, 500) : undefined,
    };

    // Asked from class material: the teacher should see it, even if the AI call fails afterwards.
    let material;
    if (req.body.materialId) {
      material = findMaterial(req.body.classCode, req.body.materialId);
      ask.selection = ask.selection.replace(/\s+/g, " "); // PDF text breaks in the middle of sentences
      // A teacher previewing their own notes sends no studentId, so they don't skew the dashboard.
      if (req.body.studentId) {
        saveQuestion({
          ...ask,
          classCode: String(req.body.classCode).toUpperCase(),
          materialId: material.id,
          studentId: String(req.body.studentId).slice(0, 64),
          place: String(req.body.place ?? "").slice(0, 40) || null,
        });
      }
    }

    res.json(await explain({ ...ask, history: safeHistory, material: material?.title }));
  } catch (err) {
    next(err);
  }
});

// In production, serve the built React app from the same server (one Railway service).
const here = path.dirname(fileURLToPath(import.meta.url));
const clientDist = path.resolve(here, "../../client/dist");
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get(/^\/(?!api).*/, (_req, res) => res.sendFile(path.join(clientDist, "index.html")));
}

// Central error handler: friendly messages, details in the server log.
app.use((err, _req, res, _next) => {
  if (err.code === "LIMIT_FILE_SIZE") return res.status(413).json({ error: "That file is too big. Photos can be up to 5 MB, class notes up to 20 MB." });
  // Log only what helps debugging: raw SDK errors can contain request headers (and the API key).
  if (!(err.status < 500)) console.error(`${err.name}: ${err.message}`, err.cause ? `| ${err.cause.status ?? ""} ${err.cause.body || err.cause.message}` : err.stack);
  res.status(err.status || 500).json({ error: err.message || "Something went wrong." });
});

app.listen(PORT, () => {
  console.log(`ClassLens API on http://localhost:${PORT} ${USE_MOCK ? "(demo mode: mock answers)" : `(live AI: ${PROVIDER_NAME})`}`);
  if (!USE_MOCK) console.log("Models:", MODELS);
});
