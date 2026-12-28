# Pipeline Blender → GLB → Bevy

Voltar a: [[00 Índice (Brain)]] · Ver também: [[02 Arquitetura/Pipeline Gráfico Bevy]] · [[01 Visão e Design/Heróis e Desbloqueios]]

## Integração Configurada
- **Blender 5.2** (`C:/Program Files/Blender Foundation/Blender 5.2/blender.exe`) integrado por:
  1. **MCP (`rust-blender-mcp`)** em `.mcp.json` (usar sempre `headless: true` ao abrir sessões para não interferir no ecrã).
  2. **Pipeline Batch Python** (`tools/blender/export_assets.py` → `tools/blender/build_slice0_models.py`), que regista automaticamente o estado no [[04 Equipa e Operações/Dashboard Web]].

## Convenções para Bevy (glTF 2.0 / `.glb`)
- **Escala:** 1 unidade Blender = 1 metro no Bevy.
- **Eixo vertical:** Exportação com `export_yup=True` (Y-up nativo do Bevy).
- **Estilo Opção 1:** Malhas *low-poly* facetadas (`use_smooth = False`), silhuetas fortes e cores PBR limpas.
- **Orçamento de triângulos:**
  - Heróis e armas: 500 a 3 000 triângulos (editáveis em `tools/blender/src/*.blend`).
  - Inimigos da horda (3 000+ instâncias): **<200 triângulos** com olhos/detalhes emissivos para *Bloom* no Bevy.

## Pastas
- Fontes editáveis: `tools/blender/src/*.blend`
- Exportações prontas para o Bevy: `assets/models/heroes/`, `assets/models/weapons/`, `assets/models/enemies/`
