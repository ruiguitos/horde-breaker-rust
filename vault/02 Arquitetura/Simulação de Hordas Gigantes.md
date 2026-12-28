# Simulação de Hordas Gigantes

Voltar a: [[00 Índice (Brain)]] · Ver também: [[02 Arquitetura/Arquitetura Rust e Bevy]]

## Meta de Performance
**2 000 a 5 000+ inimigos simultâneos a 120 FPS** (RTX 5060, 1080p/1440p).

## Os 4 Pilares Técnicos
1. **Flow Field (BFS / Dijkstra em grelha 2D):**
   - Grelha compacta (ex: `128×128` ou `256×256` células de 1–2 m).
   - Recalculado apenas quando o jogador muda de célula (custo <0,2 ms em Rust).
   - Cada inimigo lê apenas 1 vetor de direção em `O(1)`.
2. **Spatial Hash Grid para Separação e Tiros:**
   - Grelha espacial reconstruída a cada tick fixo (`FixedUpdate` a 60 Hz).
   - Evita colisões `O(N²)` e substitui rigidbodies pesados por *separation steering* leve e paralelizável.
3. **Zero Esqueletos CPU na Horda:**
   - Apenas o herói e bosses usam *Skeletal Animation*.
   - Os milhares de inimigos partilham meshes (auto-batched / instanced no Bevy) com **animação procedural no Vertex Shader** (marcha, balanço lateral, *hit-flash*).
4. **Hitbox e Projéteis Rápidos:**
   - *Ray/segment queries* contra o *Spatial Hash Grid* para balas e perfuração múltipla em microssegundos.
