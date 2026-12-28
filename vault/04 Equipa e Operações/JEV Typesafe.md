# JEV Typesafe (Verificação de Evidência)

Voltar a: [[00 Índice (Brain)]] · Ver também: [[04 Equipa e Operações/Equipa Multi-Agente]] · [[04 Equipa e Operações/Dashboard Web]]

## O que é o JEV Typesafe neste projeto
O **JEV Typesafe** (`jev_verify`, provider `typesafe`) funciona como **gate independente de verificação de afirmações e evidências** para o Obsidian Brain, decisões arquiteturais e relatórios de marcos (tal como usado em `horde-breaker-remake`).

## Regras de Uso
1. **Higiene e privacidade:** Enviar apenas afirmações (`claims`) e evidência mínima sanitizada (`evidence`). Nunca enviar credenciais, dados pessoais ou código privado completo.
2. **Parecer consultivo, não substitui testes:** O JEV verifica coerência lógica entre afirmações e evidências; não substitui `cargo test`, benchmarks de FPS nem playtests reais.
3. **Arquivo de relatórios:** Todos os pedidos e respostas integrais ficam guardados em `vault/99 Ferramentas/JEV/NN_<tema>.json` e são exibidos automaticamente no [[04 Equipa e Operações/Dashboard Web]].

## Como Executar
```powershell
# 1. Validar o vault localmente e gerar bundle sanitizado
python tools/team/jev_gate.py --slug auditoria_inicial

# 2. Executar o gate JEV Typesafe via MCP (Claude) e atualizar o Dashboard
python tools/team/jev_gate.py --slug auditoria_inicial --run-mcp
```
