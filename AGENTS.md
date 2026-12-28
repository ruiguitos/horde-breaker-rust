# Horde Breaker (Rust + Bevy) — Regras Comuns da Equipa

Projeto em **Rust + Bevy** de ação *roguelite* isométrica 3D com **hordas gigantes** em expedições em ilhas (estilo low-poly estilizado — Opção 1).

## Antes de começar
1. Lê `HANDOFF.md` e `EQUIPA.md`.
2. Consulta o **Obsidian Brain** em `vault/00 Índice (Brain).md` e `vault/03 Produção/Decisões Fechadas.md`.
3. Comunica sempre em **português europeu**; código, ficheiros, tipos, funções e commits em **inglês**.

## Constituição da Equipa (Últimos Modelos · Nível Medium)
- **Antigravity / Gemini (Medium):** Coordenador principal, arquitetura Rust/Bevy, `hb_sim` (Flow Field, Spatial Hash, horda), shaders WGSL, terreno/ilhas e manutenção do `vault/`.
- **Claude (Último modelo, esforço Medium):** Sistemas de jogabilidade, armas, progressão/cartas, UI/HUD, revisão de código e testes (`cargo test`).
- **Codex (Último modelo, esforço Medium):** Modelos low-poly estilizados (Blender/GLB), animações/VFX, otimização de rendering e revisões técnicas.

## Regras de Trabalho
- Trabalhar exclusivamente em `E:\Code\horde-breaker-rust`.
- Separar sempre simulação pura (`crates/hb_sim`) de rendering/Bevy (`crates/hb_game`).
- Registar cada tarefa e subagente no sistema de eventos do Dashboard (`tools/team/log_event.py` ou automaticamente via `tools/team/orchestrator.py`).
- Usar o **JEV Typesafe** (`tools/team/jev_gate.py` / `jev_verify`) como gate de verificação de evidências em marcos e auditorias do `vault/`, enviando apenas afirmações e evidência mínima sanitizada (ver `vault/04 Equipa e Operações/JEV Typesafe.md`).
- Atualizar o `HANDOFF.md` e as notas relevantes do `vault/` ao fechar cada marco.
- Commit/push apenas quando o Rui pedir.
