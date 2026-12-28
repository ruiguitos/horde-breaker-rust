const http = require("http");
const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");

const PORT = Number(process.env.PORT || 4310);
const ROOT = path.resolve(__dirname, "..", "..");
const PUBLIC_DIR = path.join(__dirname, "public");
const DATA_DIR = path.join(__dirname, "data");
const STATE_FILE = path.join(DATA_DIR, "state.json");
const EVENTS_FILE = path.join(DATA_DIR, "events.jsonl");
const VAULT_DIR = path.join(ROOT, "vault");
const JEV_DIR = path.join(VAULT_DIR, "99 Ferramentas", "JEV");
const CONCEPTS_DIR = path.join(ROOT, "docs", "concepts");

fs.mkdirSync(DATA_DIR, { recursive: true });

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".svg": "image/svg+xml",
};

function readJsonSafe(filePath, fallback) {
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf-8"));
  } catch {
    return fallback;
  }
}

function readEvents(limit = 200) {
  try {
    const raw = fs.readFileSync(EVENTS_FILE, "utf-8").trim();
    if (!raw) return [];
    const lines = raw.split(/\r?\n/);
    return lines
      .slice(-limit)
      .map((l) => {
        try {
          return JSON.parse(l);
        } catch {
          return null;
        }
      })
      .filter(Boolean)
      .reverse();
  } catch {
    return [];
  }
}

function listVaultNotes(dir, base = "") {
  let out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith(".")) continue;
    const full = path.join(dir, entry.name);
    const rel = base ? `${base}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      out = out.concat(listVaultNotes(full, rel));
    } else if (entry.name.endsWith(".md")) {
      const stat = fs.statSync(full);
      out.push({ path: rel, mtime: stat.mtime.toISOString(), size: stat.size });
    }
  }
  return out;
}

function listConcepts() {
  if (!fs.existsSync(CONCEPTS_DIR)) return [];
  return fs
    .readdirSync(CONCEPTS_DIR)
    .filter((f) => /\.(jpg|jpeg|png|webp)$/i.test(f))
    .sort();
}

function listJevReports() {
  if (!fs.existsSync(JEV_DIR)) return [];
  return fs
    .readdirSync(JEV_DIR)
    .filter((f) => f.endsWith(".json"))
    .sort()
    .reverse()
    .map((file) => {
      const data = readJsonSafe(path.join(JEV_DIR, file), {});
      return {
        file,
        date: data.date || "",
        scope: data.scope || "",
        claims: (data.request && data.request.claims ? data.request.claims.length : 0),
        has_result: Boolean(data.result),
      };
    });
}

function buildSnapshot() {
  const state = readJsonSafe(STATE_FILE, {
    project: "Horde Breaker (Rust + Bevy)",
    updated_at: new Date().toISOString(),
    agents: {},
    subagents: {},
  });
  return {
    state,
    events: readEvents(150),
    vault: listVaultNotes(VAULT_DIR),
    jev: listJevReports(),
    concepts: listConcepts(),
  };
}

const clients = new Set();
let lastHash = "";

function broadcastSnapshot() {
  const snap = buildSnapshot();
  const payload = JSON.stringify(snap);
  if (payload === lastHash) return;
  lastHash = payload;
  const msg = `data: ${payload}\n\n`;
  for (const res of clients) {
    try {
      res.write(msg);
    } catch {
      clients.delete(res);
    }
  }
}

setInterval(broadcastSnapshot, 750);

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const pathname = decodeURIComponent(url.pathname);

  if (pathname === "/events") {
    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    });
    res.write(`data: ${JSON.stringify(buildSnapshot())}\n\n`);
    clients.add(res);
    req.on("close", () => clients.delete(res));
    return;
  }

  if (pathname === "/api/state" && req.method === "GET") {
    res.writeHead(200, { "Content-Type": MIME[".json"] });
    res.end(JSON.stringify(buildSnapshot()));
    return;
  }

  if (pathname === "/api/vault" && req.method === "GET") {
    const note = url.searchParams.get("note") || "";
    const target = path.resolve(VAULT_DIR, note);
    if (!target.startsWith(VAULT_DIR) || !fs.existsSync(target)) {
      res.writeHead(404);
      res.end("Nota não encontrada");
      return;
    }
    res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
    res.end(fs.readFileSync(target, "utf-8"));
    return;
  }

  if (pathname === "/api/jev/run" && req.method === "POST") {
    const script = path.join(ROOT, "tools", "team", "jev_gate.py");
    const child = spawn("python", [script, "--slug", "dashboard_gate", "--run-mcp"], {
      cwd: ROOT,
      detached: true,
      stdio: "ignore",
    });
    child.unref();
    res.writeHead(202, { "Content-Type": MIME[".json"] });
    res.end(JSON.stringify({ ok: true }));
    return;
  }

  if (pathname === "/api/dispatch" && req.method === "POST") {
    let body = "";
    req.on("data", (chunk) => (body += chunk));
    req.on("end", () => {
      try {
        const { target, task, mode } = JSON.parse(body || "{}");
        if (!["claude", "codex", "ambos"].includes(target) || !task || !task.trim()) {
          res.writeHead(400, { "Content-Type": MIME[".json"] });
          res.end(JSON.stringify({ error: "Parâmetros inválidos" }));
          return;
        }
        const script = path.join(ROOT, "tools", "team", "orchestrator.py");
        const child = spawn("python", [script, target, task.trim(), "--mode", mode === "dev" ? "dev" : "consult"], {
          cwd: ROOT,
          detached: true,
          stdio: "ignore",
        });
        child.unref();
        res.writeHead(202, { "Content-Type": MIME[".json"] });
        res.end(JSON.stringify({ ok: true, target, task: task.trim() }));
      } catch (err) {
        res.writeHead(500, { "Content-Type": MIME[".json"] });
        res.end(JSON.stringify({ error: String(err) }));
      }
    });
    return;
  }

  if (pathname.startsWith("/concepts/")) {
    const file = path.basename(pathname);
    const full = path.join(CONCEPTS_DIR, file);
    if (fs.existsSync(full)) {
      const ext = path.extname(full).toLowerCase();
      res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
      fs.createReadStream(full).pipe(res);
      return;
    }
  }

  const relPath = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
  const fullPath = path.resolve(PUBLIC_DIR, relPath);
  if (!fullPath.startsWith(PUBLIC_DIR) || !fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
    res.writeHead(404);
    res.end("Not Found");
    return;
  }
  const ext = path.extname(fullPath).toLowerCase();
  res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
  fs.createReadStream(fullPath).pipe(res);
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`Horde Breaker Live Dashboard -> http://127.0.0.1:${PORT}`);
});
