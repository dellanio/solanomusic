# Compassos, regiões e transposição

## O que conferir no editor

Em **Página → Compassos**, renumere a partir da posição 2 com o número 42. A posição indica a coluna na grade, contada desde 1. O número impresso pode recomeçar inclusive em zero. Confira os IDs das barras antes e depois. Ao copiar a posição 2 para a 3, a prévia deve indicar **42 (posição 2)** e **43 (posição 3)**. A mesma distinção vale no painel de transposição e nos avisos de ligadura, de extensão e de tablatura.

Use uma semibreve com uma sílaba e Fine no segundo compasso. Divida em 1/2. A ordem passa de **1 → 42** a **1 → 42 → 43**. Uma ligadura prolonga o mesmo ataque, sem repetir a sílaba na continuação. Unir restaura a duração e a ordem. Desfazer e reabrir recupera as duas metades. Se a união fosse deslocar uma entrada ou saída de salto interna, a prévia explica o impedimento. A voz conserva seu nome quando só uma coluna o informou. Dois nomes diferentes exigem revisão.

Em **Página → Região**, copie a primeira metade de um 4/4 do clarinete em Si bemol para a flauta. Com som real, a altura MIDI 60 continua 60. Preservar escrita mostra MIDI 62 no destino. Selecione apenas notas e dinâmica para conferir a saída sem texto, cifra ou acento. Segno e casas permanecem na origem, com aviso. Colar uma articulação em ataques existentes mantém o programa MIDI e os saltos do destino. Substituir notas que carregam esses saltos requer antes preservar o sinal. A bateria antiga, identificada apenas por `kit`, também recebe a proteção contra colagem de golpes como alturas.

Em **Transpor**, tome uma folha com o primeiro exercício em Sol menor e o segundo sem armadura explícita. No segundo, escolha Ré bemol maior, direção ascendente e preferência por bemóis. A prévia deve indicar Dó maior de origem, um semitom e a cifra `C/G → Db/Ab`. Verifique o mesmo resultado ao aplicar. Transpor só o primeiro exercício deve deixar o segundo intacto. Se o recorte terminar no meio do exercício, a indicação seguinte retoma a tonalidade anterior.

## Prova reproduzível

Use Node.js 24 e um Chromium compatível. Defina `CHROME_PATH` com o caminho do executável se necessário. Execute na raiz do projeto, em Bash.

```sh
npm ci --ignore-scripts --no-fund --no-audit
npm run check
npx vitest run --maxWorkers=2 tests/core/{measures,measure-jumps,selection-region,transposition,transpose-exercises,pitch,harmony}.test.ts
npm run build
npx vitest run --maxWorkers=2 tests/web/{measures,region,transpose,regressoes-transpositor-solo,regressoes-escrita}.browser.test.ts
```

As [provas dos saltos](../../tests/core/measure-jumps.test.ts) comparam a sequência de compassos e os ataques do plano sonoro antes da divisão, após a divisão e depois da união. Exercitam sinais em outra pauta do piano e na quarta voz. As [provas de região](../../tests/core/selection-region.test.ts) incluem cópia entre vozes, quiálteras, camadas e cortes de ligadura. As [provas de tonalidade](../../tests/core/transpose-exercises.test.ts) comparam a referência com a paginação de folhas antigas e de exercícios com título. A [matriz de tons, direção e grafia](transposicao.md) complementa essa cobertura.

## Resultado local

Ambiente com Node.js 24.24.0 e Chromium 158.0.8127.0. Os dados são sintéticos. O navegador usa o HTML empacotado e uma origem HTTPS atendida pelo teste. A execução inclui toque em 360 px, prévias, revisões, desfazer e reabertura. Os ataques são conferidos por tempo e altura, sem avaliação auditiva.

No código de `644f7e12`, o comando geral de TypeScript e testes aprovou 815 casos. Os cinco que requerem emuladores de conta e banco ficaram de fora. Os sete arquivos focados do núcleo passaram nos 73 casos.

A rodada ampla de navegador em `dac0ead8` registrou 122 aprovações, uma falha e uma prova de privacidade do PDF ignorada por faltar seu ambiente Python. M08 ainda buscava o nome antigo do botão de altura escrita nessa base. Em uma cópia isolada de `644f7e12` com o arquivo de teste M08 de `b9e86d69`, os dois pacotes HTML e os cinco arquivos focados de navegador passaram, com 24 casos aprovados. Essa repetição focada manteve as três leituras de MIDI e a verificação de revisão. O conjunto completo do navegador não foi repetido nessa combinação.

## Validação após atualizar a base

A [execução completa](https://github.com/dellanio/solanomusic/actions/runs/52301571745) com a correção de M08 passou em 815 testes sem navegador, 126 do navegador, um de diagramação, um de conjunto, dois de escala e 13 com emuladores. Os cinco testes separados da primeira etapa exigem os emuladores. O [pacote de provas](https://github.com/dellanio/solanomusic/actions/runs/52301571745/artifacts/18052617307) contém as capturas dos painéis de compasso, região e transposição em dados de teste. O link do Actions tem retenção limitada.
