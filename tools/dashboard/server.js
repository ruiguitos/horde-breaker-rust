const http = require("http");
const fs = require("fs");
const path = require("path");
const { spawn, execFileSync } = require("child_process");

const PORT = Number(process.env.PORT || 4310);
const ROOT = path.resolve(__dirname, "..", "..");
const PUBLIC_DIR = path.join(__dirname, "public");
const DATA_DIR = path.join(__dirname, "data");
const STATE_FILE = path.join(DATA_DIR, "state.json");
const EVENTS_FILE = path.join(DATA_DIR, "events.jsonl");
const CHAT_FILE = path.join(DATA_DIR, "chat.jsonl");
const CHAT_META_FILE = path.join(DATA_DIR, "chat_meta.json");
const KANBAN_FILE = path.join(DATA_DIR, "kanban.json");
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
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
};

function readJsonSafe(filePath, fallback) {
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf-8"));
  } catch {
    return fallback;
  }
}

function writeJsonAtomic(filePath, data) {
  const tmp = `${filePath}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), "utf-8");
  fs.renameSync(tmp, filePath);
}

function loadKanban() {
  if (fs.existsSync(KANBAN_FILE)) {
    return readJsonSafe(KANBAN_FILE, { updated_at: new Date().toISOString(), tasks: [] });
  }
  const now = new Date().toISOString();
  const initial = {
    updated_at: now,
    tasks: [
      { id: "k01", title: "Obsidian Brain + JEV Typesafe", owner: "gemini", column: "done", tag: "Infra", updated_at: now },
      { id: "k02", title: "Pipeline Blender 5.2 -> GLB (Veterano, MG, Zombie)", owner: "codex", column: "done", tag: "Arte", updated_at: now },
      { id: "k03", title: "Simulação hb_sim (Flow Field + Spatial Hash + 2000 inimigos)", owner: "gemini", column: "done", tag: "Slice 0", updated_at: now },
      { id: "k04", title: "Ilha Isométrica Bevy 3D + Bloom + AgX + Câmara Look-Ahead", owner: "gemini", column: "review", tag: "Slice 0", updated_at: now },
      { id: "k05", title: "Instalar VCTools (link.exe) e correr 1.º build jogável", owner: "gemini", column: "in_progress", tag: "Slice 0", updated_at: now },
      { id: "k06", title: "Sistema de Cartas/Upgrades e Objetivos da Ilha", owner: "claude", column: "todo", tag: "Slice 1", updated_at: now },
      { id: "k07", title: "Shader WGSL de Mar (Gerstner + Espuma) e Vento nas Palmeiras", owner: "codex", column: "todo", tag: "Slice 1", updated_at: now },
      { id: "k08", title: "Boss Colossal + Extração de Barco + Horda Final", owner: "claude", column: "todo", tag: "Slice 1", updated_at: now },
    ],
  };
  writeJsonAtomic(KANBAN_FILE, initial);
  return initial;
}

function readEvents(limit = 200) {
  try {
    const raw = fs.readFileSync(EVENTS_FILE, "utf-8").trim();
    if (!raw) return [];
    return raw
      .split(/\r?\n/)
      .slice(-limit)
      .map((l) => {
        try { return JSON.parse(l); } catch { return null; }
      })
      .filter(Boolean)
      .reverse();
  } catch {
    return [];
  }
}

function readChat(limit = 120) {
  try {
    const raw = fs.readFileSync(CHAT_FILE, "utf-8").trim();
    if (!raw) return [];
    return raw
      .split(/\r?\n/)
      .slice(-limit)
      .map((l) => {
        try { return JSON.parse(l); } catch { return null; }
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

function logEventPy(agent, status, task, detail = "", subagent = "", role = "") {
  const script = path.join(ROOT, "tools", "team", "log_event.py");
  const args = [script, "--agent", agent, "--status", status, "--task", task, "--detail", detail];
  if (subagent) args.push("--subagent", subagent);
  if (role) args.push("--role", role);
  spawn("python", args, { cwd: ROOT, stdio: "ignore", windowsHide: true });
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
      out.push({ path: rel, name: entry.name.replace(/\.md$/, ""), mtime: stat.mtime.toISOString(), size: stat.size });
    }
  }
  return out;
}

function resolveVaultNote(query) {
  const clean = String(query || "").replace(/\\/g, "/").replace(/\.md$/i, "").trim();
  if (!clean) return null;
  const direct = path.resolve(VAULT_DIR, `${clean}.md`);
  if (direct.startsWith(VAULT_DIR) && fs.existsSync(direct)) return direct;
  const all = listVaultNotes(VAULT_DIR);
  const low = clean.toLowerCase();
  const match = all.find(
    (n) => n.path.replace(/\.md$/i, "").toLowerCase() === low || n.name.toLowerCase() === low
  );
  return match ? path.resolve(VAULT_DIR, match.path) : null;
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
        claims: data.request && data.request.claims ? data.request.claims.length : 0,
        has_result: Boolean(data.result),
      };
    });
}

function listConcepts() {
  if (!fs.existsSync(CONCEPTS_DIR)) return [];
  return fs
    .readdirSync(CONCEPTS_DIR)
    .filter((f) => /\.(jpg|jpeg|png|webp)$/i.test(f))
    .sort()
    .map((f) => ({ file: f, url: `/concepts/${encodeURIComponent(f)}`, approved: f.startsWith("01_") }));
}

let cachedGit = { status: [], commits: [], branch: "main", checked_at: 0 };
function getGitLive() {
  const now = Date.now();
  if (now - cachedGit.checked_at < 2500) return cachedGit;
  try {
    const branch = execFileSync("git", ["-C", ROOT, "rev-parse", "--abbrev-ref", "HEAD"], {
      encoding: "utf-8",
      windowsHide: true,
    }).trim();
    const rawStatus = execFileSync("git", ["-C", ROOT, "status", "--porcelain"], {
      encoding: "utf-8",
      windowsHide: true,
    }).trim();
    const status = rawStatus
      ? rawStatus.split(/\r?\n/).map((line) => ({
          code: line.slice(0, 2).trim() || "M",
          file: line.slice(3).trim().replace(/^"|"$/g, ""),
        }))
      : [];
    const rawLog = execFileSync("git", ["-C", ROOT, "log", "-n", "8", "--pretty=format:%h|%s|%cr"], {
      encoding: "utf-8",
      windowsHide: true,
    }).trim();
    const commits = rawLog
      ? rawLog.split(/\r?\n/).map((l) => {
          const [hash, msg, rel] = l.split("|");
          return { hash, msg, rel };
        })
      : [];
    cachedGit = { branch, status, commits, checked_at: now };
  } catch {
    cachedGit.checked_at = now;
  }
  return cachedGit;
}

function extractImagePaths(text) {
  const found = new Set();
  const re = /(?:[A-Za-z]:[\\/][^\s)"'<>]+|[a-zA-Z0-9_.\-/\\]+)\.(?:png|jpg|jpeg|webp|gif)/gi;
  let m;
  while ((m = re.exec(text)) !== null) {
    const raw = m[0].replace(/^file:\/\/\//i, "");
    const abs = path.isAbsolute(raw) ? path.resolve(raw) : path.resolve(ROOT, raw);
    if (abs.startsWith(ROOT) && fs.existsSync(abs)) {
      found.add(path.relative(ROOT, abs).replace(/\\/g, "/"));
    }
  }
  return Array.from(found);
}

let chatBusy = false;
let chatStartedAt = null;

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
    chat: readChat(120),
    chatBusy,
    chatStartedAt,
    chatConversationId: chatMeta.conversation_id || null,
    kanban: loadKanban(),
    git: getGitLive(),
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
    try { res.write(msg); } catch { clients.delete(res); }
  }
}

setInterval(broadcastSnapshot, 750);

function cargoEnv() {
  const env = Object.assign({}, process.env);
  const extra = [
    path.join(process.env.USERPROFILE || "", ".cargo", "bin"),
    "E:\\Tools\\rust\\cargo\\bin",
  ].filter((p) => fs.existsSync(p));
  env.PATH = `${extra.join(";")};${env.PATH || ""}`;
  return env;
}

function runQuickAction(action) {
  if (action === "play") {
    logEventPy("gemini", "working", "A lançar Horde Breaker Slice 0 (Bevy)", "", "Runner Bevy", "Ação Rápida");
    const child = spawn("cargo", ["run", "--offline", "-p", "hb_game"], {
      cwd: ROOT,
      env: cargoEnv(),
      detached: true,
      stdio: "ignore",
    });
    child.unref();
    return "A compilar/abrir Slice 0 (Bevy)...";
  }
  if (action === "test") {
    logEventPy("claude", "working", "A correr testes unitários hb_sim", "", "Cargo Test", "Ação Rápida");
    const child = spawn("cargo", ["test", "--offline", "-p", "hb_sim"], {
      cwd: ROOT,
      env: cargoEnv(),
      windowsHide: true,
    });
    let out = "";
    child.stdout.on("data", (d) => (out += d.toString("utf-8")));
    child.stderr.on("data", (d) => (out += d.toString("utf-8")));
    child.on("close", (code) => {
      logEventPy(
        "claude",
        code === 0 ? "done" : "error",
        code === 0 ? "Testes hb_sim PASS" : "Testes hb_sim falharam",
        out.slice(-500),
        "Cargo Test",
        "Ação Rápida"
      );
    });
    return "Testes hb_sim iniciados!";
  }
  if (action === "blender") {
    const child = spawn("python", [path.join(ROOT, "tools", "blender", "export_assets.py")], {
      cwd: ROOT,
      detached: true,
      stdio: "ignore",
      windowsHide: true,
    });
    child.unref();
    return "Exportação Blender 5.2 -> GLB iniciada!";
  }
  if (action === "jev") {
    const child = spawn(
      "python",
      [path.join(ROOT, "tools", "team", "jev_gate.py"), "--slug", "dashboard_gate", "--run-mcp"],
      { cwd: ROOT, detached: true, stdio: "ignore", windowsHide: true }
    );
    child.unref();
    return "Gate JEV Typesafe iniciado!";
  }
  return null;
}

function readBody(req, cb) {
  let body = "";
  req.on("data", (chunk) => (body += chunk));
  req.on("end", () => {
    try { cb(null, JSON.parse(body || "{}")); } catch (e) { cb(e); }
  });
}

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
    const target = resolveVaultNote(url.searchParams.get("note") || "");
    if (!target) {
      res.writeHead(404);
      res.end("Nota não encontrada");
      return;
    }
    res.writeHead(200, { "Content-Type": MIME[".json"] });
    res.end(
      JSON.stringify({
        path: path.relative(VAULT_DIR, target).replace(/\\/g, "/"),
        content: fs.readFileSync(target, "utf-8"),
      })
    );
    return;
  }

  if (pathname === "/api/git/diff" && req.method === "GET") {
    const rel = url.searchParams.get("file") || "";
    const abs = path.resolve(ROOT, rel);
    if (!abs.startsWith(ROOT)) {
      res.writeHead(403);
      res.end("Forbidden");
      return;
    }
    try {
      let diff = execFileSync("git", ["-C", ROOT, "diff", "--", rel], { encoding: "utf-8", windowsHide: true });
      if (!diff.trim() && fs.existsSync(abs) && fs.statSync(abs).isFile()) {
        diff = fs.readFileSync(abs, "utf-8").slice(0, 6000);
      }
      res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
      res.end(diff || "(Sem alterações de texto)");
    } catch (e) {
      res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
      res.end(String(e));
    }
    return;
  }

  if (pathname === "/api/kanban/move" && req.method === "POST") {
    readBody(req, (err, data) => {
      if (err || !data.id || !["todo", "in_progress", "review", "done"].includes(data.column)) {
        res.writeHead(400);
        res.end("Invalid");
        return;
      }
      const kb = loadKanban();
      const item = kb.tasks.find((t) => t.id === data.id);
      if (item) {
        item.column = data.column;
        item.updated_at = new Date().toISOString();
        kb.updated_at = item.updated_at;
        writeJsonAtomic(KANBAN_FILE, kb);
        broadcastSnapshot();
      }
      res.writeHead(200, { "Content-Type": MIME[".json"] });
      res.end(JSON.stringify({ ok: true }));
    });
    return;
  }

  if (pathname === "/api/kanban/add" && req.method === "POST") {
    readBody(req, (err, data) => {
      if (err || !data.title || !data.title.trim()) {
        res.writeHead(400);
        res.end("Invalid");
        return;
      }
      const kb = loadKanban();
      const now = new Date().toISOString();
      kb.tasks.push({
        id: `k${Date.now().toString(36).slice(-4)}`,
        title: data.title.trim(),
        owner: ["gemini", "claude", "codex"].includes(data.owner) ? data.owner : "gemini",
        column: "todo",
        tag: (data.tag || "Geral").trim(),
        updated_at: now,
      });
      kb.updated_at = now;
      writeJsonAtomic(KANBAN_FILE, kb);
      broadcastSnapshot();
      res.writeHead(201, { "Content-Type": MIME[".json"] });
      res.end(JSON.stringify({ ok: true }));
    });
    return;
  }

  if (pathname === "/api/action" && req.method === "POST") {
    readBody(req, (err, data) => {
      const msg = !err && runQuickAction(data.action);
      if (!msg) {
        res.writeHead(400, { "Content-Type": MIME[".json"] });
        res.end(JSON.stringify({ error: "Ação desconhecida" }));
        return;
      }
      res.writeHead(202, { "Content-Type": MIME[".json"] });
      res.end(JSON.stringify({ ok: true, message: msg }));
    });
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
    readBody(req, (err, data) => {
      if (err) {
        res.writeHead(400, { "Content-Type": MIME[".json"] });
        res.end(JSON.stringify({ error: "JSON inválido" }));
        return;
      }
      if (chatBusy) {
        res.writeHead(409, { "Content-Type": MIME[".json"] });
        res.end(JSON.stringify({ error: "O Orquestrador já está a responder." }));
        return;
      }
      const cleanMsg = String(data.message || "").trim();
      const imageDataUrl = data.imageDataUrl;
      const imageName = data.imageName;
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
            "tarefas ao Claude e ao Codex via `python tools/team/orchestrator.py`, atualizar o Kanban via " +
            "`python tools/team/kanban.py`, exportar modelos via `python tools/blender/export_assets.py` e " +
            "validar evidências via `python tools/team/jev_gate.py`. Responde em português europeu e inclui " +
            "caminhos de imagens quando relevante para aparecerem inline no Dashboard.]"
        );
      }
      if (uploadedRel) {
        promptParts.push(`[Imagem anexada pelo utilizador em: ${path.join(ROOT, uploadedRel)}]`);
      }
      promptParts.push(cleanMsg || "Analisa a imagem anexada.");

      const agyCmd = fs.existsSync(AGY_BIN) ? AGY_BIN : "agy";
      const args = ["-p", promptParts.join("\n"), "--effort", "medium", "--output-format", "json"];
      if (meta.conversation_id) args.push("--conversation", meta.conversation_id);

      chatBusy = true;
      chatStartedAt = new Date().toISOString();
      broadcastSnapshot();
      logEventPy("gemini", "working", `Chat Dashboard: ${cleanMsg.slice(0, 80)}`);

      const child = spawn(agyCmd, args, { cwd: ROOT, windowsHide: true });
      let stdout = "";
      let stderr = "";
      child.stdout.on("data", (d) => (stdout += d.toString("utf-8")));
      child.stderr.on("data", (d) => (stderr += d.toString("utf-8")));
      child.on("close", (code) => {
        chatBusy = false;
        chatStartedAt = null;
        let replyText = "";
        let convId = meta.conversation_id;
        try {
          const parsed = JSON.parse(stdout.trim());
          replyText = parsed.result || parsed.response || parsed.text || parsed.content || stdout.trim();
          convId = parsed.conversation_id || parsed.conversationId || parsed.session_id || convId;
          if (convId) writeJsonAtomic(CHAT_META_FILE, { conversation_id: convId });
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
        logEventPy("gemini", code === 0 ? "done" : "error", "Chat Dashboard respondido", replyText.slice(0, 400));
        broadcastSnapshot();
      });

      res.writeHead(202, { "Content-Type": MIME[".json"] });
      res.end(JSON.stringify({ ok: true }));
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
  console.log(`Horde Breaker Mission Control -> http://127.0.0.1:${PORT}`);
});
