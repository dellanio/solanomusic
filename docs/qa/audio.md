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

## Serviço de referência

O ensaio usa a mesma obra sintética de 180 s, com 432 ataques em seis partes, na imagem de execução da API. Em cada rodada, o programa prepara uma revisão íntegra e uma fila vazia, inicia um pedido novo em `Jobs.enqueue`, aguarda a gravação de `ready` e lê o resultado uma vez por `Jobs.download`. A validação do pedido, as duas leituras da revisão, o processador de MP3 em outra thread, o armazenamento em blocos e a verificação do arquivo são os da aplicação. O adaptador transacional `Documents` usa memória. O mesmo processo executa 30 rodadas consecutivas, sem descartar a primeira.

O contêiner Linux executa como usuário comum, sem rede, com raiz somente para leitura. O ensaio confere os [limites do Docker](https://docs.docker.com/engine/containers/resource_constraints/) de 1 vCPU e 2 GiB nos [controles de recursos do Linux](https://docs.kernel.org/admin-guide/cgroup-v2.html). O relógio começa após preparar a revisão. Inicialização do contêiner, login, rede, latência do Firestore e concorrência de outras contas ficam fora da medição.

- O tempo do serviço vai do pedido à gravação de `ready`, descontado apenas o intervalo entre os registros `queued` e `processing`. O tempo de leitura vai de `ready` à devolução dos bytes pelo método de download. O p95 corresponde à 29ª menor observação de cada série.
- A [CPU do processo](https://nodejs.org/api/process.html#processcpuusagepreviousvalue) soma os tempos em usuário e sistema entre o pedido e a leitura completa. A memória residente (RSS) inclui as threads do processo. As amostras no início, no fim e a cada 20 ms podem perder picos breves. O [máximo de RSS do processo](https://nodejs.org/api/process.html#processresourceusage) cobre também a preparação das rodadas.
- A validade exige 30 identificadores de rodada distintos, uma única renderização por pedido, ordem temporal consistente e a mesma saída byte a byte. O ensaio compara o SHA-256 de cada entrega ao da fila. Em seguida, FFprobe identifica o fluxo e FFmpeg decodifica o arquivo comum, fora da cronometragem. Os 250 ms de cauda estão na saída e ficam fora dos 90 minutos musicais da amostra.

### Resultado das 30 entregas

Em 28/12/2026, o [teste inicial](https://github.com/dellanio/solanomusic/actions/runs/52274724244/job/161660051831) mostrou os seis casos de cálculo sem implementação. Na revisão [3a8a5d4d](https://github.com/dellanio/solanomusic/commit/3a8a5d4d1cdbe37663161f6817b9122a939cd41e), os [seis testes](https://github.com/dellanio/solanomusic/actions/runs/52276892453/job/161667252222) passaram e a [prova de serviço](https://github.com/dellanio/solanomusic/actions/runs/52276892453/job/161667252446) registrou [as 30 amostras, a imagem e o resumo](medicoes/audio-service-52276892453.json). O executor identificou o processador AMD EPYC 9V74. A imagem usou Node v24.24.0 em x64.

| Medida por MP3 de três minutos | p50 | p95 | Máximo |
| --- | ---: | ---: | ---: |
| Serviço fora da fila (s) | 11,611 | 12,172 | 12,316 |
| Espera na fila sem concorrência (ms) | 0,101 | 0,163 | 0,463 |
| Motor com a inicialização da thread (s) | 11,590 | 12,149 | 12,212 |
| Leitura do resultado (ms) | 7,192 | 34,867 | 37,998 |
| CPU do processo (s) | 11,577 | 12,108 | 12,257 |
| Pico amostrado de RSS (MiB) | 264,992 | 282,879 | 288,031 |

As entregas consumiram 345,878 segundos de CPU e 347,620 segundos de relógio até a leitura completa. Por minuto musical, o motor levou 3,848 s, o serviço levou 3,859 s fora da fila e a CPU consumiu 3,843 s. O pico de memória residente da sessão foi de 288,031 MiB. Houve 16.522 leituras de RSS nas 30 janelas medidas.

Cada MP3 ocupou 4.327.131 bytes. FFprobe 6.1.1 identificou áudio estéreo a 44.100 Hz e 192.000 bit/s. FFmpeg decodificou 180,297 s com pico de 0,2616 em cada canal. O LibreOffice Calc 24.2.7.2 recalculou 13 cópias temporárias e confirmou os totais em branco na ausência de tarifas, a rejeição de valores incompletos ou inválidos, o zero explícito e o efeito isolado de cada uma das oito tarifas.

**Decisão de engenharia**

O p95 ficou dentro da meta de 90 s fora da fila no controle de seis partes. A decisão final depende da escuta em equipamento físico e de tarifas verificadas.

### Como reproduzir e calcular o preço

Com Node 24.24.0, dependências do projeto, Python 3, Docker em Linux com cgroup v2, FFmpeg e LibreOffice Calc, execute `bash tools/qa/audio-service.sh`. No CI, o assunto do commit deve incluir `[medir-servico]`. O [artefato temporário `prova-audio-servico`](https://github.com/dellanio/solanomusic/actions/runs/52276892453/artifacts/18043600268) conserva por 14 dias a planilha, a coleta, o MP3 sintético e os registros do processo.

O comando abaixo recria a planilha a partir da coleta arquivada sem repetir as exportações. Execute-o na raiz do projeto.

```sh
npx tsx tools/qa/audio-cost-report.ts docs/qa/medicoes/audio-service-52276892453.json
```

Abra `build/qa/audio-service/custo.xlsx` e informe a moeda de três letras maiúsculas em B2 e as oito tarifas unitárias em C7 a C14. A aba **Medições** conserva os valores de cada rodada. D15 calcula o preço estimado por minuto e D16 o total da amostra. Os totais ficam vazios enquanto faltarem dados. Para recalcular em lote, acrescente ao comando o caminho de um arquivo JSON privado com a chave `currency` e os oito campos numéricos abaixo. A versão com tarifas fica em `build/audio-cost-private`, fora do artefato de CI.

| Campo | Tarifa aplicável | Quantidade por minuto musical |
| --- | --- | ---: |
| `vcpuSecond` | Uma vCPU alocada por segundo | 3,862447832 |
| `gibSecond` | Um GiB alocado por segundo | 7,724895663 |
| `apiCall` | Uma chamada à API | 0,666666667 |
| `read` | Uma leitura lógica de documento | 9,333333333 |
| `write` | Uma gravação lógica de documento | 3 |
| `delete` | Uma exclusão lógica no intervalo | 0 |
| `egressGiB` | Um GiB transferido | 0,001343318 |
| `storageGiBHour` | Um GiB armazenado por uma hora | 0,032239638 |

O modelo multiplica o tempo do pedido até a leitura completa, incluindo a espera local, pela capacidade alocada. A CPU efetivamente usada e o pico de RSS servem para avaliar a configuração. Somá-los à cobrança por capacidade contaria o mesmo recurso duas vezes. Estimam-se um pedido e uma leitura por entrega, transferência de uma cópia do MP3 e retenção máxima de 24 h. Não há tráfego externo de timbres na síntese de controle.

Confira unidades, franquias e faixas de preço do contrato. Os contadores de documentos são lógicos e o modelo exclui consultas periódicas de estado, reenvios, descarte posterior, armazenamento das obras, manutenção de instâncias ociosas e custos fixos. Use zero apenas para uma tarifa confirmada como gratuita. Sem tabela externa, `summary.cost` fica nulo. O gasto observado depende da conciliação com o extrato do serviço.

### Registro de cortes na escuta em equipamento físico

A equipe de engenharia responde pela medição automatizada. A pessoa que conduz o piloto deve registrar a identificação técnica do aparelho e da saída, sem dados pessoais. Use uma linha por ensaio de cinco minutos da obra média no perfil leve. Anote cada interrupção como minuto e segundo, duração aproximada e operação simultânea. Registre **0** somente após escutar os cinco minutos completos sem cortes. Use outra linha para trocas de saída.

| Data e revisão | Aparelho, sistema e navegador | Saída | Duração escutada | Cortes e instantes | Decisão |
| --- | --- | --- | --- | --- | --- |
| Pendente | Notebook alvo | — | — | — | Realizar ensaio |
| Pendente | Telefone de 4 GB | — | — | — | Realizar ensaio |

Qualquer corte exige registrar o cenário, corrigir e repetir no mesmo aparelho. O ensaio automatizado de agendamento é complementar à escuta.
