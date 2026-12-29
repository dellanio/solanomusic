# SM-05 · O que muda ao trocar de tonalidade

O ponto de partida é a [seção de instrumentos](../../tools/documentacao/conteudo.txt) e o caso M08 do [plano](../solanomusic-plano.md). Abra uma cópia da obra e anote a revisão atual.

| Operação | Conferência |
| --- | --- |
| Vista escrita ou real | Na [obra F02](../../tests/fixtures/ensemble.json), o clarinete exibe Ré4 escrito para o Dó4 real. Alterne a vista, confira a parte e volte à grade. A nota deve continuar em MIDI 60 e a revisão em 18. |
| Troca de instrumento | O perfil define a escrita do intérprete. Confira separadamente as opções para conservar o som ou a escrita e o aviso de extensão do novo instrumento. |
| Transpor | Abra a paleta com Ctrl ou ⌘ e K e escolha **Transpor**. Verifique a prévia antes de confirmar. Com dois semitons acima em toda a grade, o clarinete de F02 passa a soar em Ré4, MIDI 62, e fica escrito em Mi4, equivalente a 64. O golpe de bateria continua em 38. A revisão da obra passa a 19. |

## Roteiro de conferência

1. Selecione a parte de clarinete em uma obra de três compassos em Dó maior. Use uma nota real MIDI 60 com a cifra C/G em cada compasso. Escolha a parte atual e delimite apenas o segundo compasso.
2. Selecione Si bemol maior como destino, direção descendente e grafia com bemóis. Confira o intervalo de −2 semitons, a indicação de altura real de 60 para 58, a escrita de 62 para 60 e a cifra Bb/F. Cancele e verifique a obra original.
3. Repita e confirme. A armadura anterior deve voltar no terceiro compasso. Confira que as outras partes, sílabas, vozes, durações e os identificadores permanecem iguais. Um único comando **Desfazer** deve restaurar a edição inteira.
4. Em uma cópia para violão com a sexta corda solta em Mi2, escolha −1 semitom. O Ré sustenido resultante fica abaixo da afinação disponível. Verifique o aviso de extensão e o de TAB. Só permita uma digitação em branco se desejar manter essa altura sem posição. Alterar o intervalo deve invalidar a decisão anterior.
5. Repita com uma cifra de texto livre, um diagrama e um acorde de várias notas. Confira o texto original, o aviso de revisão da digitação e a exclusividade das cordas. Verifique também as opções de conservar cifras e armaduras.
6. Tente transpor apenas metade de uma ligadura de prolongamento entre compassos. Inclua as duas extremidades para prosseguir. Uma ligadura de expressão permite alturas diferentes.

## Contrato técnico

[O núcleo](../../src/core/transposition.ts) expõe `previewTransposition(project, options)` e `transposeMusic(project, options)`. Ambos verificam os limites do mesmo trecho. A prévia não grava dados. A confirmação valida a cópia completa, soma uma revisão e conserva o projeto original. `transposeProject(project, delta)` mantém a chamada de dois argumentos para transpor toda a grade.

| Opção | Efeito |
| --- | --- |
| `semitones` | Intervalo inteiro assinado de −24 a +24, exceto zero. As oitavas mantêm a grafia. |
| `target`, `direction` | Em lugar de semitons, escolha uma armadura de destino do mesmo modo da origem e `up`, `down` ou `nearest`. A menor distância sobe em caso de empate de seis semitons. Uma tônica enarmônica à de origem não muda a altura. Para mudar apenas de oitava, use semitons. |
| `partId`, `start`, `end` | A ausência de parte seleciona toda a grade. Os dois índices são inclusivos e começam em zero. Por padrão entram todos os compassos. O painel conta de 1 até o tamanho da grade, independentemente da numeração impressa. Entram todas as pautas e vozes de cada parte escolhida. |
| `keys`, `chords` | Ambas as opções vêm ativas. Confira a armadura vigente no início do trecho, as modulações internas e o retorno à armadura original na saída. As [cifras reconhecidas](../../src/core/harmony.ts) conservam qualidade, extensões e separador do baixo. O texto livre e o diagrama original permanecem disponíveis para revisão. Desmarcar a opção preserva os símbolos. |
| `spelling` | `auto` considera a armadura. `flat` e `sharp` exprimem preferências por bemóis e sustenidos. A armadura explícita de destino prevalece. A escrita limita as armaduras a sete acidentes. O modelo representa o acidente explícito da altura principal. As demais alturas do acorde e os ornamentos seguem a armadura. |
| `allowUnfingered` | Uma posição ausente impede confirmar até que a pessoa permita deixar as casas correspondentes em branco. O [painel](../../src/web/ensemble/Transpose.tsx) exige novo consentimento quando muda qualquer opção. O algoritmo conserva cordas quando possível e impede duas alturas simultâneas na mesma corda. |

A primeira parte selecionada com altura definida fornece a tonalidade real de referência. Todas as partes recebem o mesmo intervalo cromático. O núcleo pula perfis com percussão sem altura definida e reconhece também a bateria legada de F02. Os tímpanos têm altura definida. As notas e os ornamentos precisam caber em MIDI 0–127. A extensão do instrumento gera avisos à parte. A TAB e a pauta continuam vinculadas ao mesmo evento de áudio.

A prévia apresenta a primeira nota e a primeira cifra alterada, além dos totais do trecho e do primeiro caso de extensão ou TAB a revisar. Confira as outras vozes na partitura. Este comando seleciona compassos inteiros. Digitação confortável, enarmonia em contexto e adequação à tessitura real ainda pedem avaliação de quem toca.

## Evidência automatizada

O [primeiro ensaio](https://github.com/dellanio/solanomusic/actions/runs/52248415068/job/161573742926) reproduziu oito falhas pela falta da interface do núcleo e duas pela ausência da prévia na caixa legada.

Com a implementação, a [rodada seguinte](https://github.com/dellanio/solanomusic/actions/runs/52250267355/job/161579679175) passou nos oito casos de transposição e nas duas provas de navegador. A [rodada ampliada](https://github.com/dellanio/solanomusic/actions/runs/52250592021/job/161580710768) passou nos nove casos do núcleo, nas duas provas de navegador e nas duas provas de letra e cifra. O exame automatizado do painel em 360 px registrou 18 regras aprovadas, zero violações e contraste pendente de revisão manual. A execução global dessa rodada ficou com erro de leitura de diretório ao resolver um mapa de código-fonte no Vitest.

A [matriz do núcleo](../../tests/core/transposition.test.ts) organiza os tons por classe MIDI, independentemente da lista de quintas do produto. Compara 30 armaduras, 48 intervalos e três preferências de grafia em 4.320 casos. Para tônicas de altura diferente, confere outros 1.224 pares direcionados, incluindo a escolha do caminho mais curto. A [prova em navegador](../../tests/web/transpose.browser.test.ts) registra `build/qa/transpor-360.png` e verifica persistência, desfazer, acesso às opções, cancelamento de autorização anterior e aplicação de TAB parcial.

Para repetir na raiz do repositório, com Chrome disponível e Node.js 24, execute os comandos abaixo. Se necessário, defina `CHROME_PATH` para o executável do navegador.

```sh
npm ci --ignore-scripts --no-fund --no-audit
npx vitest run tests/core/pitch.test.ts tests/core/transposition.test.ts tests/core/harmony.test.ts tests/web/revision.test.ts
npm run build
npx vitest run tests/web/transpose.browser.test.ts tests/web/lyrics.browser.test.ts
```
