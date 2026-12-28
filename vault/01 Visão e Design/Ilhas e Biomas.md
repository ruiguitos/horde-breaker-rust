# Ilhas e Biomas

Voltar a: [[00 Índice (Brain)]] · Ver também: [[02 Arquitetura/Pipeline Gráfico Bevy]]

## Filosofia de Mapa
- Ilhas compactas (`256×256 m` a `512×512 m`), carregadas inteiras em <0,5 s (sem *open-world streaming*).
- Pontos de estrangulamento (*choke points*), falésias, praias, vegetação dispersa proceduralmente e um **cais de extração** sempre legível como marco visual.

## Ilha 01 — Praia do Pôr-do-Sol (Slice 0)
- **Atmosfera:** Pôr-do-sol dourado e azul-petróleo (*teal & orange*), névoa atmosférica suave, mar animado com espuma na costa.
- **Zonas:** Praia aberta, garganta rochosa central, platô das palmeiras e cais de madeira com barco de extração.
- **Terreno:** *Heightmap* simples + *Terrain Blending* no shader (areia → relva → rocha por altura e inclinação).

## Biomas Futuros
- **Ilha Vulcânica** (cinza, lava emissiva, rocha basáltica).
- **Ilha das Docas Industriais** (homenagem às *Docas do Lis* do *Reborn*: contentores, gruas, pontes metálicas).
- **Ilha da Selva / Ruínas** (neblina densa, templos antigos, luz rasante).
