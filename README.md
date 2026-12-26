# Sofia — engine de jogos

Sofia é uma nova engine de alto nível em JavaScript, construída do zero sobre
**PlayCanvas 2.25.0**, com runtime próprio, sem reutilizar o renderer da Travessia. A base madura cuida de
renderização, materiais, luzes, sombras, entidades, skinning e animação; Sofia
introduz uma composição própria para o ciclo de vida, simulação e controle de
jogos. O primeiro e único projeto demonstrador é **A Divina Comédia — Selva
Escura**, uma fatia vertical jogável inspirada no texto de domínio público.

## Rodar no computador

Instale Node.js **22.23.2 ou superior** (testado com Node 24.24.0).
No PowerShell, dentro da pasta do projeto:

```powershell
git clone https://github.com/pytsx/sofia.git
cd sofia
npm ci
npm run dev
```

Abra o endereço local que o Vite exibir (normalmente
`http://localhost:5173`). Não é preciso uma conta PlayCanvas, serviço externo,
CDN em runtime nem CI. Para o bundle local: `npm run build`, depois
`npm run preview`.

| Controle | Ação |
|---|---|
| W/A/S/D | Caminhar, padrão em primeira pessoa |
| Shift | Correr |
| Clique na tela + mouse | Olhar em primeira pessoa; Esc libera o mouse |
| Setas ou arrastar | Alternativa de olhar sem captura do mouse |
| V | Alternar primeira / terceira pessoa, preservando direção |
| Roda do mouse (terceira pessoa) | Zoom |
| Espaço | Saltar |
| E | Interagir com farol, guia, estrela ou saída |
| 1–9 / roda | Selecionar espada ou dom disponível |
| Clique / botão direito | Atacar / guarda ou carregar dom |
| C ou Ctrl esquerdo | Esquiva |
| Esc ou P | Pausar |
| U | Dons |
| Tab / M | Carta topográfica / atlas |
| F2 | Configurações de áudio |
| E, perto da ruína | Examinar o objetivo (somente protótipo `?world=layered`) |

O mapa padrão agora é o mapa original Selva Escura da Travessia (seed 234890), convertido para cena nativa PlayCanvas. A campanha inclui as três escolhas iniciais, os faróis, ondas, recursos, guardião, chegada à saída, HUD e checkpoint local. Os testes de regra e travessia não constituem, por si sós, homologação visual do navegador. A viagem protótipo com ruína e descida física continua acessível em `?world=layered`.

A variante técnica verificada da mesma Selva, seed 234891, pode ser aberta com `?seed=234891`, usando um checkpoint local separado. Ambas preservam perfis nomeados e a opção Continuar; iniciar outra campanha só substitui o checkpoint do mesmo nome após confirmação. Apenas as duas seeds publicadas são suportadas; não há geração arbitrária ou modo livre nesta versão.

O modo normal tenta WebGPU via PlayCanvas e usa WebGL 2 como alternativa.
Se houver problema com o driver, adicione `?backend=webgl2` ao endereço.
Para menor carga gráfica, use `?quality=low` (resolução da sombra e pixel ratio
reduzidos; mesma cena). Combine com `&backend=webgl2`, se necessário. O modo opcional `?diagnostics=1` exibe FPS, tempo de frame, p95 recente, CPU update, draw calls e primitivas medidos pelo PlayCanvas no computador do jogador; não equivale a benchmark de GPU.

### Física experimental (Selva)

Após atualizar o repositório, execute `npm ci` (nova dependência fixada).
A campanha normal mantém seu controlador cinemático anterior. Para testar
Rapier 0.19.3 real, abra `http://localhost:5173/?physics=rapier&diagnostics=1`.
Para uma prova visual imediata, acrescente `&physics-demo=1`: há **uma esfera
laranja de teste**, a dois metros em frente ao nascimento. Comece/retome a
campanha, caminhe com W e empurre-a; o corpo cai, recebe contato nativo e
move a entidade renderizada pelo PlayCanvas. Não é objeto da história, não
altera objetivos e não aparece sem essa opção. Os diagnósticos mostram o
backend/posição física; alternar V não reinicia o corpo.

A ponte original continua atravessável (seed 234890, z≈16). Com diagnóstico,
procure a rocha original baixa em x≈50,68, z≈2,40: o controlador passa
sobre ela com contato/suporte físico, não atravessa o interior. A segunda
seed tem três pedras baixas também verificadas. NPCs e regras de combate
continuam na implementação existente; não é conversão integral da física.
Mais detalhes e prova comparativa em [piloto físico](games/divina-comedia/docs/physics-pilot.md).

### Piloto de pose compartilhada (1ª e 3ª pessoa)

A versão visual padrão permanece a já testada. Experimente o peregrino
original completo em `http://localhost:5173/?rig=shared&diagnostics=1`.
O corpo e o recorte ocular são duas representações renderizadas do mesmo
rig original de 65 juntas, com 11 clipes nativos e uma única avaliação de
animação no corpo. A espada usa o mesmo socket original em ambas; V
não reinicia golpe, guarda, magia ou fase de movimento. A projeção de
primeira pessoa usa o socket dos olhos animados e lentes próprias, sem
alterar as juntas para simular o gesto. Use `?rig=legacy` (padrão) para
voltar à versão anterior ou `?arms=guard` para o fallback de guarda.

O piloto é experimental: a mão ou a lâmina podem sair do campo de visão
em certas fases da marcha/golpe, conforme as poses naturais do corpo.
As prévias Blender e a equivalência nativa não constituem homologação
visual no PlayCanvas interativo. O piloto não muda dano, tempo de
impacto, regras, mapa, save ou física selecionada. Pode combinar
`?rig=shared&physics=rapier&diagnostics=1` caso deseje testar ambos.

## Arquitetura

- `packages/engine` — runtime Sofia, ciclo de vida e atualização fixa a 60 Hz,
  integração com PlayCanvas, câmera em primeira/terceira pessoa e locomoção cinemática reutilizáveis;
  importação do container GLB e blending nativo de animações.
- `games/divina-comedia` — regras do jogo, cenário, recursos artísticos,
  interface e interações. O pacote nunca se torna uma dependência do motor.
- `@sofia/engine/playcanvas` — acesso explícito à API nativa. Não duplicamos
  a implementação do renderer, sistema de materiais, rig ou animação.
- `package-lock.json` — versões reproduzíveis: PlayCanvas 2.25.0, Vite 8.4.6.

No protótipo alternativo (`?world=layered`), a **Selva Escura** e o **Limiar da Descida** formam um único mapa físico: a caminhada
passa pelas ruínas, desce uma passagem de pedra até o piso inferior (mais de 10 m
abaixo) e permite voltar pelo mesmo caminho. Não há portal, teleporte, tela de
carregamento ou combate obrigatório. Examinar com E só muda a narrativa.

A cena tem iluminação direcional e sombra nativas, neblina, materiais PBR com
mapas internos de normal/difusão, terreno e vegetação procedural originais,
ruína com objetivo, e o humanoide anatômico KinemIQ/Quaternius CC0, com
66 juntas nativas e ciclos reais de repouso, caminhada e corrida. Não é um
modelo fotorrealista ou uma cópia de personagem comercial.
A visão padrão é pelos olhos do viajante; a malha do corpo fica apenas no
conjunto de sombras do PlayCanvas até alternar com V. Os antebraços e mãos
originais do mesmo rig são visíveis em uma câmera de primeiro plano com
pose Guard de fonte CC0, sem geometria artificial nem mãos estáticas
desconectadas de uma pose. A camada própria mantém a profundidade do mundo
separada, sem duplicar a sombra do corpo. A câmera de inspeção respeita os
obstáculos já declarados.

A locomoção usa a referência de velocidade da Divina Comédia original:
4,75 m/s em movimento normal e 7,35 m/s com Shift, em vez dos antigos
2,3/4,8 m/s desta primeira implementação Sofia. Aceleração em curva e
frenagem usa resposta vetorial, com subpassos de colisão. O ciclo de
corrida nativo é ajustado à velocidade real; o Walk é usado na transição
lenta. A Selva canônica é o recorte inicial de migração; os demais sete reinos ainda não estão implementados. O guia usa a geometria, rosto, capuz, túnica, halo e cajado originais
da Travessia, convertidos offline com o rig Quaternius e cinco clipes.
As feras mantêm a geometria original convertida e suas animações de
repouso/caminhada/ataque no AnimComponent. Os braços de primeira pessoa usam o rig e as braçadeiras 3D originais do jogo, com os gestos originais gravados em clipes nativos e enquadramento separado para corrida. O corpo de terceira pessoa usa seus próprios clipes de ataque, bloqueio e magia; os eventos, efeitos e áudio permanecem ligados ao instante real das regras. Para comparação, o parâmetro ?arms=guard mantém a pose de guarda da revisão anterior.
A ambientação usa céu cubemap derivado do panorama autoral, iluminação e
chuva nativas, materiais PBR e água animada; os sons são os arquivos
originais autorizados (tema, combate, efeitos e vozes de Virgílio e Beatriz). Abertura e saída apresentam falas originais com legendas independentes do áudio e opção Pular cena. E próximo de Virgílio abre as cinco perguntas originais baseadas nos contadores observados do peregrino. A corrente do rio original atua mesmo sem entrada do jogador, respeitando colisões. F2 regula áudio.
O resultado gráfico e FPS ainda precisam da execução no computador
do jogador; os testes headless verificam contratos, não qualidade visual.

## Validação local e limites desta versão

```powershell
npm test
npm run build
```

O harness opcional de comparação de desempenho está descrito em [benchmark Selva](games/divina-comedia/docs/benchmark-selva.md). Nenhum FPS foi estimado sem executar no hardware alvo.

Os testes exercitam uma descida e subida completas (mesma movimentação e
colisão do jogo, passos fixos, sem teleporte), o AppBase/NullGraphicsDevice reais, a
geometria e as texturas da floresta, a licença/hash do GLB original e o
AnimComponent nativo (poses dos ossos mudam). O teste headless usa texturas
1x1 apenas para verificar o rig, sem alegar renderização.

Teste gráfico opcional, executado **localmente** após o build:
instale o Chromium do Playwright (`npx playwright-core install chromium`) ou
informe `$env:CHROME_BIN` com o caminho do seu Chromium/Chrome/Edge, então rode
`npm run test:browser`. O teste usa o bundle efetivo, comprova entrada/câmera,
animação, alternância de braços/visão e ausência de pedidos HTTP externos.

Nesta entrega, a renderização interativa e a comparação visual/FPS na GPU
do usuário ainda precisam de homologação. A floresta tem geometria agrupada
em 25 zonas de culling; a contagem total da cena não é a contagem renderizada
nem uma promessa de FPS. A movimentação é cinemática, com obstáculos do jogo;
não há rigid bodies ou streaming geral de mundos. Colisões cinemáticas, áudio e combate estão implementados no recorte Selva, com limites documentados nas provas. Não há CI nem hospedagem externa.

## Proveniência

- [PlayCanvas Engine 2.25.0 (MIT)](https://github.com/playcanvas/engine/releases/tag/v2.25.0),
  licença em [licenses/PlayCanvas-MIT.txt](licenses/PlayCanvas-MIT.txt).
- [Humanoide e antebraços KinemIQ/Quaternius, CC0](games/divina-comedia/public/assets/characters/HUMANOID-PROVENANCE.md):
  GLBs derivados deterministicamente, licença, fonte e SHA-256.
- [Mapas de materiais Poly Haven, CC0](games/divina-comedia/assets/forest/README.md),
  com manifesto de bytes e SHA-256.
- Ativos próprios e dados de referência da Travessia estão identificados nos manifestos de proveniência; não há renderer ou engine Travessia no runtime Sofia.

Referências técnicas oficiais: [PlayCanvas standalone](https://developer.playcanvas.com/user-manual/engine/standalone/)
e [PlayCanvas em Node.js](https://developer.playcanvas.com/user-manual/engine/running-in-node/).
