# Dashboard Web (Monitorização Live)

Voltar a: [[00 Índice (Brain)]] · Ver também: [[04 Equipa e Operações/Equipa Multi-Agente]]

## Objetivo
Aplicação web local (`tools/dashboard/`) que mostra em tempo real:
1. O estado atual dos **3 agentes principais** (Gemini/Antigravity, Claude, Codex) e o seu modelo/nível (`Medium`).
2. Todos os **subagentes invocados** (com agente pai, papel, estado, tempo decorrido e resultado).
3. O **feed de atividade em tempo real** (via *Server-Sent Events*) com filtros e pesquisa.
4. O índice vivo das notas do **Obsidian Brain** (`vault/`).

## Como Abrir
Executar `Abrir-Dashboard.cmd` na raiz do projeto (ou `node tools/dashboard/server.js`) e abrir `http://localhost:4310`.
