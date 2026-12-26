# Comparar Sofia e Travessia na Selva Escura — Windows

O script mede o jogo em um Chromium real instalado no computador, não o
runner de CI. A cena de referência é **Travessia `f23870a9f83d2107ed4bb6ed3014bb8753ae3375`,
árvore Git `93ac049d7f614efd02f914067018a72319b0cbe2`, seed 234890**, dificuldade
Peregrino, dom Brasa, primeira pessoa.

## Preparação (PowerShell do Windows, não WSL)

Abra o PowerShell na pasta do repositório Sofia atualizado, com Node e Git
instalados. A sua versão de Node deve atender ao `package.json` do repositório.

```powershell
# 1. Preparar Sofia, sem deploy
npm ci
npm run build

# 2. Cópia isolada de Travessia. Substitua pelo caminho do repo existente.
$legacy = Join-Path $env:TEMP ("travessia-bench-" + [guid]::NewGuid().ToString("N"))
git clone --no-hardlinks "C:\caminho\Travessia" $legacy
git -C $legacy checkout --detach f23870a9f83d2107ed4bb6ed3014bb8753ae3375
Push-Location $legacy
npm ci
node tools/build.mjs --test divina-comedia
Pop-Location

# 3. Rodar a comparação no navegador instalado
node games/divina-comedia/tools/benchmark-engines.mjs --legacy-root $legacy --runs 3
```

A etapa 2 **não altera o repositório Travessia original**. Se a cópia local
não contém o commit de referência, clone o repositório autorizado do GitHub
diretamente para o mesmo diretório temporário em vez de alterar o original.
O build `--test` expõe as observações de estado e renderer que já existem
em Travessia; não muda a campanha. Não execute os testes de CI.

O script procura Chrome/Edge instalado no Windows. Se a localização for
diferente, acrescente
`--chrome "C:\Program Files\Google\Chrome\Application\chrome.exe"`
ou o caminho real do Edge. É possível conferir caminhos, SHA/árvore e
artefatos sem iniciar o navegador:

```powershell
node games/divina-comedia/tools/benchmark-engines.mjs --legacy-root $legacy --dry-run
```

Isso só verifica a preparação; não mede desempenho. Não use o Chrome do WSL
para decidir sobre performance gráfica do Windows. Durante os testes, deixe a
janela nova em primeiro plano, não interaja com ela e feche aplicações pesadas
de GPU. O script usa um perfil temporário, não sua sessão de navegação ou seu
save. O navegador é fechado ao final. Não há upload, publicação ou acesso a
servidor externo; ambos os builds são servidos apenas em loopback.

## Configuração e o que se observa

Padrão: **WebGL2 em ambos**, 1280×720 CSS, DPR 1, Travessia qualidade 1 e
Sofia perfil full. O estado e o tamanho real do drawing buffer são registrados.
Em computadores em que Travessia reduz a resolução adaptativamente, o
resultado não é elegível para comparação na mesma resolução. Uma alternativa
menos exigente é:

```powershell
node games/divina-comedia/tools/benchmark-engines.mjs --legacy-root $legacy --runs 3 --profile low
```

Essa configuração inicia os dois jogos em 960×540, Travessia qualidade 0 /
Sofia low. Essas opções são os presets reais de cada engine, **não equivalência
de shaders, iluminação, sombras, pós-processamento ou qualidade de imagem**.
Uma rodada opcional com `--sofia-backend auto` permite observar o WebGPU do
Sofia, mas nunca calcula vantagem relativa sobre WebGL2 do Travessia.

Cada repetição alterna a ordem dos motores, abre um contexto novo, começa com
a mesma seed e dom, remove menu/cutscene e estabiliza antes de medir:

1. **Spawn** — câmera parada por 4,5 s na entrada original. As ondas de
   inimigos podem começar nesse intervalo; registramos a quantidade observada.
2. **Aproximação** — movimento W e setas, mirando as coordenadas reais do
   primeiro farol; medição durante a caminhada, sem escrever posição/yaw.
3. **Combate** — E no farol pela interação real, aguarda inimigos, equipa
   Brasa pelo slot 2 e executa cliques/pequenos passos laterais por ~7 s.
   Exige inimigos ativos e consumo observado de mana. Não é uma gravação
   determinística de todos os golpes, nem promete dano ou inimigos idênticos.

Nenhuma vida/progresso/inimigo/posição é forçado. Seed e perfil inicial são
definidos exclusivamente no armazenamento temporário do benchmark de
Travessia; Sofia usa o mapa canônico e menu real. Se uma etapa falhar ou o
jogo deixar o modo play, o relatório preserva o que aconteceu e assinala a
etapa inválida. Todas as janelas precisam estar visíveis e com foco. O áudio
é silenciado na saída do navegador, mas o processamento nativo permanece.

## Ler o resultado

O script grava `benchmark-selva-<data>.json` no diretório atual, ou no
caminho escolhido por `--output`. Inclui:

- SHA/árvore Git limpa, hash SHA-256 dos HTMLs de entrada e tamanho, GPU/driver
  informado pelo contexto WebGL, SO, CPU e RAM; não é atestação criptográfica
  do pipeline de build. A engine Sofia Vite possui arquivos adicionais além
  do HTML; o relatório registra SHA-256 de cada arquivo do dist Sofia e um digest do manifesto completo, inclusive assets públicos não-hashed.
- Todos os intervalos de `requestAnimationFrame` observados nas etapas:
  FPS mediano = 1000 / mediana do intervalo, FPS médio efetivo, p95/p99,
  pior frame e quantidade >33,33 ms. São intervalos do navegador, não uma
  medição garantida de tempo de GPU ou apresentação do monitor.
- Resolução real, configurações, estado da missão/vida/mana, contagem de
  inimigos e métricas nativas quando disponibilizadas, amostradas a cada 250 ms.
  Ausentes ficam `null`: não estimamos VRAM/triângulos a partir de assets.
- Three.js `renderer.info` pode refletir somente o último passe (por exemplo,
  overlay), enquanto PlayCanvas `app.stats` usa totais próprios do frame.
  Draw calls, primitivas/triângulos e memória nativa são portanto separados;
  **não** se calcula razão com esses contadores. A memória JS é uma métrica
  aproximada do Chromium e não representa a VRAM.
- Resumo por motor e por etapa, mediana dos resultados de cada rodada.
  A razão relativa de FPS mediano e p95 só é calculada nas duplas elegíveis
  (mesmo WebGL2, renderer de hardware identificado, mesmo buffer real,
  foco/visibilidade, seed, câmera, etapa confirmada e sem erros). Se
  `eligibleSameResolutionPairs=0`, os dois números individuais não provam
  vantagem em condições de resolução/backend iguais.

**Veredito correto:** uma diferença observada no custo da cena/jogo entregue,
não uma garantia de superioridade universal da engine. A leitura visual de
qualidade ao lado da mesma seed, além de render e FPS, permanece necessária.
Não existe resultado de GPU medido no código deste harness. Os testes locais
da matemática com amostras sintéticas não representam desempenho real.
