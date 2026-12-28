# Mission Control (Dashboard Web Live)

Voltar a: [[00 Índice (Brain)]] · Ver também: [[04 Equipa e Operações/Equipa Multi-Agente]] · [[04 Equipa e Operações/JEV Typesafe]]

## Visão Geral
O **Horde Breaker Mission Control** é uma aplicação web local (**zero dependências externas**, sem `npm install`) construída em **Node.js + HTML/CSS/JS puro** com atualizações em tempo real via **Server-Sent Events (SSE)**.

Serve como painel único para acompanhar e interagir com o **Orquestrador (Antigravity / Gemini · Medium)**, os **Orquestrados (Claude + Codex · Medium)**, os **subagentes invocados**, o **Quadro Kanban**, o **Git Live**, o **Obsidian Brain** e o **JEV Typesafe**.

---

## Arquitetura & Fluxo de Dados

```text
  Browser (Split-Screen UI)  ◄──── SSE (/events, 750ms) ────  server.js (Node HTTP :4310)
        │                                                            │
        │  POST /api/chat/send                                       ├──► agy.exe (-p --effort medium --conversation)
        │  POST /api/action (play/test/blender/jev)                  ├──► cargo / blender / jev_gate.py
        │  POST /api/kanban/{move,add}                               ├──► tools/dashboard/data/kanban.json
        │  GET  /api/vault?note=...                                  ├──► vault/**/*.md (resolve [[wikilinks]])
        │  GET  /api/git/diff?file=...                               ├──► git status / diff / log
        │  GET  /project-image?path=...                              └──► imagens inline do projeto & uploads
        │
  Agentes & Subagentes (Gemini, Claude, Codex, Blender, JEV)
        │
        └──► tools/team/log_event.py ──► events.jsonl + state.json ──► transmitido por SSE ao browser
```

---

## Mapa de Ficheiros

| Ficheiro | Função |
|---|---|
| `Abrir-Dashboard.cmd` | Arranca `server.js` em modo **headless/background** (sem janela CMD), verifica se a porta `4310` já está ativa e abre `http://127.0.0.1:4310`. |
| `Fechar-Dashboard.cmd` | Encerra o processo `node.exe` do servidor em background. |
| `tools/dashboard/server.js` | Servidor HTTP + SSE, endpoints REST, ponte para `agy.exe`, `git`, `cargo`, `kanban.json` e `vault/`. |
| `tools/dashboard/public/index.html` | Layout **Split-Screen**: barra de ações no topo, 5 separadores à esquerda, Chat do Orquestrador fixo à direita, Lightbox e Toasts. |
| `tools/dashboard/public/style.css` | Tema escuro *Mission Control* (CSS Grid responsivo, indicadores de estado, diff viewer, wikilinks). |
| `tools/dashboard/public/app.js` | Cliente SSE, cronómetros live de 1 s (`working`), renderizador de `[[wikilinks]]`, Lightbox, notificações *toast* e som subtil via Web Audio API. |
| `tools/team/log_event.py` | Registo atómico de eventos dos agentes e subagentes em `events.jsonl` e `state.json`. |
| `tools/team/orchestrator.py` | Invoca Claude (`--effort medium --output-format stream-json`) e Codex (`model_reasoning_effort="medium" --json`) em paralelo, detetando subagentes. |
| `tools/team/kanban.py` | CLI para o Orquestrador/agentes adicionarem e moverem cartões no Quadro Kanban Live. |
| `tools/team/jev_gate.py` | Validador local de `[[wikilinks]]` do Brain + gate **JEV Typesafe** (`jev_verify`). |

---

## Ficheiros de Estado (`tools/dashboard/data/`)
- `state.json` *(ignorado pelo Git)* — Estado atual dos 3 agentes principais e de todos os subagentes.
- `events.jsonl` *(ignorado pelo Git)* — Histórico cronológico de eventos (1 JSON por linha).
- `chat.jsonl` + `chat_meta.json` *(ignorados pelo Git)* — Histórico do chat com o Orquestrador e `conversation_id` ativo para manter contexto entre turnos.
- `uploads/` *(ignorado pelo Git)* — Imagens anexadas ou coladas (`Ctrl+V`) no chat.
- `kanban.json` *(versionado no Git)* — Tarefas do projeto distribuídas por `todo`, `in_progress`, `review` e `done`.

---

## Endpoints HTTP (`127.0.0.1:4310`)
- `GET /events` — Stream **SSE** que envia o snapshot completo sempre que algo muda (hash check a cada 750 ms).
- `GET /api/state` — Snapshot JSON pontual (`state`, `events`, `chat`, `kanban`, `git`, `vault`, `jev`, `concepts`).
- `POST /api/chat/send` — Envia mensagem (e imagem base64 opcional) para o `agy.exe` em nível `medium`, extrai automaticamente caminhos de imagens da resposta para exibir inline e atualiza o estado do Orquestrador.
- `POST /api/chat/reset` — Limpa o histórico do chat e inicia nova sessão com o Orquestrador.
- `POST /api/kanban/move` e `POST /api/kanban/add` — Move ou cria cartões no Quadro Kanban Live.
- `POST /api/action` — Executa ações rápidas de 1 clique: `play` (`cargo run`), `test` (`cargo test`), `blender` (`export_assets.py`), `jev` (`jev_gate.py --run-mcp`).
- `GET /api/vault?note=<nome>` — Lê uma nota do `vault/` resolvendo tanto caminhos completos como nomes curtos de `[[wikilinks]]`.
- `GET /api/git/diff?file=<rel>` — Devolve o `git diff` (ou conteúdo inicial) de um ficheiro alterado.
- `GET /project-image?path=<rel>` — Serve imagens de forma segura (restrita à raiz do projeto) para o Chat e Lightbox.

---

## Funcionalidades Interativas da Interface
1. **Hierarquia Clara:** Cartão de destaque do **Orquestrador** no topo → **Orquestrados (Claude & Codex)** → grelha de **Subagentes**, todos com cronómetro ao vivo quando em `working`.
2. **Chat Fixo com Imagens:** Sempre visível à direita; suporta `📷` upload, `Ctrl+V` de capturas e ampliação em **Lightbox**.
3. **Quadro Kanban Live:** 4 colunas sincronizadas entre cliques manuais e comandos do Orquestrador (`kanban.py`).
4. **Git Live:** Lista ficheiros alterados (`git status`), mostra o *diff* inline ao clicar e lista os últimos commits.
5. **Obsidian Brain no Browser:** Pesquisa instantânea e navegação por `[[wikilinks]]` clicáveis.
6. **Notificações:** *Toasts* automáticos + toque subtil opcional (`🔔`) sempre que um agente ou ação termina ou falha.
