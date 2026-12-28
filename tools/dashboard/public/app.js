let currentFilter = "all";
let lastData = null;
let pendingImageDataUrl = null;
let pendingImageName = null;
let lastChatCount = -1;

function fmtTime(iso) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleTimeString("pt-PT");
  } catch {
    return iso;
  }
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function render(data) {
  lastData = data;
  const { state, events, vault, concepts } = data;

  document.getElementById("last-updated").textContent = `Atualizado: ${fmtTime(state.updated_at)}`;

  // 0. Chat Direto com o Orquestrador
  const chatEl = document.getElementById("chat-messages");
  const chatBtn = document.getElementById("chat-send-btn");
  const chatMeta = document.getElementById("chat-meta");
  const chatMsgs = data.chat || [];
  chatBtn.disabled = Boolean(data.chatBusy);
  chatBtn.textContent = data.chatBusy ? "A pensar..." : "Enviar";
  if (data.chatConversationId) {
    chatMeta.textContent = `Sessão ligada (${data.chatConversationId.slice(0, 8)}) · Imagens inline ativas`;
  }
  if (chatMsgs.length !== lastChatCount) {
    lastChatCount = chatMsgs.length;
    if (!chatMsgs.length) {
      chatEl.innerHTML = `<div class="empty-state">Escreve aqui para falar diretamente com o Orquestrador (podes também anexar ou colar uma imagem com Ctrl+V).</div>`;
    } else {
      chatEl.innerHTML = chatMsgs
        .map((m) => {
          const imgs = (m.images || [])
            .map(
              (p) =>
                `<a href="/project-image?path=${encodeURIComponent(p)}" target="_blank"><img src="/project-image?path=${encodeURIComponent(p)}" alt="${escapeHtml(p)}" /></a>`
            )
            .join("");
          return `
            <div class="chat-bubble ${escapeHtml(m.role)}">
              <div class="chat-bubble-head">
                <strong>${m.role === "user" ? "Tu (Rui)" : "Orquestrador (Antigravity · Medium)"}</strong>
                <span>${fmtTime(m.timestamp)}</span>
              </div>
              <div>${escapeHtml(m.text)}</div>
              ${imgs ? `<div class="chat-images">${imgs}</div>` : ""}
            </div>
          `;
        })
        .join("");
      chatEl.scrollTop = chatEl.scrollHeight;
    }
  }

  // 1. Orquestrador (Gemini) -> Orquestrados (Claude + Codex)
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
        <span class="badge ${escapeHtml(a.status)}">${escapeHtml(a.status)}</span>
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

  const orchSlot = document.getElementById("orchestrator-slot");
  orchSlot.innerHTML = agents.gemini ? renderCard(agents.gemini, true) : "";

  const agentsGrid = document.getElementById("agents-grid");
  agentsGrid.innerHTML = ["claude", "codex"]
    .filter((k) => agents[k])
    .map((k) => renderCard(agents[k], false))
    .join("");

  // 2. Subagents
  const subs = Object.values(state.subagents || {}).sort((a, b) =>
    (b.updated_at || "").localeCompare(a.updated_at || "")
  );
  const activeCount = subs.filter((s) => s.status === "working").length;
  document.getElementById("subagents-count").textContent = `${activeCount} ativos / ${subs.length} total`;
  const subsGrid = document.getElementById("subagents-grid");
  if (!subs.length) {
    subsGrid.innerHTML = `<div class="empty-state">Nenhum subagente registado ainda.</div>`;
  } else {
    subsGrid.innerHTML = subs
      .map(
        (s) => `
        <article class="sub-card">
          <div class="sub-top">
            <span class="parent-tag">${escapeHtml(s.parent)}</span>
            <span class="badge ${escapeHtml(s.status)}">${escapeHtml(s.status)}</span>
          </div>
          <div style="font-weight:600;font-size:0.9rem;">${escapeHtml(s.name)}</div>
          <div class="meta">${escapeHtml(s.role)}</div>
          <div style="font-size:0.82rem;color:#cfe0f5;">${escapeHtml(s.task)}</div>
          <div class="meta">${s.duration_ms ? `${(s.duration_ms / 1000).toFixed(1)}s · ` : ""}${fmtTime(s.updated_at)}</div>
        </article>
      `
      )
      .join("");
  }

  // 3. Events Feed
  const feedEl = document.getElementById("events-feed");
  const filtered = (events || []).filter((e) => {
    if (currentFilter === "all") return true;
    if (currentFilter === "subagent") return Boolean(e.subagent);
    return e.agent === currentFilter;
  });
  feedEl.innerHTML = filtered.length
    ? filtered
        .map(
          (e) => `
        <div class="ev-row ${escapeHtml(e.agent)}">
          <div class="ev-head">
            <span class="ev-actor">${escapeHtml(e.agent.toUpperCase())}${e.subagent ? ` → ${escapeHtml(e.subagent)}` : ""}</span>
            <span>${escapeHtml(e.status)}${e.duration_ms ? ` · ${(e.duration_ms / 1000).toFixed(1)}s` : ""} · ${fmtTime(e.timestamp)}</span>
          </div>
          <div>${escapeHtml(e.task)}</div>
          ${e.detail ? `<div class="ev-detail">${escapeHtml(e.detail.slice(0, 260))}</div>` : ""}
        </div>
      `
        )
        .join("")
    : `<div class="empty-state">Sem eventos para este filtro.</div>`;

  // 4. Vault Notes
  document.getElementById("vault-count").textContent = `${(vault || []).length} notas`;
  const vaultList = document.getElementById("vault-list");
  if (!vaultList.dataset.loaded || vaultList.childElementCount !== (vault || []).length) {
    vaultList.dataset.loaded = "1";
    vaultList.innerHTML = (vault || [])
      .map((n) => `<button class="vault-btn" data-note="${escapeHtml(n.path)}">${escapeHtml(n.path.replace(/\.md$/, ""))}</button>`)
      .join("");
    vaultList.querySelectorAll(".vault-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const res = await fetch(`/api/vault?note=${encodeURIComponent(btn.dataset.note)}`);
        document.getElementById("vault-preview").textContent = await res.text();
      });
    });
  }

  // 4b. JEV Typesafe Reports
  const jevGrid = document.getElementById("jev-grid");
  const jevList = data.jev || [];
  if (!jevList.length) {
    jevGrid.innerHTML = `<div class="empty-state">Sem relatórios JEV registados ainda.</div>`;
  } else {
    jevGrid.innerHTML = jevList
      .map(
        (j) => `
        <article class="sub-card">
          <div class="sub-top">
            <span class="parent-tag">JEV TYPESAFE</span>
            <span class="badge ${j.has_result ? "done" : "idle"}">${j.has_result ? "verificado" : "bundle pronto"}</span>
          </div>
          <div style="font-weight:600;font-size:0.88rem;">${escapeHtml(j.file)}</div>
          <div style="font-size:0.8rem;color:#cfe0f5;">${escapeHtml(j.scope)}</div>
          <div class="meta">${j.claims} claims · ${escapeHtml(j.date)}</div>
        </article>
      `
      )
      .join("");
  }

  // 5. Concepts
  const conceptsGrid = document.getElementById("concepts-grid");
  if (!conceptsGrid.dataset.loaded && (concepts || []).length) {
    conceptsGrid.dataset.loaded = "1";
    conceptsGrid.innerHTML = concepts
      .map((c) => {
        const isApproved = c.startsWith("01_");
        return `
          <div class="concept-card ${isApproved ? "approved" : ""}">
            <img src="/concepts/${encodeURIComponent(c)}" alt="${escapeHtml(c)}" />
            <div class="concept-cap">
              <span>${escapeHtml(c)}</span>
              <span>${isApproved ? "★ Aprovada" : ""}</span>
            </div>
          </div>
        `;
      })
      .join("");
  }
}

document.getElementById("feed-filters").addEventListener("click", (ev) => {
  const btn = ev.target.closest(".chip");
  if (!btn) return;
  document.querySelectorAll(".chip").forEach((c) => c.classList.remove("active"));
  btn.classList.add("active");
  currentFilter = btn.dataset.filter;
  if (lastData) render(lastData);
});

function setPendingImage(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    pendingImageDataUrl = reader.result;
    pendingImageName = file.name || "clipboard.png";
    document.getElementById("chat-attachment").textContent = `Imagem pronta a enviar: ${pendingImageName}`;
  };
  reader.readAsDataURL(file);
}

document.getElementById("chat-file").addEventListener("change", (ev) => {
  setPendingImage(ev.target.files[0]);
});

document.getElementById("chat-input").addEventListener("paste", (ev) => {
  const item = Array.from(ev.clipboardData?.items || []).find((i) => i.type.startsWith("image/"));
  if (item) {
    setPendingImage(item.getAsFile());
  }
});

document.getElementById("chat-form").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const input = document.getElementById("chat-input");
  const msg = input.value.trim();
  if (!msg && !pendingImageDataUrl) return;
  const payload = {
    message: msg,
    imageDataUrl: pendingImageDataUrl,
    imageName: pendingImageName,
  };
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
    document.getElementById("chat-attachment").textContent = err.error || "Erro ao enviar mensagem";
  }
});

document.getElementById("chat-reset-btn").addEventListener("click", async () => {
  await fetch("/api/chat/reset", { method: "POST" });
  lastChatCount = -1;
});

document.getElementById("jev-run-btn").addEventListener("click", async () => {
  const btn = document.getElementById("jev-run-btn");
  btn.textContent = "A executar JEV...";
  try {
    await fetch("/api/jev/run", { method: "POST" });
    setTimeout(() => { btn.textContent = "Executar Gate JEV (MCP)"; }, 2000);
  } catch {
    btn.textContent = "Erro ao lançar JEV";
  }
});

const es = new EventSource("/events");
es.onopen = () => {
  document.getElementById("conn-label").textContent = "Live (SSE)";
};
es.onmessage = (ev) => {
  render(JSON.parse(ev.data));
};
es.onerror = () => {
  document.getElementById("conn-label").textContent = "A reconectar...";
};
