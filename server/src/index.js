import express from "express";
import cors from "cors";
import multer from "multer";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { explain, capture } from "./ai.js";
import { MODELS, PROVIDER_NAME, USE_MOCK } from "./providers/index.js";
import { stats } from "./pricing.js";
import { classes, findMaterial, isTeacherOf, ownRecord, saveQuestion } from "./classes.js";
import { auth, me, session } from "./auth.js";
import { askLimit, perVisitor } from "./limits.js";
import { SAMPLE_CODE } from "./mock.js";

const app = express();
const PORT = process.env.PORT || 4000;

// Behind a host like Railway, the visitor's address comes from its proxy. Set TRUST_PROXY=1 there,
// or all visitors look like one person to the rate limits. Never set it without a proxy: addresses could be faked.
app.set("trust proxy", Number(process.env.TRUST_PROXY) || false);

// Only needed when the frontend runs on another domain. Otherwise other websites can't call this API.
app.use(cors({ origin: process.env.CLIENT_ORIGIN || false }));
app.use(express.json({ limit: "2mb" })); // pasted class notes can be long
app.use(session); // sets req.user when signed in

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

app.use("/api/auth", auth);
app.use("/api/me", me);
app.use("/api/classes", classes);

app.post("/api/capture", perVisitor, upload.single("image"), async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ error: "Upload a JPG, PNG or WEBP image (max 5 MB)." });
    const result = await capture({ base64: req.file.buffer.toString("base64"), mediaType: req.file.mimetype });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

app.post("/api/explain", askLimit, async (req, res, next) => {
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
          .map(({ role, content }) => ({ role, content: content.slice(0, 4000) }))
      : [];
    const ask = {
      selection: selection.trim(),
      context: String(context).slice(0, 3000),
      mode: mode === "deep" ? "deep" : "quick",
      question: typeof question === "string" && question.trim() ? question.trim().slice(0, 500) : undefined,
    };
    ask.general = req.body.general === true && Boolean(ask.question);

    // Asked from class material: the teacher should see it, even if the AI call fails afterwards.
    let material, classCode;
    if (req.body.materialId) {
      classCode = String(req.body.classCode).toUpperCase();
      material = await findMaterial(classCode, req.body.materialId);
      ask.selection = ask.selection.replace(/\s+/g, " "); // PDF text breaks in the middle of sentences
      // A teacher previewing their own notes sends no studentId, so they don't skew the dashboard.
      // A signed-in student is recognised from the session, on whichever device they use.
      const own = await ownRecord(classCode, req);
      const preview = !req.body.studentId && (await isTeacherOf(classCode, req));
      const studentId = preview ? null : (own?.student_id ?? (req.body.studentId && String(req.body.studentId).slice(0, 64)));
      if (studentId) {
        await saveQuestion({
          ...ask,
          classCode,
          materialId: material.id,
          studentId,
          place: String(req.body.place ?? "").slice(0, 40) || null,
        });
      } else if (!preview) {
        throw Object.assign(new Error("Join the class with your name first."), { status: 403 }); // no way around joining
      }
    }

    res.json(await explain({ ...ask, history: safeHistory, material: material?.title, classCode }));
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
  if (err.code === "LIMIT_FILE_SIZE")
    return res.status(413).json({ error: "That file is too big. Photos can be up to 5 MB, class notes up to 20 MB." });
  // Log only what helps debugging: raw SDK errors can contain request headers (and the API key).
  if (!(err.status < 500))
    console.error(
      `${err.name}: ${err.message}`,
      err.cause ? `| ${err.cause.status ?? ""} ${err.cause.body || err.cause.message}` : err.stack,
    );
  res.status(err.status || 500).json({ error: err.message || "Something went wrong." });
});

// Start listening only when run directly (`node src/index.js`), not when imported by the tests.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  app.listen(PORT, () => {
    console.log(
      `ClassLens API on http://localhost:${PORT} ${USE_MOCK ? "(demo mode: mock answers)" : `(live AI: ${PROVIDER_NAME})`}`,
    );
    if (!USE_MOCK) console.log("Models:", MODELS);
  });
}

// Exported so tests can start the app on an ephemeral port.
export { app };
