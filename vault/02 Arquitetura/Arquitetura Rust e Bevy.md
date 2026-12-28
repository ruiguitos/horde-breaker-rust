# Arquitetura Rust e Bevy

Voltar a: [[00 Índice (Brain)]] · Ver também: [[02 Arquitetura/Simulação de Hordas Gigantes]]

## Cargo Workspace (Separação Limpa)
Seguindo a melhor lição do *horde-breaker-remake*, separamos **simulação pura** da camada gráfica:

```text
crates/
  hb_sim/     # Rust puro (zero Bevy/GPU): Flow Field, Spatial Hash, Horda, Diretor, Economia, Armas
  hb_game/    # Bevy 3D: Rendering, Câmara Isométrica, Input, Shaders WGSL, Áudio, UI, VFX
```

### Porquê esta separação?
1. `cargo test -p hb_sim` corre centenas de testes de horda, navegação e equilíbrio em **milissegundos**, sem abrir janela nem GPU.
2. Facilita a aprendizagem de Rust (ownership, slices, iteradores, paralelismo com `rayon`) sem ruído gráfico.
3. Permite aos 3 agentes ([[04 Equipa e Operações/Equipa Multi-Agente]]) trabalhar em paralelo em módulos bem isolados.

## Compilação Rápida em Windows
- `dynamic_linking` em desenvolvimento no `hb_game`.
- `[profile.dev.package."*"] opt-level = 3` para o Bevy e dependências correrem a **120+ FPS em modo debug**.
- Linker rápido (`lld-link` quando disponível).
