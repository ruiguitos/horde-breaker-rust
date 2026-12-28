# Equipa Multi-Agente — Horde Breaker Rust

Coordenação entre **Antigravity (Gemini)**, **Claude** e **Codex**, todos configurados nos **últimos modelos em esforço Medium**, com visibilidade ao vivo na Web App (`http://localhost:4310`).

## Como Consultar ou Delegar Tarefas

```powershell
# Consultar Claude (Medium)
python tools/team/orchestrator.py claude "Desenha a estrutura de dados das cartas de upgrade em hb_sim"

# Consultar Codex (Medium)
python tools/team/orchestrator.py codex "Propõe o shader WGSL de animação procedural para 3000 zombies"

# Consultar ambos em paralelo (aparecem em simultâneo no Dashboard!)
python tools/team/orchestrator.py ambos "Revê o plano do Slice 0 e aponta 3 riscos técnicos"

# Registar trabalho ou subagente do Antigravity/Gemini no Dashboard
python tools/team/log_event.py --agent gemini --status working --task "A implementar Flow Field em hb_sim"
python tools/team/log_event.py --agent gemini --subagent "Sim Tester" --status working --task "A validar testes de Spatial Hash"
```

## Divisão de Ficheiros (Sem Colisões)
| Agente | Modelo / Nível | Pastas Principais |
|---|---|---|
| **Antigravity (Gemini)** | Último · Medium | `crates/hb_sim/`, `crates/hb_game/src/world/`, `crates/hb_game/src/shaders/`, `vault/` |
| **Claude** | Último · Medium | `crates/hb_game/src/combat/`, `crates/hb_game/src/ui/`, `crates/hb_sim/tests/` |
| **Codex** | Último · Medium | `assets/`, `tools/blender/`, `crates/hb_game/src/vfx/`, `crates/hb_game/src/render/` |
