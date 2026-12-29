# SM-18 · Estrofes e entradas de referência no coro

## Preparação da parte

Em **Nova partitura**, escolha o coro a quatro vozes ou o SATB em duas pautas. Na voz de origem, selecione a entrada e procure **Letra** com Ctrl+K. O espaço avança uma palavra, o hífen separa sílabas, o til marca elisão e o sublinhado prolonga a sílaba. Antes de confirmar, confira o total de ataques, a estrofe, o idioma e os números de compasso impressos. Cada exercício tem seu próprio limite.

Em uma parte individual, abra **Página → Letras de referência** e marque a outra pauta, a voz e a estrofe. A abreviação de origem vem seguida de voz e estrofe. Por exemplo, **Sop. 1.1** identifica a primeira estrofe da primeira voz de soprano. A linha adicional acompanha o texto original. Ela aparece no editor da parte, na prova e no PDF. A grade, a execução e a impressão das outras partes continuam independentes. Para retirá-la, desmarque a opção e aplique novamente.

A obra completa guarda até 16 referências por parte no arquivo editável. A extração de um projeto que contém somente uma parte remove os vínculos a pautas ausentes. A referência não gera nota nem duplica uma linha na exportação do conteúdo musical. Ao editar as pausas agrupadas, confira se o compasso da entrada permanece separado.

## Provas

| Risco | Controle e observação |
| --- | --- |
| Sobrescrever a atividade seguinte | A [prova em 360 px](../../tests/web/lyric-exercises.browser.test.ts) começa no compasso 34. Três sílabas para dois ataques são recusadas sem gerar revisão. Duas sílabas preservam o texto e o espanhol do exercício seguinte. Um desfazer recupera o original. |
| Alterar outra voz | A [seleção na segunda pauta](../../tests/core/lyric-exercises.test.ts) usa a voz 2. O número impresso muda de 19 para 33. A mudança de idioma fica na atividade. O melisma precisa de uma sílaba na mesma atividade. |
| Perder uma entrada ao agrupar pausas | O [teste do plano de impressão](../../tests/layout/lyric-guides.test.ts) isola a referência de uma voz e estrofe 2. Compara o arquivo reaberto, a revisão congelada e os bytes MIDI antes e depois. |
| Misturar as letras ou interromper a extensão | O [ensaio em 1440 px](../../tests/web/lyric-guides.browser.test.ts) verifica o alinhamento de duas sílabas simultâneas, a permanência da letra própria e a quebra. A segunda prova prolonga somente a estrofe 1, inclusive na virada, sem continuar no exercício seguinte. |

Na primeira rodada, a distribuição atingia a próxima atividade e a prévia ignorava a renumeração. Antes do ajuste de diagramação, o traço do melisma aparecia apenas no início da linha seguinte. Após a correção, o traço anterior termina a até 8 unidades SVG do fim do sistema. A inspeção no Poppler conferiu a folha de contralto com a referência em duas linhas de música.

## Repetição

Com Node.js 24 e um Chromium compatível, execute na raiz do projeto. Use `CHROME_PATH` se necessário.

```sh
npm ci --ignore-scripts --no-fund --no-audit
npm run check
npm run build
npx vitest run --maxWorkers=2 --hookTimeout=35000 tests/layout/lyric-guides.test.ts tests/web/lyric-guides.browser.test.ts tests/web/lyric-exercises.browser.test.ts tests/core/lyric* tests/web/lyrics.browser.test.ts
pdftotext -layout build/qa/referencia-coro.pdf -
```

Em Chromium local 158.0.8127.0, os 19 casos dirigidos passaram. O [Actions](https://github.com/dellanio/solanomusic/actions/runs/52304449690) aprovou 680 testes gerais, 106 de navegador, quatro provas adicionais de desenho, referência e escala e três com emuladores. O [pacote temporário de provas](https://github.com/dellanio/solanomusic/actions/runs/52304449690/artifacts/18054106997) contém `estrofes-atividade-360.png`, `referencia-coro-1440.png` e o PDF de controle.

A amostra foi criada para o ensaio. Ainda é necessária conferência em papel com coralistas, em repertório autorizado com múltiplas estrofes. O idioma de uma estrofe é comum à voz no compasso. Uma mudança de idioma dentro dele exige revisão.
