# CLAUDE.md — Instruções para o Claude Code

Lê primeiro `AGENTS.md`, `EQUIPA.md` e `HANDOFF.md`.
O teu papel neste projeto (**Horde Breaker Rust**) é colaborar com o **Antigravity (Gemini, Medium)** e o **Codex (Medium)**, correndo no **último modelo em esforço Medium**.

## Foco Principal do Claude
- Sistemas de jogabilidade em Rust/Bevy (armas, munição, cartas de upgrade, objetivos de expedição, bosses, extração).
- UI/HUD minimalista e *game feel* (hit stop, screen shake, input buffering).
- Testes unitários e de regressão em `crates/hb_sim` (`cargo test`).
- Revisão arquitetural e de qualidade de código.

## Registo Obrigatório no Dashboard
Sempre que executares trabalho autonomamente ou invocares subagentes, regista o estado via:
```powershell
python tools/team/log_event.py --agent claude --status working --task "Descrição curta"
```
(Quando invocado pelo `tools/team/orchestrator.py`, o registo é automático.)
