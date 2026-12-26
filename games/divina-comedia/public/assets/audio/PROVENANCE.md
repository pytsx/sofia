# Áudio original da Selva Escura

Arquivos MP3 copiados byte por byte do projeto do mesmo autor,
[Travessia f23870a9](https://github.com/pytsx/Travessia/tree/f23870a9f83d2107ed4bb6ed3014bb8753ae3375/games/divina-comedia/assets).
Árvore fonte 93ac049d7f614efd02f914067018a72319b0cbe2. README fonte declara
as trilhas/efeitos/dublagem produzidos para o próprio projeto. Não se atribui
licença CC0 a esses arquivos nem se amplia autorização a outras obras.

| Arquivo | SHA-256 | Duração aproximada |
|---|---|---:|
| eco.mp3 | cb0cce2ef0b5df3aa31d20af594b9fd245a742c4ff3ce06d06d9684f872fc332 | 46.027755 |
| efeitos.mp3 | 8e316eff3d1e296956226b43b8553ff2914ef133139220c6004d3d65ad34cc9d | 24.048000 |
| tema.mp3 | db391f94173bb11dd4aaac88c4a412402d48467b874e3a98c6613c6e6b7d8fde | 64.026122 |
| beatriz.mp3 | d5579667c58957839f4fea0ce58abddc8d7ab514b98121ed2ac00aaa50402f30 | 60.048000 |
| virgilio.mp3 | f8c51432d6a5c3d0999d57cd3f41832f1729a20e2d9fe6176984ce678e1ba262 | 85.068000 |

Offsets dos efeitos: src/audio.js. Falas: src/falas.js. Apenas cues da Selva
são acessíveis ao produto. A reprodução usa entidades/componentes SoundSlot,
áudio posicional onde há localização real, transição temática e de combate,
volume/mudo e pausa. Sem TTS neural, novas músicas, reprodução de falas
não correspondentes, API ou serviço remoto. Capítulos futuros e controle de
volume na UI não fazem parte deste módulo isolado.

A cena de saída original do canto I usa apenas b6 (Beatriz, 35s–39s): main.js cinema(exit) seleciona b6 para todos os índices exceto 4. Os outros trechos de beatriz.mp3 não são acessíveis por este canto. A linha dinâmica nunca é sintetizada; exibe-se sua legenda exata, mesmo se o decodificador ou a saída de áudio estiver indisponível.
