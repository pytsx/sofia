# Selva física experimental — um único solver

## Decisão com prova

PlayCanvas 2.25.0 permanece dono da cena/render, animação, câmera e
entidades. A documentação oficial de física
(https://developer.playcanvas.com/user-manual/physics/physics-basics/)
indica o backend Ammo/Bullet. Testamos os **dois blobs oficiais
do tag v2.25.0**, não um fork ou uma reprodução:

- `examples/assets/wasm/ammo/ammo.wasm.js`: Git blob SHA
  `5cd170fa41af5163b78beb38d019c1b5431cce37`, 453.324 bytes.
- `examples/assets/wasm/ammo/ammo.wasm.wasm`: Git blob SHA
  `19e92694b8f6718039a3524265138258c952ec09`, 750.028 bytes.

Os RigidBody/Collision nativos funcionaram em piso/objeto dinâmico.
Mas o KCC exportado, raio .38, altura1.8, maxStep .42, gravidade16,
100 ticks 60Hz, atravessou os degraus .10/.20m e ficou no lado inicial
para .30/.36/.40m (z final −2.2496/−2.2384/−2.2378; alvo além de −4),
com ghost sweep tanto ligado quanto desligado. É uma limitação desta
configuração/versão, **não afirmação de que Bullet é pior em geral**.
Não introduzimos outro algoritmo de subida para contorná-la. O probe
reproduzível recebe os arquivos oficiais (copie o JS como `.cjs` para
usar o factory Node) e verifica SHA antes de executar:

```bash
node games/divina-comedia/tools/probe-official-ammo.mjs /exact/ammo.wasm.cjs /exact/ammo.wasm.wasm
```

O candidato usa **Rapier 0.19.3** oficial, Apache-2.0, lock exato,
licença em `packages/engine/licenses/Rapier.txt` (reprodução de licença
upstream v0.19.3 previamente verificada). Não inclui Ammo, Three,
renderer antigo, nem implementação de um segundo motor.

## Autoridade

`createPhysicsWorld` (entry point opcional `@sofia/engine/physics`)
cria um único mundo WASM fixo em 60 Hz, 288×288 heightfield amostrado
da mesma função de suporte original (ponte e degraus incluídos), cilindros
de altura/radius dos obstáculos reais, paredes de borda e uma cápsula
vertical. Rapier calcula autostep .42, slope45°, snap .16, contacts,
impulsos de corpos dinâmicos e cápsula, sem teleportar a trajetória.
O motor de input existente conserva aceleração, sprint, dash, salto,
corrente, regras de jogo e cooldowns; o solver opcional recebe só o
deslocamento e resolve colisão. Não se executa o sweep cinemático
junto ao solver escolhido. A câmera opcional usa sphere shape cast no
mesmo mundo, excluindo a cápsula; a altura física do corpo é preservada.
Checkpoint restaura mediante reset explícito; mundo possui cleanup
idempotente. Dinâmicos opt-in sincronizam transforms de entidades
PlayCanvas, limite 64 por mundo; NPCs/regras de combate continuam
no runtime existente, não prometemos física integral de todos os NPCs.
Sem mudança visual ou novos objetos na campanha padrão. A esfera laranja opcional é um diagnóstico explicitamente identificado, não um asset original nem uma mecânica de missão.

## Prova local (headless PlayCanvas + WASM real)

- Nas seeds 234890 e 234891, ida e volta sobre a ponte original.
- Círculos altos sólidos bloqueiam; quatro rochas originais baixas
  atravessadas com pé ~.015m acima do topo físico, não por ignorar
  colisão. Câmera acima de pedra baixa não bloqueia; cilindro alto
  oculta. Salto usa 5.9m/s, sem segundo salto em ar.
- Objeto dinâmico na Selva cai, repousa, recebe impulso e pode ser
  empurrado pela cápsula real sem atravessar. Posição da entidade
  PlayCanvas coincide com a autoridade WASM.
- Seis campanhas físicas completas com todos os faróis, dons,
  três fases do guardião e saída; ticks 2666/2602/3011 na canônica,
  2195/2893/2428 na alternativa. Todas terminaram HP100. Seis
  replays cinemáticos originais continuam verdes.
- Testes locais não provam FPS, imagem ou experiência final humana.

Reproduzir:

```bash
npm ci
node --test games/divina-comedia/test/selva-physics.test.js games/divina-comedia/test/selva-native-campaign.test.js
node games/divina-comedia/tools/benchmark-physics.mjs
```

Benchmark CPU headless (3 repetições alternando solver, 900 ticks
mesma marcha por repetição, primeiros120 warmup): p95 canônica
.065ms cinemático vs .242ms Rapier; alternativa .055ms vs .196ms.
20 corpos dinâmicos sincronizados + cápsula no mapa canônico:
p95 .341ms, 0/780 ticks acima de16.67ms. Mais cálculo que o sweep
antigo, mas substancialmente mais comportamento físico. Não é
benchmark de GPU, FPS, jogo renderizado nem speedup sobre Travessia.
A opção na interface deve permanecer experimental até prova visual
humana/browser e comparação no hardware do Henrique.

### Rodar o piloto interativo

```powershell
git pull --ff-only
npm ci
npm run dev
```

- `?physics=rapier&diagnostics=1`: solver real no mapa e posições físicas.
- `?physics=rapier&physics-demo=1&diagnostics=1`: esfera de contato a 2 m do spawn. Caminhe com W para empurrá-la; após reiniciar/retomar, a esfera volta ao ponto de teste.
- Sem `physics=rapier`: comportamento padrão anterior, sem carregar o solver nem a esfera.

A suíte de host verifica a câmera real PlayCanvas sobre um degrau Rapier e que V não reseta a cápsula. A integração de teste visual usa as duas seeds reais. O harness de navegador Windows opcional conduz a esfera via entrada pública; não alegamos execução gráfica na nuvem.
