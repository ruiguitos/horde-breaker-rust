# Equipa Multi-Agente

Voltar a: [[00 Índice (Brain)]] · Ver também: [[04 Equipa e Operações/Dashboard Web]]

## Constituição (Todos em Nível Medium)
- **Antigravity / Gemini (Medium):** Coordenador, arquitetura Rust/Bevy, simulação de hordas (`hb_sim`), shaders WGSL, terreno/ilhas e manutenção do Brain (`vault/`).
- **Claude (Último modelo, esforço Medium):** Sistemas de jogabilidade, armas, progressão/cartas, UI/HUD, revisão de código e suites de testes.
- **Codex (Último modelo, esforço Medium):** Assets/modelos estilizados (Blender/GLB), animações/VFX, otimização de rendering e revisões técnicas.

## Como Invocar e Monitorizar
- Script orquestrador: `tools/team/orchestrator.py`
- Registo live de eventos: `tools/dashboard/data/events.jsonl`
- Regras comuns: `AGENTS.md`, `CLAUDE.md`, `EQUIPA.md`, `HANDOFF.md`
- **Regra de ouro:** Cada execução dos agentes ou subagentes emite eventos para a [[04 Equipa e Operações/Dashboard Web]] para visibilidade total em tempo real.
