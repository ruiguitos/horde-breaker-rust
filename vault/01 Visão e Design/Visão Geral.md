# Visão Geral

Voltar a: [[00 Índice (Brain)]]

## Pitch
**Horde Breaker (Rust)** é um jogo de ação *roguelite* de sobrevivência a **hordas gigantes** em **expedições em ilhas**, visto numa **câmara isométrica 3D estilizada**, construído de raiz em **Rust + Bevy** para correr rápido (120+ FPS) com milhares de inimigos no ecrã.

## Pilares de Design
1. **Hordas verdadeiramente gigantes:** 2 000 a 5 000+ inimigos simultâneos a fluir como um oceano à volta do jogador ([[02 Arquitetura/Simulação de Hordas Gigantes]]).
2. **Estilo Low-Poly Estilizado & Atmosférico:** Zero fotorrealismo. Silhuetas limpas, iluminação dramática de pôr-do-sol (*teal & orange*), bloom nos *tracers* e explosões ([[02 Arquitetura/Pipeline Gráfico Bevy]]).
3. **Heróis carismáticos inspirados em cinema e séries:** Paródias estilizadas e inconfundíveis (*legally distinct*), desbloqueáveis com armas e habilidades próprias ([[01 Visão e Design/Heróis e Desbloqueios]]).
4. **Runs rápidas e viciantes em ilhas:** 10–15 minutos de ação intensa, objetivos curtos, Boss e extração no cais ([[01 Visão e Design/Core Loop e Expedições]]).

## Lições herdadas dos projetos anteriores
- De `horde-breaker-remake`: separar **simulação pura** (`hb_sim`) da apresentação visual; testes determinísticos.
- De `horde-breaker-reborn`: identidade forte, disciplina de validação e colaboração entre os 3 agentes ([[04 Equipa e Operações/Equipa Multi-Agente]]).
- **Armadilha evitada:** Abandonámos o 3D realista e cidades gigantes antes de fechar o *core loop* divertido.

## Ligações
- [[03 Produção/Decisões Fechadas]]
- [[03 Produção/Roadmap Slice 0]]
