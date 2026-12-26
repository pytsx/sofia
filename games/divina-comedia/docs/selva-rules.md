# Selva Escura — regras P0

Fonte canônica: Travessia `f23870a9`, arquivos do jogo
`dons.js`, `jogo.js`, `missao.js`, `provas.js`, `duelo.js` e
`guardioes.js`. O módulo `src/selva-game.js` consome os dados autorais
de `legacy-reference.js` (#2), sem importar código de renderização, física
ou controlador da Travessia. Ele implementa somente o primeiro capítulo.

## Contrato

`createSelvaGame({legacy,heightAt,canOccupy,canSpawn?,canSee?,initial?})`
recebe os pontos e IDs reais do mapa, terreno e consultas de ocupação/
visibilidade fornecidas pelo host Sofia. O nascimento de ondas pode usar
uma consulta mais restritiva (excluindo água, ponte e sólidos). A posição
real do viajante é observada em `step(dt,input)`; seus deslocamentos,
saltos, colisões, câmera e animações pertencem ao controlador nativo.
A simulação lógica tem passo fixo de 1/60 s; yaw zero olha para −Z e
pitch positivo olha para cima. A IA usa apenas deslocamentos pequenos e
consultas de ocupação; não usa o antigo motor mecânico.

`snapshot()` entrega estado sanitizado e destacado do interno:
vida/mana/energia, slot, carga, guarda, dash e política de movimento;
missão e faróis; guia, inimigos, projéteis e avisos. `drainEvents()`
entrega eventos de efeitos/ações (`farol`, `cast`, `attack`,
`projectile`, `damage`, `phase`, `parry`, `reflection`, `nova`,
`tether`, `death`, `despawn`, `dialogue`, `save`, `complete`),
sem gráficos dentro das regras. A seleção do dom ocorre antes de começar,
como no menu original. Apenas espada e o dom inicial são disponíveis na
Selva; slots posteriores permanecem bloqueados. `chooseGift(id,{difficulty})`
aceita os valores de dificuldade originais (0,57 / 1 / 1,55).
`improveGift()` usa memória realmente conquistada; guarda/carga, dano,
recargas e fases não dependem do relógio real.

`save()` devolve o checkpoint puro (versão, capítulo, origem, prefixo dos
faróis, estrela, chefe, conclusão, nível, memória e dificuldade).
`validateSelvaCheckpoint(raw,legacy)` recusa checkpoints incoerentes
em vez de promover um estado adulterado. Não persiste HP, projéteis ou
inimigos. `restart()` recupera o checkpoint na posição inicial;
`reset()` começa nova escolha. Pausa não avança ondas, tempos ou
recursos e desabilita a política de movimento.

## Prova e limites

```sh
node --test games/divina-comedia/test/selva-game.test.js
```

Após integrar #2, os testes comparam os dados reais do registro semântico
Travessia e usam suas coordenadas/IDs de faróis numa superfície plana
controlada. Repetem, pelos comandos públicos e poses sintéticas do host,
os três dons iniciais, três faróis, chefe Fome da Loba (570 de vida, três
fases com limite de vida por fase), bote evitado, fim de ondas e saída,
além de derrota, recuperação, guarda frontal glacial, dano de costas,
Laço + espada, carga cancelada e pausa. A repetição conserva o resultado
e os eventos; o checkpoint final concorda com o estado de saída original.

Esta evidência é de regras, não de trajetória/câmera/colisão visual. A
superfície de teste não substitui o mapa nativo. Os testes de navegador
e renderização do host são necessários para validar o percurso real,
visibilidade das antecipações e feedback. A reflexão é suportada no
tratamento de projétil hostil/parry, mas a Selva tem ataques de corpo a
corpo/bote; não inventamos uma arma à distância para demonstrá-la.
Outros capítulos, dons posteriores desbloqueados, barcos, outras provas
e chefes não foram implementados nesta entrega.
