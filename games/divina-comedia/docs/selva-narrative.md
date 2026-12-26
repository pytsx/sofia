# Narrativa da Selva Escura: fronteiras e evidências

A referência é Travessia commit f23870a9f83d2107ed4bb6ed3014bb8753ae3375,
tree 93ac049d7f614efd02f914067018a72319b0cbe2. Não importar a engine anterior
para o runtime Sofia.

| Recurso | Fonte original e adaptação |
|---|---|
| Abertura | mundo.js região 0 scene v0/v1; main.js cinema/updateFilm, cada cue dura 5,05 / 6 s. |
| Saída | jogo.js use(exit) envia finish; main.js cinema(exit) escolhe b6 exceto capítulo índice4, portanto Selva usa b6 de Beatriz, duração 4 s. |
| Conversar com Virgílio | jogo.js use(friend) coloca modo talk; memoria.js dialogue abre 5 perguntas e respostas baseadas em nome, mortes, golpes, feitiços, sombras, aliados e estrela. Nenhuma escolha moral no canto I. O primeiro conjunto de choices pertence a capítulo índice1. |
| Faróis | provas.js Trial.complete emite texto 0/1/2; mesmas linhas do original, sem voz dinâmica sintetizada. |
| Guardião | guardioes.js fases de Fome da Loba, Duel.enter força fala; preservadas. |
| Estrela | mundo.js título O primeiro passo e dica; jogo.js use(star) emite memória, +4 HP máximo, +1 memória. |
| Narração reativa | jogo.js say limita 7s normal/5,4s forçada; início play 0,22s emite chegada; v11 no windup corpo a corpo esquerdo, v12 aparo perfeito, v13 cura real de Virgílio. v14/v15/v16 têm gravação mas não são disparadores de campanha Selva nessa fonte: não inventar um. |
| Contadores | jogo.js swingSword, damage, hurt / dons.js castGift apenas ações de fato aceitas; vitória por guia é assist, outras são kill; morte persistida uma vez. Sem editor livre de estatística. |
| Persistência | Checkpoint v1 antigo sem stats é reconhecido com zeros, nunca reconstruir progresso de contagem que não foi armazenado. Stats presentes devem ter seis chaves exatas, inteiro seguro não-negativo. Nome sanitizado conforme memória original. |

A simulação congela tempo/movimento em talk e valida as cinco opções por ID,
sem mudar progresso, decisões ou recompensa. A interface e relógio de cenas
ficam no host, que controla pausa, avanço e skip independentes do decodificador.
MP3 de Beatriz copiado byte a byte do arquivo próprio e limitado ao cue b6.
Texto dinâmico continua disponível sem TTS, sem voz alheia e sem serviço remoto.

Verificação:
```sh
node games/divina-comedia/tools/verify-selva-narrative-reference.mjs <local-Travessia>
node --test games/divina-comedia/test/selva-narrative.test.js games/divina-comedia/test/selva-game.test.js games/divina-comedia/test/selva-audio.test.js games/divina-comedia/test/selva-native-campaign.test.js packages/engine/test/audio.test.js
```
4.761 comparações de texto/metadados contra o código fonte exato, incluindo
432 combinações de perfil; as seis rotas nativas (duas seeds, três dons)
continuam usando combate, movimento, mapa e resultados reais. A reprodução
audível em navegador e jornada modal/cinemática de usuário são provas do host,
não inferidas desses testes headless.
