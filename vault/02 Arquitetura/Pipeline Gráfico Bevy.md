# Pipeline Gráfico Bevy (Opção 1)

Voltar a: [[00 Índice (Brain)]] · Ver também: [[01 Visão e Design/Ilhas e Biomas]]

## Alvo Visual
Referência: `docs/concepts/01_isometrica_lowpoly.jpg` — **Isométrica 3D + Low-Poly Estilizado** com iluminação de pôr-do-sol (*teal & orange*).

## Nativo no Bevy (Ativo)
- **Iluminação:** Clustered Forward Lighting, Directional Light (Sol), Point Lights (explosões/tiros), IBL/HDRI, Emissive Lighting.
- **Sombras & AO:** Cascaded Shadow Maps (CSM), PCF Soft Shadows, GTAO/SSAO nativo.
- **Atmosfera:** Exponential Height Fog + Volumetric Froxel Fog (névoa dourada/azul).
- **Pós-processamento:** HDR, Tone Mapping (**AgX** ou **ACES**), **Bloom** (tracers, explosões, olhos emissivos), Vignette, Depth of Field subtil, TAA/SMAA.
- **Performance:** GPU-Driven Indirect Draw, Automatic Batching, Frustum Culling, Visibility Ranges (LOD).

## Shaders WGSL & Crates Próprios
- **Água:** Gerstner Waves, profundidade de cor, espuma na costa (*Shoreline Foam*).
- **Vegetação & Terreno:** *Vertex Wind* nas palmeiras/relva, *Grass Instancing*, *Terrain Blending* (areia/relva/rocha).
- **VFX:** GPU Particles (`bevy_hanabi`) para faíscas, sangue estilizado, explosões e fumo.
- **Áudio:** Áudio espacial e música adaptativa à densidade da horda.

## Explicitamente Excluído (Por Design)
- Ray Tracing / Path Tracing, Nanite, DLSS/XeSS, Strand Hair, Facial Morphs, Skin SSS, Open World Streaming.
