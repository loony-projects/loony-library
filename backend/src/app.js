import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import cors from "cors";
import "dotenv/config";
import { router as bookRouter } from "./routes/book.js";
import { router as categoriesRouter } from "./routes/categories.js";
import { router as sectionsRouter } from "./routes/sections.js";
import { router as searchRouter } from "./routes/search.js";
import { router as referenceRouter } from "./routes/reference.js";
import { router as importReportRouter } from "./routes/importReport.js";

import { authenticate, authRouter, editor, frontendOrigins } from "./auth.js";
import { featuresRouter, visibility } from "./features.js";
import { imageStore } from "./imageStore.js";
import { pool } from "./db.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// The built frontend (`npm run build` in frontend/). When it's there, this
// server is the whole site - app, API and images on one origin - which is
// how https://books.lovegood.in is served through the Cloudflare tunnel.
const FRONTEND_DIR = path.resolve(__dirname, "..", "..", "frontend", "dist");
const FRONTEND_INDEX = path.join(FRONTEND_DIR, "index.html");

export const app = express();
// cloudflared (or another reverse proxy on this machine) ends TLS: trust its
// X-Forwarded-Proto/Host so req.protocol, req.secure and req.hostname are the
// public ones (https://books.lovegood.in), not http://localhost:4000.
app.set("trust proxy", "loopback");

app.use(
  cors({
    origin: frontendOrigins(),
    credentials: true,
  }),
);
app.use(express.json({ limit: "2mb" }));
// On disk or in loony-s3 (IMAGE_STORE), at the same URLs either way.
app.use("/images", imageStore().serve("images"));
app.use("/covers", imageStore().serve("covers"));

// Liveness: the process answers. Readiness: it can also reach the database
// (within READY_TIMEOUT_MS) - what Docker's health check uses.
app.get("/api/health", (req, res) => res.json({ ok: true }));
const READY_TIMEOUT_MS = 2000;
app.get("/api/ready", async (req, res) => {
  let timer;
  try {
    await Promise.race([
      pool.query("select 1"),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("timeout")), READY_TIMEOUT_MS);
      }),
    ]);
    res.json({ ok: true, database: "up" });
  } catch {
    res.status(503).json({ ok: false, database: "down" });
  } finally {
    clearTimeout(timer);
  }
});
app.use("/api", authenticate, authRouter, featuresRouter);
app.use("/api", visibility);
app.use("/api", (req, res, next) =>
  ["GET", "HEAD", "OPTIONS"].includes(req.method)
    ? next()
    : editor(req, res, next),
);
app.use("/api", importReportRouter);
app.use("/api", bookRouter);
app.use("/api", categoriesRouter);
app.use("/api", sectionsRouter);
app.use("/api", searchRouter);
app.use("/api", referenceRouter);

// Frontend files, then index.html for the app's own routes (/books/x/...),
// so a reload or a shared link works. Checked per request: building the
// frontend doesn't need a restart.
const frontendFiles = express.static(FRONTEND_DIR, { index: false });
app.use((req, res, next) => (fs.existsSync(FRONTEND_INDEX) ? frontendFiles(req, res, next) : next()));
app.get(/^\/(?!api\/|api$|images\/|covers\/)/, (req, res, next) =>
  fs.existsSync(FRONTEND_INDEX) ? res.sendFile(FRONTEND_INDEX) : next(),
);

app.use((req, res) => res.status(404).json({ error: "Not found" }));

app.use((err, req, res, next) => {
  // An upload over its limits (multer): the sender's mistake, said plainly.
  if (err.name === "MulterError") return res.status(400).json({ error: err.message });
  console.error(err);
  res
    .status(err.status || 500)
    .json({ error: err.status ? err.message : "Request failed" });
});
