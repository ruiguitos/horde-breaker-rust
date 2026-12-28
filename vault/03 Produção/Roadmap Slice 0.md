# Roadmap — Slice 0

Voltar a: [[00 Índice (Brain)]] · Ver também: [[03 Produção/Decisões Fechadas]]

## Objetivo do Slice 0
Construir um **protótipo jogável e viciante em Rust + Bevy** numa ilha low-poly ao pôr-do-sol antes de criar menus complexos ou múltiplos biomas.

## Critérios de Conclusão ("Done")
- [ ] Ambiente Rust (`rustup`, `cargo`) instalado e a compilar `hb_sim` + `hb_game`.
- [ ] **Ilha Costeira Low-Poly** com mar animado (Gerstner + espuma), iluminação pôr-do-sol (*teal & orange*) e Bloom.
- [ ] **Câmara Isométrica 3D** com *smoothing*, *look-ahead* para o rato e *screen shake*.
- [ ] **Herói Inicial** ([[01 Visão e Design/Heróis e Desbloqueios]] — Veterano da Fita Vermelha) com WASD + mira 360° + disparo com *tracers* brilhantes e recuo.
- [ ] **2 000 inimigos simultâneos** em `hb_sim` (Flow Field + Spatial Hash) a renderizar em Bevy acima de **60–120 FPS**.
- [ ] Testes unitários em `cargo test -p hb_sim` a passar (Flow Field, Spatial Hash, dano e perfuração).

## Marcos Seguintes (Pós-Slice 0)
- **Slice 1:** Core loop completo (2 objetivos + cartas de upgrade + Boss + Extração no barco).
- **Slice 2:** Segundo herói desbloqueável + 2.ª ilha + áudio espacial e música adaptativa.
