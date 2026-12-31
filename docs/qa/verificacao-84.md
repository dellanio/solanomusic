# Fontes, áudio e salvamento · 31 de dezembro de 2026

[PR #84](https://github.com/dellanio/solanomusic/pull/84) · [Código testado](https://github.com/dellanio/solanomusic/commit/8db32c4f6f0016300d6ef9ea4d3b39a102e69fbb) · [14 trabalhos aprovados](https://github.com/dellanio/solanomusic/actions/runs/53043956049) · [Medições do Actions](medicoes/sm59-84/actions.json)

## SM-61 · Origem das fontes

O pacote @pdf-lib/fontkit saiu das dependências de desenvolvimento, do lock principal e da compilação. O editor, a impressão e o kit de remontagem usam a tabela de FontTools. A cópia compactada para Node e a tabela regenerada têm os mesmos 2.483.425 bytes e SHA-256 `35df2dfdfd2936c108ed4b3e9fbb1d435ff5dfbab23ac29a023d5f2306f10a41` após a descompressão.

Em instalação limpa sem a amostra histórica, compilar com npm run build. Comparar com o mesmo comando após gerar a tabela com tools/qa/pdf_table.py, antes de executar os emuladores, que geram sua própria página de impressão. A comparação dos HTMLs de produção foi idêntica para cada alvo. MuPDF e Poppler reproduziram as referências da página A4.

A [verificação histórica](../../tools/qa/historico/README.md) manteve o diagnóstico reprovado da edição 1.1.1. O código público declara 1.1.0. O teste exige que a divergência observada seja idêntica à registrada e que o editor não dependa do pacote. O [trabalho de origem](https://github.com/dellanio/solanomusic/actions/runs/53043956049/job/164249912404) aprovou essa separação, sem aprovar a publicação antiga. A revisão de distribuição continua pendente.

## SM-59 · 30 renderizações de três minutos por série

| Ensaio | p95 em segundos | Limite de 90 s |
| --- | ---: | --- |
| [Antes, sem suíte web](medicoes/sm59-84/antes.json) | 13,910 | Atingido |
| [Depois, sem suíte web](medicoes/sm59-84/depois.json) | 14,059 | Atingido |
| [Depois, em paralelo com 294 provas web](medicoes/sm59-84/concorrente.json) | 18,197 | Atingido |
| [Codificador no Actions](https://github.com/dellanio/solanomusic/actions/runs/53043956049/job/164249912313) | 8,408 | Atingido |
| [Serviço fora da fila no Actions](https://github.com/dellanio/solanomusic/actions/runs/53043956049/job/164249912601) | 14,677 | Atingido |

O codificador padrão reutiliza dois buffers PCM por fluxo. Os leitores comuns e codificadores externos mantêm blocos independentes. O p95 local sem a suíte web subiu 149 ms. A mudança reduz alocações, sem evidência de ganho de velocidade nesse par. O tempo de CPU agregado pode exceder o tempo de relógio e não substitui o critério de entrega.

O ensaio concorrente usou nice -n 10 node --import tsx tools/qa/audio.ts e npm run test:web em paralelo com dois workers e Chromium limitado. A [falha anterior de 92,806 s](evidencias-finais.md) ocorreu com outras tarefas concorrentes e pressão de memória. A carga não foi idêntica. Não atribuir a diferença inteira à mudança de código nem extrapolar para produção.

As 90 saídas locais coincidiram byte a byte, com SHA-256 `10d6de5439f0e6e77226df64b02650efe7b772b6b396f33fd94481ef98ddb286`. FFprobe e FFmpeg confirmaram estéreo, 44.100 Hz, 192 kbit/s, 180,297 s, pico 0,262 e cauda presente. Faltam a tarifa contratada, a fatura e a escuta adiada.

## SM-58 · Persistência

O editor solicita somente o recibo local depois da transação. A gravação continua validando a obra e preservando o pedido em trânsito. A leitura integral ainda entrega cópias independentes. A [medição autenticada](https://github.com/dellanio/solanomusic/actions/runs/53043956049/job/164249912383) usou 30 tentativas por condição, 10 Mbit/s e 80 ms.

| p95 em ms | Persistência local | Confirmação remota |
| --- | ---: | ---: |
| Automático a frio | 157,6 | 1486,7 |
| Automático após reabertura | 126,1 | 1485,1 |
| Manual a frio | 149,6 | 613,4 |
| Manual após reabertura | 126,3 | 597,5 |

Todas as condições ficaram abaixo de 250 ms e 5.000 ms, respectivamente. A persistência automática a frio na rodada anterior chegou a 251,8 ms. A inserção de nota atingiu p95 de 44,7 e 46,8 ms em 1440 px e 54,8 e 58,4 ms em 360 px. A medição em notebook e telefone físicos continua necessária.

## Regressão e decisão

Instalação limpa e tipos passaram. Foram 1.284 aprovações na suíte principal, com cinco casos reservados aos emuladores, e 17 aprovações na suíte histórica separada. Os 294 testes web e os 22 casos de emuladores passaram em suas suítes completas. Os testes com pessoas continuam adiados. Permanecem abertas as [condições externas](pendencias-externas.md). Manter a prévia técnica sem implantação em produção.
