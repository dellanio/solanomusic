# SM-59 · Áudio, duração e custo

## Controle de codificação

Em 28/12/2026, o [trabalho de áudio](https://github.com/dellanio/solanomusic/actions/runs/52229730815/job/161514570022) concluiu as 30 repetições na revisão [ea7e5ecd](https://github.com/dellanio/solanomusic/commit/ea7e5ecd48772028db97e3bee5845c883bc2fd7e). O trabalho geral desse mesmo run tinha casos em desenvolvimento. O resultado desta página se refere apenas ao processo de áudio.

O ensaio usa [um pulso sintético de seis partes](../../tests/workers/audio/sample.ts) por 72 compassos de 4/4 a 96 bpm. Duração musical de 180 s mais 250 ms de cauda. O processo mede síntese e codificação locais em Node 24.24.0 sobre Ubuntu 24.04 com quatro processadores lógicos e 15 GiB de RAM. Fila, autenticação, transferências e abertura do processo ficam fora da medida.

| Medida | Resultado | Critério |
| --- | ---: | --- |
| Mediana por posto mais próximo | 6,610 s | Informativo |
| p95 por posto mais próximo | 6,822 s | Até 90 s |
| Maior duração | 6,895 s | 30 saídas idênticas |
| FFprobe 6.1.1 | MP3 estéreo, 44.100 Hz, 192.000 bit/s | Padrões solicitados |
| FFmpeg, duração decodificada | 180,297 s | Diferença de 47,14 ms incluindo cauda, abaixo de 100 ms |
| Pico digital esquerdo e direito | 0,2616 | Ambos acima de zero e abaixo de 1 |
| Média quadrática nos dois canais | 0,1062 | Sinal presente |

[Valores individuais e níveis de início e cauda](medicoes/audio-ci-52229730815.json). A amostra centralizada tem níveis iguais nos dois canais. O teste de panorama usa outra obra. Os números não estimam a qualidade auditiva de gravações reais nem o tempo de uma orquestra densa.

## Reprodução e operação

Com Node compatível, FFmpeg, FFprobe e o ambiente preparado, executar `npx tsx tools/qa/audio.ts`. O script gera o arquivo de prova e o JSON em `build/qa`. O workflow também habilita essa medição quando o assunto do commit contém `[medir-audio]`.

Ainda falta comparar a escuta contínua de cinco minutos no notebook alvo e em telefone de 4 GB, verificar interrupções em troca de saída, medir o consumo de memória e revisar timbres com instrumentistas. Para calcular o custo real por minuto é preciso obter o extrato do serviço de processamento escolhido, a cobrança de armazenamento, leituras, gravações, tráfego e tempo na fila. Dividir a soma de custos atribuíveis pelo total de minutos musicais entregues no mesmo período. Sem cobrança verificada, o custo fica em aberto.

## Ensaio de cinco minutos em navegador

A [primeira coleta](https://github.com/dellanio/solanomusic/actions/runs/52231388389) detectou 12 inícios atrasados. Com folga inicial de 125 ms e horizonte de agendamento de 600 ms, a [repetição](https://github.com/dellanio/solanomusic/actions/runs/52233250934) terminou no relógio de áudio em 300,028 segundos. Houve 10.000 inícios, 10.000 fins, 834 atualizações do cursor, nenhum agendamento atrasado e nenhum encerramento duplicado. A menor antecedência foi 64,05 ms. O heap JavaScript começou com 4.337.292 bytes, atingiu 8.490.100 e terminou com 5.150.560. [Dados da execução](medicoes/leve-ci-52233250934.json).

O ensaio conta eventos agendados no navegador automatizado e acompanha o relógio Web Audio. Não mede toda a memória nativa nem comprova ausência de cortes audíveis em alto-falantes físicos. Repetir com `npx tsx tools/qa/light.ts` e realizar a prova de escuta em equipamento identificado. Falhas em outros trabalhos do mesmo fluxo de CI permanecem registradas separadamente.

Na [nova coleta](https://github.com/dellanio/solanomusic/actions/runs/52236446823/job/161535743769) o relógio avançou 300,007 s. Os 10.000 ataques e os 10.000 encerramentos coincidiram com o esperado. Houve 834 atualizações do cursor, antecedência mínima de 104,68 ms e nenhum atraso ou fim repetido. O heap começou com 4.339.368 bytes, atingiu 10.424.180 e terminou com 5.166.360. [Medição completa](medicoes/leve-ci-52236446823.json). A variação entre execuções exige mais amostras para concluir sobre retenção de memória.
