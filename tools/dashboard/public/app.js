let currentFilter = "all";
let lastData = null;
let pendingImageDataUrl = null;
let pendingImageName = null;
let lastChatCount = -1;
let lastEventId = null;
let soundEnabled = true;
let vaultSearchTerm = "";
let activeVaultPath = "";

function fmtTime(iso) {
  if (!iso) return "—";
  try { return new Date(iso).toLocaleTimeString("pt-PT"); } catch { return iso; }
}

function fmtElapsed(iso) {
  if (!iso) return "00:00";
  const sec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  const m = String(Math.floor(sec / 60)).padStart(2, "0");
  const s = String(sec % 60).padStart(2, "0");
  return `${m}:${s}`;
}

function escapeHtml(str) {
  return String(str || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function playChime(isError = false) {
  if (!soundEnabled) return;
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = isError ? 240 : 660;
    gain.gain.value = 0.06;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.14);
  } catch {}
}

function showToast(msg, isError = false) {
  const box = document.getElementById("toast-container");
  const el = document.createElement("div");
  el.className = `toast ${isError ? "error" : ""}`;
  el.textContent = msg;
  box.appendChild(el);
  playChime(isError);
  setTimeout(() => el.remove(), 4500);
}

function openLightbox(src, caption = "") {
  document.getElementById("lightbox-img").src = src;
  document.getElementById("lightbox-cap").textContent = caption;
  document.getElementById("lightbox").classList.remove("hidden");
}

document.getElementById("lightbox").addEventListener("click", () => {
  document.getElementById("lightbox").classList.add("hidden");
});

// TABS
document.getElementById("main-tabs").addEventListener("click", (ev) => {
  const btn = ev.target.closest(".tab");
  if (!btn) return;
  document.querySelectorAll(".tab").forEach((t) => t.classList.remove("active"));
  document.querySelectorAll(".tab-view").forEach((v) => v.classList.remove("active"));
  btn.classList.add("active");
  document.getElementById(`view-${btn.dataset.tab}`).classList.add("active");
});

// QUICK ACTIONS
document.querySelectorAll("[data-action]").forEach((btn) => {
  btn.addEventListener("click", async () => {
    const action = btn.dataset.action;
    const res = await fetch("/api/action", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    const out = await res.json().catch(() => ({}));
    showToast(out.message || out.error || "Ação enviada", !res.ok);
  });
});

document.getElementById("sound-toggle").addEventListener("click", (ev) => {
  soundEnabled = !soundEnabled;
  ev.currentTarget.classList.toggle("muted-btn", !soundEnabled);
  ev.currentTarget.textContent = soundEnabled ? "🔔" : "🔕";
});

// VAULT NOTE RENDERER WITH CLICKABLE [[WIKILINKS]]
async function openVaultNote(notePath) {
  const res = await fetch(`/api/vault?note=${encodeURIComponent(notePath)}`);
  if (!res.ok) {
    showToast(`Nota não encontrada: ${notePath}`, true);
    return;
  }
  const data = await res.json();
  activeVaultPath = data.path;
  document.getElementById("vault-current-title").textContent = data.path;
  const escaped = escapeHtml(data.content);
  const withLinks = escaped.replace(/\[\[([^\]\n]+)\]\]/g, (_, inner) => {
    const [target, alias] = inner.split("|");
    return `<span class="wikilink" data-wiki="${escapeHtml(target.trim())}">${escapeHtml((alias || target).trim())}</span>`;
  });
  const preview = document.getElementById("vault-preview");
  preview.innerHTML = withLinks;
  preview.querySelectorAll(".wikilink").forEach((el) => {
    el.addEventListener("click", () => openVaultNote(el.dataset.wiki));
  });
  if (lastData) renderVaultList(lastData.vault || []);
}

function renderVaultList(notes) {
  const q = vaultSearchTerm.trim().toLowerCase();
  const filtered = notes.filter((n) => !q || n.path.toLowerCase().includes(q));
  document.getElementById("vault-count").textContent = `${filtered.length}/${notes.length} notas`;
  const list = document.getElementById("vault-list");
  list.innerHTML = filtered
    .map(
      (n) =>
        `<button class="vault-btn ${n.path === activeVaultPath ? "active" : ""}" data-note="${escapeHtml(n.path)}">${escapeHtml(n.path.replace(/\.md$/, ""))}</button>`
    )
    .join("");
  list.querySelectorAll(".vault-btn").forEach((btn) => {
    btn.addEventListener("click", () => openVaultNote(btn.dataset.note));
  });
}

document.getElementById("vault-search").addEventListener("input", (ev) => {
  vaultSearchTerm = ev.target.value;
  if (lastData) renderVaultList(lastData.vault || []);
});

// KANBAN
const KB_COLS = [
  { id: "todo", label: "Por Fazer" },
  { id: "in_progress", label: "Em Curso" },
  { id: "review", label: "Validação JEV" },
  { id: "done", label: "Concluído" },
];

async function moveKanban(id, column) {
  await fetch("/api/kanban/move", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id, column }),
  });
}

document.getElementById("kanban-add-form").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const title = document.getElementById("kb-title").value.trim();
  const owner = document.getElementById("kb-owner").value;
  const tag = document.getElementById("kb-tag").value.trim();
  if (!title) return;
  await fetch("/api/kanban/add", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title, owner, tag }),
  });
  document.getElementById("kb-title").value = "";
});

function renderKanban(kanban) {
  const tasks = (kanban && kanban.tasks) || [];
  document.getElementById("tab-kanban-count").textContent = tasks.filter((t) => t.column !== "done").length;
  const board = document.getElementById("kanban-board");
  board.innerHTML = KB_COLS.map((col, idx) => {
    const items = tasks.filter((t) => t.column === col.id);
    const prevCol = idx > 0 ? KB_COLS[idx - 1].id : null;
    const nextCol = idx < KB_COLS.length - 1 ? KB_COLS[idx + 1].id : null;
    return `
      <div class="kb-col">
        <div class="kb-col-head"><span>${col.label}</span><span>${items.length}</span></div>
        ${items
          .map(
            (t) => `
          <div class="kb-card">
            <div class="kb-meta">
              <span class="parent-tag">${escapeHtml(t.owner)}</span>
              <span>${escapeHtml(t.tag)}</span>
            </div>
            <div>${escapeHtml(t.title)}</div>
            <div class="kb-moves">
              ${prevCol ? `<button data-kmove="${escapeHtml(t.id)}" data-col="${prevCol}">←</button>` : ""}
              ${nextCol ? `<button data-kmove="${escapeHtml(t.id)}" data-col="${nextCol}">→</button>` : ""}
            </div>
          </div>
        `
          )
          .join("")}
      </div>
    `;
  }).join("");
  board.querySelectorAll("[data-kmove]").forEach((btn) => {
    btn.addEventListener("click", () => moveKanban(btn.dataset.kmove, btn.dataset.col));
  });
}

// MAIN RENDER
function render(data) {
  const prevEvents = lastData ? lastData.events : [];
  lastData = data;
  const { state, events, vault, concepts, jev, kanban, git } = data;

  // Toast em novos eventos done/error
  if (events && events.length) {
    const newest = events[0];
    if (lastEventId && newest.id !== lastEventId && (newest.status === "done" || newest.status === "error")) {
      showToast(`${newest.agent.toUpperCase()}${newest.subagent ? ` (${newest.subagent})` : ""}: ${newest.task}`, newest.status === "error");
    }
    lastEventId = newest.id;
  }

  document.getElementById("last-updated").textContent = `Atualizado: ${fmtTime(state.updated_at)}`;

  // 1. Chat Sidebar
  const chatEl = document.getElementById("chat-messages");
  const chatBtn = document.getElementById("chat-send-btn");
  const chatMeta = document.getElementById("chat-meta");
  const chatMsgs = data.chat || [];
  chatBtn.disabled = Boolean(data.chatBusy);
  chatBtn.textContent = data.chatBusy ? `⏳ ${fmtElapsed(data.chatStartedAt)}` : "Enviar";
  if (data.chatConversationId) {
    chatMeta.textContent = `Sessão ${data.chatConversationId.slice(0, 8)} · Imagens inline`;
  }
  if (chatMsgs.length !== lastChatCount) {
    lastChatCount = chatMsgs.length;
    if (!chatMsgs.length) {
      chatEl.innerHTML = `<div class="empty-state">Fala aqui diretamente com o Orquestrador. Podes anexar (📷) ou colar (Ctrl+V) imagens.</div>`;
    } else {
      chatEl.innerHTML = chatMsgs
        .map((m) => {
          const imgs = (m.images || [])
            .map((p) => `<img class="zoomable" src="/project-image?path=${encodeURIComponent(p)}" data-cap="${escapeHtml(p)}" alt="${escapeHtml(p)}" />`)
            .join("");
          return `
            <div class="chat-bubble ${escapeHtml(m.role)}">
              <div class="chat-bubble-head">
                <strong>${m.role === "user" ? "Tu (Rui)" : "Orquestrador"}</strong>
                <span>${fmtTime(m.timestamp)}</span>
              </div>
              <div>${escapeHtml(m.text)}</div>
              ${imgs ? `<div class="chat-images">${imgs}</div>` : ""}
            </div>
          `;
        })
        .join("");
      chatEl.querySelectorAll(".zoomable").forEach((img) => {
        img.addEventListener("click", () => openLightbox(img.src, img.dataset.cap));
      });
      chatEl.scrollTop = chatEl.scrollHeight;
    }
  }

  // 2. Orquestrador -> Orquestrados
  const agents = state.agents || {};
  const renderCard = (a, isOrchestrator) => `
    <article class="agent-card ${escapeHtml(a.status)} ${isOrchestrator ? "orchestrator" : ""}">
      <div class="agent-top">
        <div>
          <div class="agent-name">
            <span class="role-pill ${isOrchestrator ? "lead" : "worker"}">${isOrchestrator ? "Orquestrador" : "Orquestrado"}</span>
            ${escapeHtml(a.name)}
          </div>
          <div class="agent-model">${escapeHtml(a.model)}</div>
        </div>
        <span class="badge ${escapeHtml(a.status)}">${a.status === "working" ? `working · <span class="live-timer" data-since="${escapeHtml(a.updated_at)}">${fmtElapsed(a.updated_at)}</span>` : escapeHtml(a.status)}</span>
      </div>
      <div class="agent-role">${escapeHtml(a.role)}</div>
      <div class="agent-task">${escapeHtml(a.current_task || "A aguardar tarefa")}</div>
      ${a.last_output ? `<div class="agent-output">${escapeHtml(a.last_output)}</div>` : ""}
      <div class="agent-footer">
        <span>Concluídas: ${a.tasks_completed || 0}</span>
        <span>${fmtTime(a.updated_at)}</span>
      </div>
    </article>
  `;
  document.getElementById("orchestrator-slot").innerHTML = agents.gemini ? renderCard(agents.gemini, true) : "";
  document.getElementById("agents-grid").innerHTML = ["claude", "codex"].filter((k) => agents[k]).map((k) => renderCard(agents[k], false)).join("");

  // 3. Subagentes
  const subs = Object.values(state.subagents || {}).sort((a, b) => (b.updated_at || "").localeCompare(a.updated_at || ""));
  const activeCount = subs.filter((s) => s.status === "working").length;
  document.getElementById("subagents-count").textContent = `${activeCount} ativos / ${subs.length} total`;
  document.getElementById("subagents-grid").innerHTML = subs.length
    ? subs
        .map(
          (s) => `
      <article class="sub-card">
        <div class="sub-top">
          <span class="parent-tag">${escapeHtml(s.parent)}</span>
          <span class="badge ${escapeHtml(s.status)}">${s.status === "working" ? `<span class="live-timer" data-since="${escapeHtml(s.started_at || s.updated_at)}">${fmtElapsed(s.started_at || s.updated_at)}</span>` : escapeHtml(s.status)}</span>
        </div>
        <div style="font-weight:600;font-size:0.86rem;">${escapeHtml(s.name)}</div>
        <div class="meta">${escapeHtml(s.role)}</div>
        <div style="font-size:0.8rem;color:#cfe0f5;">${escapeHtml(s.task)}</div>
      </article>
    `
        )
        .join("")
    : `<div class="empty-state">Nenhum subagente registado ainda.</div>`;

  // 4. Kanban
  renderKanban(kanban);

  // 5. Feed + Git Live
  const filteredEv = (events || []).filter((e) => {
    if (currentFilter === "all") return true;
    if (currentFilter === "subagent") return Boolean(e.subagent);
    return e.agent === currentFilter;
  });
  document.getElementById("events-feed").innerHTML = filteredEv.length
    ? filteredEv
        .map(
          (e) => `
      <div class="ev-row ${escapeHtml(e.agent)}">
        <div class="ev-head">
          <span class="ev-actor">${escapeHtml(e.agent.toUpperCase())}${e.subagent ? ` → ${escapeHtml(e.subagent)}` : ""}</span>
          <span>${escapeHtml(e.status)} · ${fmtTime(e.timestamp)}</span>
        </div>
        <div>${escapeHtml(e.task)}</div>
        ${e.detail ? `<div class="ev-detail">${escapeHtml(e.detail.slice(0, 240))}</div>` : ""}
      </div>
    `
        )
        .join("")
    : `<div class="empty-state">Sem eventos para este filtro.</div>`;

  if (git) {
    document.getElementById("git-branch").textContent = git.branch || "main";
    const files = git.status || [];
    document.getElementById("tab-git-count").textContent = files.length;
    document.getElementById("git-summary").textContent = `${files.length} alterações locais`;
    const filesEl = document.getElementById("git-files");
    filesEl.innerHTML = files.length
      ? files.map((f) => `<button class="git-file-btn" data-file="${escapeHtml(f.file)}"><span>${escapeHtml(f.file)}</span><span style="color:var(--accent);">${escapeHtml(f.code)}</span></button>`).join("")
      : `<div class="empty-state">Working tree limpa (tudo sincronizado com Git).</div>`;
    filesEl.querySelectorAll(".git-file-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const r = await fetch(`/api/git/diff?file=${encodeURIComponent(btn.dataset.file)}`);
        document.getElementById("diff-viewer").textContent = await r.text();
      });
    });
    document.getElementById("git-commits").innerHTML = (git.commits || [])
      .map((c) => `<div class="commit-row"><span class="commit-hash">${escapeHtml(c.hash)}</span><span>${escapeHtml(c.msg)}</span></div>`)
      .join("");
  }

  // 6. Brain
  renderVaultList(vault || []);

  // 7. Galeria & JEV
  const cg = document.getElementById("concepts-grid");
  if (!cg.dataset.loaded && (concepts || []).length) {
    cg.dataset.loaded = "1";
    cg.innerHTML = concepts
      .map(
        (c) => `
      <div class="concept-card ${c.approved ? "approved" : ""}" data-src="${escapeHtml(c.url)}" data-cap="${escapeHtml(c.file)}">
        <img src="${escapeHtml(c.url)}" alt="${escapeHtml(c.file)}" />
        <div class="concept-cap"><span>${escapeHtml(c.file)}</span><span>${c.approved ? "★ Aprovada" : ""}</span></div>
      </div>
    `
      )
      .join("");
    cg.querySelectorAll(".concept-card").forEach((card) => {
      card.addEventListener("click", () => openLightbox(card.dataset.src, card.dataset.cap));
    });
  }

  const jg = document.getElementById("jev-grid");
  jg.innerHTML = (jev || []).length
    ? jev
        .map(
          (j) => `
      <article class="sub-card">
        <div class="sub-top">
          <span class="parent-tag">JEV TYPESAFE</span>
          <span class="badge ${j.has_result ? "done" : "idle"}">${j.has_result ? "verificado" : "bundle pronto"}</span>
        </div>
        <div style="font-weight:600;font-size:0.85rem;">${escapeHtml(j.file)}</div>
        <div style="font-size:0.78rem;color:#cfe0f5;">${escapeHtml(j.scope)}</div>
        <div class="meta">${j.claims} claims · ${escapeHtml(j.date)}</div>
      </article>
    `
        )
        .join("")
    : `<div class="empty-state">Sem relatórios JEV ainda.</div>`;
}

// Live 1s timer tick for working agents & chat
setInterval(() => {
  document.querySelectorAll(".live-timer[data-since]").forEach((el) => {
    el.textContent = fmtElapsed(el.dataset.since);
  });
  if (lastData && lastData.chatBusy && lastData.chatStartedAt) {
    document.getElementById("chat-send-btn").textContent = `⏳ ${fmtElapsed(lastData.chatStartedAt)}`;
  }
}, 1000);

// Feed filters
document.getElementById("feed-filters").addEventListener("click", (ev) => {
  const btn = ev.target.closest(".chip");
  if (!btn) return;
  document.querySelectorAll("#feed-filters .chip").forEach((c) => c.classList.remove("active"));
  btn.classList.add("active");
  currentFilter = btn.dataset.filter;
  if (lastData) render(lastData);
});

// Chat upload & paste
function setPendingImage(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    pendingImageDataUrl = reader.result;
    pendingImageName = file.name || "clipboard.png";
    document.getElementById("chat-attachment").textContent = `Imagem anexada: ${pendingImageName}`;
  };
  reader.readAsDataURL(file);
}
document.getElementById("chat-file").addEventListener("change", (ev) => setPendingImage(ev.target.files[0]));
document.getElementById("chat-input").addEventListener("paste", (ev) => {
  const item = Array.from(ev.clipboardData?.items || []).find((i) => i.type.startsWith("image/"));
  if (item) setPendingImage(item.getAsFile());
});

document.getElementById("chat-form").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const input = document.getElementById("chat-input");
  const msg = input.value.trim();
  if (!msg && !pendingImageDataUrl) return;
  const payload = { message: msg, imageDataUrl: pendingImageDataUrl, imageName: pendingImageName };
  input.value = "";
  pendingImageDataUrl = null;
  pendingImageName = null;
  document.getElementById("chat-file").value = "";
  document.getElementById("chat-attachment").textContent = "";
  const res = await fetch("/api/chat/send", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    showToast(err.error || "Erro ao enviar mensagem", true);
  }
});

document.getElementById("chat-reset-btn").addEventListener("click", async () => {
  await fetch("/api/chat/reset", { method: "POST" });
  lastChatCount = -1;
});

const es = new EventSource("/events");
es.onopen = () => { document.getElementById("conn-label").textContent = "Live (SSE)"; };
es.onmessage = (ev) => render(JSON.parse(ev.data));
es.onerror = () => { document.getElementById("conn-label").textContent = "A reconectar..."; };
