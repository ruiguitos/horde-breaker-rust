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
const CHAT_FILE = path.join(DATA_DIR, "chat.jsonl");
const CHAT_META_FILE = path.join(DATA_DIR, "chat_meta.json");
const UPLOADS_DIR = path.join(DATA_DIR, "uploads");
const VAULT_DIR = path.join(ROOT, "vault");
const JEV_DIR = path.join(VAULT_DIR, "99 Ferramentas", "JEV");
const CONCEPTS_DIR = path.join(ROOT, "docs", "concepts");
const AGY_BIN = path.join(process.env.LOCALAPPDATA || "", "agy", "bin", "agy.exe");

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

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

function readChat(limit = 100) {
  try {
    const raw = fs.readFileSync(CHAT_FILE, "utf-8").trim();
    if (!raw) return [];
    return raw
      .split(/\r?\n/)
      .slice(-limit)
      .map((l) => {
        try {
          return JSON.parse(l);
        } catch {
          return null;
        }
      })
      .filter(Boolean);
  } catch {
    return [];
  }
}

function appendChat(entry) {
  fs.appendFileSync(CHAT_FILE, JSON.stringify(entry) + "\n", "utf-8");
  broadcastSnapshot();
}

function logEventPy(agent, status, task, detail = "") {
  const script = path.join(ROOT, "tools", "team", "log_event.py");
  spawn("python", [script, "--agent", agent, "--status", status, "--task", task, "--detail", detail], {
    cwd: ROOT,
    stdio: "ignore",
  });
}

function extractImagePaths(text) {
  const found = new Set();
  const re = /(?:[A-Za-z]:[\\/][^\s)"'<>]+|[a-zA-Z0-9_.\-/\\]+)\.(?:png|jpg|jpeg|webp|gif)/gi;
  let m;
  while ((m = re.exec(text)) !== null) {
    let raw = m[0].replace(/^file:\/\/\//i, "");
    let abs = path.isAbsolute(raw) ? path.resolve(raw) : path.resolve(ROOT, raw);
    if (abs.startsWith(ROOT) && fs.existsSync(abs)) {
      found.add(path.relative(ROOT, abs).replace(/\\/g, "/"));
    }
  }
  return Array.from(found);
}

let chatBusy = false;

function buildSnapshot() {
  const state = readJsonSafe(STATE_FILE, {
    project: "Horde Breaker (Rust + Bevy)",
    updated_at: new Date().toISOString(),
    agents: {},
    subagents: {},
  });
  const chatMeta = readJsonSafe(CHAT_META_FILE, { conversation_id: null });
  return {
    state,
    events: readEvents(150),
    chat: readChat(100),
    chatBusy,
    chatConversationId: chatMeta.conversation_id || null,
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

  if (pathname === "/api/chat/reset" && req.method === "POST") {
    try { fs.unlinkSync(CHAT_FILE); } catch {}
    try { fs.unlinkSync(CHAT_META_FILE); } catch {}
    broadcastSnapshot();
    res.writeHead(200, { "Content-Type": MIME[".json"] });
    res.end(JSON.stringify({ ok: true }));
    return;
  }

  if (pathname === "/api/chat/send" && req.method === "POST") {
    let body = "";
    req.on("data", (chunk) => (body += chunk));
    req.on("end", () => {
      try {
        if (chatBusy) {
          res.writeHead(409, { "Content-Type": MIME[".json"] });
          res.end(JSON.stringify({ error: "O Orquestrador já está a responder a uma mensagem." }));
          return;
        }
        const { message, imageDataUrl, imageName } = JSON.parse(body || "{}");
        const cleanMsg = String(message || "").trim();
        if (!cleanMsg && !imageDataUrl) {
          res.writeHead(400, { "Content-Type": MIME[".json"] });
          res.end(JSON.stringify({ error: "Mensagem vazia" }));
          return;
        }

        let uploadedRel = null;
        if (imageDataUrl && /^data:image\/(png|jpeg|jpg|webp);base64,/.test(imageDataUrl)) {
          const ext = imageDataUrl.match(/^data:image\/(png|jpeg|jpg|webp);base64,/)[1].replace("jpeg", "jpg");
          const safeName = `${Date.now()}_${path.basename(imageName || "upload").replace(/[^a-zA-Z0-9._-]/g, "_")}`;
          const fname = safeName.endsWith(`.${ext}`) ? safeName : `${safeName}.${ext}`;
          const b64 = imageDataUrl.split(",", 2)[1];
          const dest = path.join(UPLOADS_DIR, fname);
          fs.writeFileSync(dest, Buffer.from(b64, "base64"));
          uploadedRel = path.relative(ROOT, dest).replace(/\\/g, "/");
        }

        appendChat({
          id: `${Date.now()}_u`,
          role: "user",
          text: cleanMsg || "(Imagem enviada)",
          images: uploadedRel ? [uploadedRel] : [],
          timestamp: new Date().toISOString(),
        });

        const meta = readJsonSafe(CHAT_META_FILE, { conversation_id: null });
        const promptParts = [];
        if (!meta.conversation_id) {
          promptParts.push(
            "[Contexto do Orquestrador: Estás no projeto E:\\Code\\horde-breaker-rust. " +
            "És o Orquestrador principal (Antigravity/Gemini Medium). Decide autonomamente quando delegar " +
            "tarefas ao Claude e ao Codex via `python tools/team/orchestrator.py`, exportar modelos via " +
            "`python tools/blender/export_assets.py` e validar evidências via `python tools/team/jev_gate.py`. " +
            "Responde em português europeu e inclui caminhos de imagens quando relevante para aparecerem inline no Dashboard.]"
          );
        }
        if (uploadedRel) {
          promptParts.push(`[Imagem anexada pelo utilizador em: ${path.join(ROOT, uploadedRel)}]`);
        }
        promptParts.push(cleanMsg || "Analisa a imagem anexada.");
        const fullPrompt = promptParts.join("\n");

        const agyCmd = fs.existsSync(AGY_BIN) ? AGY_BIN : "agy";
        const args = ["-p", fullPrompt, "--effort", "medium", "--output-format", "json"];
        if (meta.conversation_id) {
          args.push("--conversation", meta.conversation_id);
        }

        chatBusy = true;
        broadcastSnapshot();
        logEventPy("gemini", "working", `Chat Dashboard: ${cleanMsg.slice(0, 80)}`);

        const child = spawn(agyCmd, args, { cwd: ROOT, windowsHide: true });
        let stdout = "";
        let stderr = "";
        child.stdout.on("data", (d) => (stdout += d.toString("utf-8")));
        child.stderr.on("data", (d) => (stderr += d.toString("utf-8")));
        child.on("close", (code) => {
          chatBusy = false;
          let replyText = "";
          let convId = meta.conversation_id;
          try {
            const parsed = JSON.parse(stdout.trim());
            replyText = parsed.result || parsed.response || parsed.text || parsed.content || stdout.trim();
            convId = parsed.conversation_id || parsed.conversationId || parsed.session_id || convId;
            if (convId) {
              fs.writeFileSync(CHAT_META_FILE, JSON.stringify({ conversation_id: convId }, null, 2), "utf-8");
            }
          } catch {
            replyText = stdout.trim() || stderr.trim() || `Erro ao executar Orquestrador (código ${code}).`;
          }
          const imgs = extractImagePaths(replyText);
          appendChat({
            id: `${Date.now()}_a`,
            role: "assistant",
            text: replyText,
            images: imgs,
            timestamp: new Date().toISOString(),
          });
          logEventPy("gemini", code === 0 ? "done" : "error", `Chat Dashboard respondido`, replyText.slice(0, 400));
          broadcastSnapshot();
        });

        res.writeHead(202, { "Content-Type": MIME[".json"] });
        res.end(JSON.stringify({ ok: true }));
      } catch (err) {
        chatBusy = false;
        res.writeHead(500, { "Content-Type": MIME[".json"] });
        res.end(JSON.stringify({ error: String(err) }));
      }
    });
    return;
  }

  if (pathname === "/project-image" && req.method === "GET") {
    const rel = url.searchParams.get("path") || "";
    const full = path.resolve(ROOT, rel);
    if (full.startsWith(ROOT) && fs.existsSync(full) && /\.(png|jpg|jpeg|webp|gif)$/i.test(full)) {
      const ext = path.extname(full).toLowerCase();
      res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
      fs.createReadStream(full).pipe(res);
      return;
    }
    res.writeHead(404);
    res.end("Imagem não encontrada");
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
