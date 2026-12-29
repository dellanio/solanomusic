# SM-40 · Ouvir uma segunda casa e localizar saltos

O [controle M10](musicais.md) inclui o percurso completo de duas casas com D.S. e Coda. Esta rodada verifica também o início do ensaio no meio da obra, o recorte A–B, os sinais inacessíveis e a repetição dos números impressos em uma folha.

## Conferência musical

1. Use a [amostra de duas casas](../../tests/core/play/jump-context.test.ts). O início está a 120 semínimas por minuto, com dinâmica piano e programa MIDI 24. O compasso 3, restrito à primeira casa, muda para 60, fortíssimo e programa 72. A segunda casa começa no 4.
2. Toque a obra inteira com repetições. Depois comece pelo compasso 4 e repita com A e B no próprio 4. Na visita à segunda casa, a semibreve dura dois segundos e tem velocidade MIDI 47 e programa 24. A contagem inicial dura dois segundos. A faixa MIDI do recorte começa no pulso zero. Nenhum ataque da primeira casa é copiado para o recorte.
3. Escolha **Tocar sem saltos**. O ensaio agora passa pela primeira casa. O mesmo compasso 4 herda 60 semínimas por minuto, dura quatro segundos e usa velocidade 105 e programa 72. A gravação tem sua própria opção **Ignorar repetições e saltos**.
4. No exemplo com D.S., unidade pontuada e Coda, confira a ordem **1 → 2 → 3 → 1 → 2 → 4 → 5 → 1 → 2 → 4 → 7**. Entrar diretamente no 7 deve restaurar a velocidade 59 e o programa 25. As trocas exclusivas do 6 ficam fora do som.

O [roteiro](../../src/core/play/route.ts) reconstrói o contexto da primeira visita ao índice escolhido. A [linha do tempo](../../src/core/play/timeline.ts) usa as mesmas referências para a dinâmica e o programa de cada voz. Esse preparo não adianta o relógio, não emite notas e não transporta indicações de outro exercício.

## Localização e correção

Na folha **Duas leituras**, o segundo exercício começa na posição 4 e a numeração volta a 1. O sinal de salto para a Coda está no fim da primeira casa. A passagem do D.S. omite essa casa.

- Em **Mixagem**, o aviso deve conter **Compasso 2 (posição 5)** e explicar que a primeira casa é omitida na volta.
- Use **Ir ao compasso 2**. Em **Ir para compasso e tempo**, confira a posição 5. A seleção precisa pertencer ao segundo exercício. Um compasso inicial impresso como 0 mantém essa referência na mensagem.
- Em **Exportar**, confira o mesmo aviso e o bloqueio do MIDI. Marcar **Ignorar repetições e saltos** torna o MIDI disponível sem gravar alterações na obra.
- Mova o sinal para um compasso efetivamente executado no retorno. Confira também os destinos Segno e Coda e a precedência do ritornelo sobre D.C. e D.S.
- Um Fine que nunca encerra a execução exige revisão. Os casos de controle incluem o Fine antes do Segno, na primeira casa omitida ao voltar, no intervalo pulado pelo salto à Coda e na barra de fim de repetição da primeira casa. Um Fine válido após o salto encerra a música mesmo se ainda houver compassos no papel.

## Evidências e repetição

Na base `e5bd2a9`, os dois controles de numeração falharam no núcleo. O painel mostrou apenas o número impresso nas duas larguras. Após a correção, os quatro controles passaram. A rodada seguinte reproduziu quatro percursos em que o Fine era ignorado. O controle positivo com Fine na chegada à Coda já funcionava.

Em 29 de dezembro de 2026, a compilação do editor e do processador de impressão passou. Foram aprovados os 128 testes dirigidos da primeira bateria e os 32 da segunda, incluindo os 11 fluxos musicais do navegador e seis controles de arquivos da [suíte de aceitação](../../tests/acceptance/musicais.test.ts).

Na máquina de teste, Node.js 24.24.0 e Chromium 158.0.8127.0, as capturas de 360 × 800 e 1440 × 960 mostraram a posição da grade junto ao número impresso. O axe-core 4.10.3 passou nas 21 regras aplicáveis em cada uma dessas duas telas, sem violações ou avaliações incompletas. São testes de navegador com obras sintéticas. A validação musical em ensaio e a leitura assistida em equipamentos físicos continuam pendentes.

Execute na raiz, com dependências instaladas e `CHROME_PATH` indicando o navegador local se necessário.

```sh
npm run build
npx --no-install vitest run --maxWorkers=2 tests/core/play tests/core/measures.test.ts \
  tests/core/measure-jumps.test.ts tests/web/audio
npx --no-install vitest run --maxWorkers=2 --hookTimeout=35000 \
  tests/acceptance/musicais.test.ts tests/web/regressoes-escrita.browser.test.ts \
  tests/web/route-tempo.browser.test.ts tests/web/mixer.browser.test.ts \
  tests/web/regressoes-transpositor-solo.browser.test.ts tests/web/regressoes-pdf.browser.test.ts
```

O [ensaio no navegador](../../tests/web/route-tempo.browser.test.ts) grava as capturas em `build/qa/salto-localizado-360.png` e `build/qa/salto-localizado-1440.png`. Os relatórios de acessibilidade ficam no mesmo diretório, com prefixo `acesso-` e extensão `.json`.
