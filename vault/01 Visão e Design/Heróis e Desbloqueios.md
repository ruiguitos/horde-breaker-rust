# Heróis e Desbloqueios

Voltar a: [[00 Índice (Brain)]] · Ver também: [[01 Visão e Design/Core Loop e Expedições]]

## Filosofia
Personagens inspiradas em ícones de **filmes e séries de ação, sci-fi e sobrevivência**, criadas como **paródias estilizadas e inconfundíveis (*legally distinct*)** para chamar atenção imediata mantendo 100% de segurança legal para publicação.

## Herói Inicial (Slice 0)
### 🔴 O Veterano (Fita Vermelha)
- **Referência visual:** Conceito aprovado `docs/concepts/01_isometrica_lowpoly.jpg`.
- **Silhueta:** Fita vermelha ao vento, colete tático, postura pesada.
- **Arma base:** Metralhadora pesada com *tracers* laranja brilhantes e recuo marcante.
- **Habilidade Especial:** *Chuva de Chumbo* (cadência extrema + perfuração durante 5 s).
- **Estado:** Herói base desbloqueado desde o início ([[03 Produção/Roadmap Slice 0]]).

## Ideias para Próximos Desbloqueios (Backlog)
- **O Caçador da Besta** (*sobrevivência*): Besta com virotes perfurantes/explosivos + mobilidade alta.
- **O Fato Preto** (*ação neo-noir*): Pistolas duplas ultra-rápidas + *dash* com tempo dilatado (*bullet time* curto).
- **A Caçadora Espacial** (*sci-fi*): Caçadeira de plasma + lança-chamas de área.
- **O Cientista do Caos** (*comédia sci-fi*): Arma de raios em cadeia + torre portátil.

## Arquitetura de Dados
Cada herói é definido de forma orientada a dados (RON/JSON) para facilitar adicionar novos desbloqueios sem reescrever sistemas em [[02 Arquitetura/Arquitetura Rust e Bevy]].
