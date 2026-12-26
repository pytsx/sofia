# Virgílio: traje original

Asset separado, pendente de aprovação visual antes de substituir o guia.
Conversão offline do código de figurino e modelos do projeto autorizado Travessia
f23870a9f83d2107ed4bb6ed3014bb8753ae3375, árvore
93ac049d7f614efd02f914067018a72319b0cbe2. O conversor usa somente partes
de geometria de personagens.js, corpo.js, arte.js, engine/src/humans.js
e os dados compactados humano-m.gz, movimentos.gz e mocap.gz.
A malha, 65-bone rig, roupa skinned, cabeça, capuz, mãos, fivelas, botas,
halo e cajado são os originais. O cajado já acompanha o esqueleto, portanto
o host NÃO deve anexar virgil-staff.glb novamente. A capa preserva a forma
neutra original; sua simulação dinâmica em tempo real não foi portada.
A imagem do rosto vem do modelo corporal nativo, não de geração de imagem.
O material Phong original foi aproximado em PBR com atlas original,
sem portar shaders, bloom ou lógica antiga; texturas incorporadas no GLB.

Crédito: corpo Quaternius Universal Base Characters CC0 (VIRGIL-Quaternius.txt),
Idle/Talk/Cast animados a partir de Universal Animation Library CC0,
Walk/Run a partir de CMU mocap já convertido no projeto (VIRGIL-CMU.txt).
VIRGIL-MediaPipe.txt preserva a atribuição histórica sem afirmar que este
GLB usa o modelo de malha facial MediaPipe; a face aqui usa a malha
Quaternius e acessórios esculpidos pelo figurino original.
Licenças e fontes das texturas originais: PROVENANCE.md e LEGACY-POLYHAVEN-
ATTRIBUTION.txt, conversor offline utiliza Three sob MIT, runtime PlayCanvas
não importa o código do jogo/engine anterior.

Clipes Idle/Walk/Run/Talk/Cast do mesmo rig, preservados, não derivados do
manequim KinemIQ. Forward +Z, Y para cima. Escala 1m por unidade.
Amostras originais comprimidas preservadas em glTF, sem nova captura.
Recriação: node tools/assets/prepare-legacy-virgil.mjs <checkout> <output>.
Duas extrações idênticas; virgil-manifest.json registra hash e contagens.
