# Horde Breaker (Rust + Bevy)

Jogo 3D isométrico *roguelite* de sobrevivência a **hordas gigantes** em expedições em ilhas, com estilo **low-poly estilizado** (Opção 1), construído em **Rust + Bevy**.

## Estrutura
- `vault/` — **Obsidian Brain** com notas interligadas (`vault/00 Índice (Brain).md`).
- `crates/hb_sim/` — Simulação pura em Rust (Flow Field, Spatial Hash, horda, combate).
- `crates/hb_game/` — Jogo 3D em Bevy (ilha, câmara isométrica, shaders WGSL, VFX, áudio).
- `tools/team/` — Integração multi-agente (**Antigravity/Gemini**, **Claude**, **Codex** em nível Medium).
- `tools/dashboard/` — **App Web de Monitorização Live** (`Abrir-Dashboard.cmd` → `http://127.0.0.1:4310`).
- `docs/concepts/` — Conceitos visuais gerados (Opção 1 aprovada).

## Começar
1. Instalar Rust (se ainda não estiver instalado): `winget install Rustlang.Rustup`
2. Abrir o Dashboard Live: `Abrir-Dashboard.cmd`
3. Testar simulação: `cargo test -p hb_sim`
4. Correr o jogo: `cargo run -p hb_game`
