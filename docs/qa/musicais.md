# SM-63 · Regressões musicais M01 a M11

**SolanoMusic 0.3.0, 28 de dezembro de 2026.** A referência desta bateria é a revisão [10b78a66 do PR 8](https://github.com/dellanio/solanomusic/commit/10b78a66b2e8aaca7ee162e777680b7cdb36638b). Cada linha corresponde a um caso do [anexo de regressões obrigatórias](../solanomusic-plano.md#anexo--regressões-obrigatórias). A coluna central identifica provas anteriores nessa revisão. A última descreve a nova verificação de ponta a ponta.

## Quadro de cobertura

| Caso | Provas existentes na base | Percurso verificado |
| --- | --- | --- |
| M01 · terceiro tempo | [Inserção](../../tests/core/insert.test.ts), [editor](../../tests/web/editor.browser.test.ts) | Em 4/4, clicar no tempo três produz pausa de mínima, semínima e pausa de semínima. Um único desfazer recupera o projeto vazio, incluindo as outras vozes. |
| M02 · anacruse | [Anacruse](../../tests/core/pickup.test.ts), [criação](../../tests/web/new-score.browser.test.ts) | Antepor 1/16 a dois compassos já tocáveis mantém os dois compassos e a fórmula 4/4. Os ataques ficam a 0,25 e 4,25 semínimas do início no MIDI. A observação no evento de impressão do Chromium confere os dois algarismos 4 na prova enviada ao PDF. |
| M03 · pausa oculta | [Apagar e reexibir](../../tests/core/insert.test.ts), [seleção de vozes](../../tests/web/range.browser.test.ts) | Selecionar a cabeça da voz 2 e usar Delete três vezes. A nota vira pausa, some e reaparece com o mesmo identificador. A duração, a primeira voz e o ataque restante no arquivo são conferidos. |
| M04 · ligaduras | [Vínculos](../../tests/core/ties.test.ts), [barra de compasso](../../tests/web/overbar.browser.test.ts) | Ligar o quarto tempo ao primeiro tempo seguinte. Após reabrir, o prolongamento emite um ataque. A troca pela expressão gera dois, nos tempos originais. A prova também compara os instantes de soltura nas mensagens MIDI. |
| M05 · recorte de tercina | [Tercina](../../tests/core/region.test.ts), [janela de cópia](../../tests/core/selection-region.test.ts), [região no editor](../../tests/web/region.browser.test.ts) | Recortar duas das três notas bloqueia a cópia até escolher o tratamento. A prévia sem agrupamento exige confirmação. Copiar todo o segundo tempo da flauta para o clarinete mantém 3 para 2, alturas reais, vozes vizinhas e os compassos externos. A leitura do MXL volta a produzir os seis ataques esperados. |
| M06 · parte e grade | [Diagramação](../../tests/layout/part.test.ts), [conjunto](../../tests/web/ensemble.browser.test.ts) | Editar a nota na parte do clarinete, mover a quebra do compasso 2 para o 3 e restaurar o layout. A grade fica com uma página. A nota corrigida permanece na grade, na parte reaberta e no MIDI. |
| M07 · afinação e TAB | [Digitação](../../tests/web/tab.test.ts), [desenho da TAB](../../tests/web/tab.browser.test.ts), [ordens](../../tests/web/courses.browser.test.ts) | Com a sexta corda visível, tentar uma afinação impossível e conferir a localização. Baixar de 40 para 38 preserva o som 43 e muda a casa de 3 para 5. Voltar a 40 mantendo a casa 5 passa o som a 45. Cada exportação tem um só ataque. |
| M08 · transposição | [Alturas](../../tests/core/pitch.test.ts), [vistas](../../tests/web/rhythm.browser.test.ts), [MIDI](../../tests/web/playback.test.ts) | Na grade com clarinete, conferir o anúncio de Ré4 escrito e Dó4 real, alternar a vista duas vezes e medir a posição da cabeça. Baixar um MIDI em cada estado. Os três conservam a nota 60 e a revisão inicial. |
| M09 · percussão | [Mapa](../../tests/core/instruments/kit.test.ts), [prévia](../../tests/web/percussion.browser.test.ts) | Dois golpes de chimbal na linha 5 usam as cabeças X e CX. Editar o som de abertura para 54, reabrir, conferir a mesma linha e observar as frequências dos osciladores durante a prévia. A obra permanece intacta. O MIDI traz as chaves 42 e 54 no canal 10. |
| M10 · casas e Coda | [Rota](../../tests/core/play/route.test.ts), [aviso na mixagem](../../tests/web/route-tempo.browser.test.ts) | Duas casas e D.S. al Coda produzem a sequência 1 → 2 → 3 → 2 → 4 → 5 → 6 → 7 → 5 → 6 → 8 no painel, no MIDI e nas frequências medidas no áudio sintetizado. Tirar a Coda interrompe a leitura ambígua e o aviso leva ao compasso 6. |
| M11 · parte coral | [Estrofes](../../tests/core/lyrics.test.ts), [colagem](../../tests/core/lyrics-paste.test.ts), [letra na pauta](../../tests/web/lyrics.browser.test.ts) | Aplicar duas estrofes à voz 2, inserir uma quebra de página e reabrir. Conferir as oito notas originais e as 12 sílabas visíveis com seus quatro hifens e quatro melismas. A primeira voz fica intacta. Comparar as caixas do texto e a posição de cada sílaba e melisma com a nota correspondente no SVG antes e depois da quebra. |

## Como repetir

Use o ambiente de testes com Node e Chromium do projeto. Todos os exemplos são sintéticos. A suíte [no editor](../../tests/web/regressoes-escrita.browser.test.ts) carrega o HTML compilado em uma origem interceptada localmente, com a rede do navegador desligada. Ela lê os arquivos MIDI baixados com um [leitor de eventos SMF](../../tests/core/play/sample.ts), separado do exportador. A suíte [de arquivos](../../tests/acceptance/musicais.test.ts) percorre a compactação e reabertura de projetos nativos, o intercâmbio, o renderizador de áudio e as saídas MIDI.

```sh
npm run build
npx vitest run tests/acceptance/musicais.test.ts
npx vitest run --maxWorkers=2 --hookTimeout=35000 tests/web/regressoes-escrita.browser.test.ts
```

## Registro dos ensaios

Na [primeira rodada do editor](https://github.com/dellanio/solanomusic/actions/runs/52285633891/job/161696331696), M01 e M03 a M06 passaram. M02 verificou a posição dos ataques e encontrou duas indicações de 4/4 no condutor MIDI. A segunda reafirma a fórmula no primeiro tempo forte após a anacruse, comportamento previsto no [exportador](../../src/core/play/midi.ts). A prova corrigida exige ambas as indicações nos instantes exatos.

Na [rodada com os onze casos](https://github.com/dellanio/solanomusic/actions/runs/52286912901/job/161700555793), revisão `b308b203a6e5142e3d378ee008f9603ec4b87a24`, os onze passaram em 35,9 s. A mesma rodada registrou 661 testes aprovados na etapa principal, 84 no navegador e sucesso nos ensaios de layout e referência.

A [primeira rodada com reabertura dos arquivos](https://github.com/dellanio/solanomusic/actions/runs/52287656755/job/161703081409) passou em cinco dos seis percursos adicionais. Em M10, retirar a Coda gerou a mensagem esperada no compasso 6. A prova esperava uma rejeição assíncrona, mas o [renderizador](../../src/workers/audio/render.ts) valida a rota imediatamente, antes de entregar o gerador de amostras. A correção passou a exigir o erro síncrono e acrescentou uma conferência independente da ordem das frequências.

Na [verificação conjunta](https://github.com/dellanio/solanomusic/actions/runs/52288968172/job/161707477110), revisão `5b4870d332f055d9b9e2aa3215d3e71313a87cd2`, os **11 percursos do editor** passaram em 44,0 s e os **6 percursos de arquivo** em 269 ms. As verificações adicionais incluíram o evento real de impressão, o alinhamento das sílabas e dos melismas com as cabeças das notas e a ordem das alturas medidas no áudio. O conjunto da rodada teve 667 testes aprovados na etapa principal e 84 no navegador. Também passaram os ensaios de layout, referência e emuladores. Os tempos são os deste executor e variam conforme a carga.

### Como interpretar os resultados

- O caso M02 confere a fórmula da partitura no SVG da prova e a quantidade de páginas do PDF do navegador. A verificação do desenho no papel continua com a equipe de impressão.
- Em M08, a prova desta bateria usa uma grade com clarinete e flauta. A verificação da alternância em obra com apenas um instrumento transpositor pertence à frente de acessibilidade.
- M09 observa a frequência solicitada aos osciladores do navegador. M10 percorre todos os blocos PCM em modo leve e conta os ciclos de uma onda senoidal durante 0,5 s dentro de cada ataque conhecido. Essa medição compara o som gerado à ordem esperada mesmo se o arquivo MIDI estiver correto.
- M11 usa uma pauta vocal com duas vozes, duas estrofes na segunda voz e uma quebra de página entre os dois compassos. A volta de MXL também confere os hifens e os prolongamentos.
- Os casos foram executados em integração contínua com dados de teste. Ainda cabem a repetição em homologação, a avaliação por músicos e o registro do aceite na [decisão do piloto](decisao.md). Esta bateria não altera o estado de liberação de P0.
