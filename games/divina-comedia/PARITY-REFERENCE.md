# Contrato de referência do mesmo jogo

O alvo é **Divina Comédia — O nome que voltou** da Travessia commit
`f23870a9f83d2107ed4bb6ed3014bb8753ae3375`, árvore
`93ac049d7f614efd02f914067018a72319b0cbe2`. A engine Sofia continua
PlayCanvas; importar a antiga engine, Three ou seu renderer está fora
do escopo.

## O que é fonte canônica

- `src/legacy-reference.js` é código consumível sem dependência de
  engine: regiões, falas curtas, objetivos, mapa/seed, itens iniciais,
  regras numéricas, slots, dons/ranks, fases/estatísticas de guardiões,
  progressão/pressão. Todos os dados exportados são imutáveis. A lógica
  de efeitos, controlador físico, animações e renderização pertence aos
  responsáveis por essas camadas, não a este arquivo. A fonte original
  para os valores de controle é `main.js`, `jogo.js`,
  `engine/src/{player,look,abilities,character-controller}.js`.
- `assets/parity/selva-layout.json` é a cena de produção de Selva
  produzida pela frente de mapa; o teste compara sua grade de altura
  completa (Float32 little-endian SHA-256), itens, estrela, spawns,
  cenário/obstáculos e seed à extração independente. Não há outra
  floresta de referência duplicada nesse contrato.
- `test/fixtures/travessia-f23870a9-reference.json` registra **dados
  observados**, não constantes estimadas: 8 mapas nas seeds 234890+i
  usadas no teste legado e Selva alternativa 234891, resumos e amostras
  de altura, hash das grades, um percurso curto de movimento/contatos
  e três jornadas completas de Selva em modo campanha dificuldade 1.
  A seed real de uma campanha não é fixada em 234890; deve ser sorteada
  e persistida por capítulo quando esse contrato for implementado.
- `test/legacy-reference-replay.js` despacha a sequência via um adaptador
  **público** (aim, equip, action, tick, advance, snapshot). Os índices de
  evento e tick determinam os checkpoints; comparar progresso,
  autorização, dom, vida/mana/energia, fase/boss e resultado. Não inserir
  posição, vida, morte, mana ou objetivo por fora do jogo para coincidir.

## Reproduzir a extração

Com o checkout independente de Travessia contendo dependências já
instaladas e a árvore exata acima, use:

```sh
node games/divina-comedia/tools/export-legacy-reference.mjs /caminho/Travessia
node --test games/divina-comedia/test/legacy-reference.test.js
```

O exportador valida a árvore Git e ausência de mudanças rastreadas em
Travessia. Executa suas próprias funções de jogo em um subprocesso para
capturar fixtures; não altera aquele checkout. Não instala dependências
Travessia no Sofia, não incorpora código de motor antigo, não carrega
nenhuma credencial ou perfil de usuário. A captura foi repetida duas
vezes e os dois arquivos gerados coincidiram byte por byte.

As jornadas seguem a estratégia do teste original `travessia.test.mjs`
para **Selva**, usando comandos reais de domínio, 1/60 s, sem teleporte,
dano forçado, invulnerabilidade ou concessão de item; apenas a intro foi
pulada para começar no primeiro tick jogável, e a mira lógica (yaw/pitch)
é especificada em cada evento. Resultados do motor original:
Brasa 1.787 ticks, Geada 1.764, Laço 1.816, todos com os três faróis,
Fome da Loba nas três fases, portão completo e intro do Aqueronte.
O teste verificou o protocolo de replay e os checkpoints originais; a
implementação nova precisa reproduzi-los usando seu próprio estado físico
e adaptador. Uma reprodução fiel pode requerer tolerância explicitamente
documentada na trajetória física, não afrouxamento de metas, regras ou
fases. Não confundir o replay lógico com input físico do mouse;
pointer-lock/teclado/visual e desempenho em GPU real pertencem às provas
de navegador e à comparação #11.

Validação #2: fatos derivados/hash, mapa seed fixo, nove resumos, sequência
completa de inputs/checkpoints, prova independente da mesma cena real.
Não é evidência de campanha Sofia completa; as outras etapas estão
registradas no roadmap #1.
