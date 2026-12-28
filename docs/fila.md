# Fila de exportação da conta

O pedido usa uma revisão já aceita pela API. A edição pode prosseguir enquanto o servidor trabalha. Para identificar o arquivo, use o número da revisão **da conta** retornado pelo salvamento. A numeração de edições interna da partitura pode ser diferente.

## Pedir e baixar

Todas as rotas exigem o mesmo token Firebase de login Google usado na [biblioteca](conta.md). Envie `Authorization: Bearer <token>` em cada operação, inclusive no download. O servidor obtém o UID da sessão verificada. Não inclua UID, credencial, arquivo, título ou endereço externo no corpo.

Por exemplo, para pedir o MIDI de uma parte da revisão 18, envie o JSON abaixo para `POST /exports`, com `Content-Type: application/json`. Use os identificadores reais da conta na aplicação. O exemplo usa apenas dados de teste.

```json
{
  "scoreId": "ensemble",
  "revisionId": 18,
  "operationId": "ensaio-midi-18",
  "format": "midi",
  "parts": ["p0"],
  "options": { "linear": false }
}
```

| Operação | Resposta |
| --- | --- |
| `POST /exports` | HTTP 202 com `jobId`, revisão, formato, partes, estado, etapa, avisos e `expiresAt` em milissegundos desde a época Unix. Guarde o identificador do trabalho junto com o da conta. |
| `GET /jobs/{jobId}` | Acompanhe `status`. A sequência normal é `queued`, `processing` e `ready`. Só a entrega pronta inclui o caminho relativo `download`. Leia também `stage` e `warnings`. |
| `GET /jobs/{jobId}/download` | HTTP 200 com o arquivo binário e o nome sugerido em `Content-Disposition`. O nome inclui a revisão da conta e o identificador do pedido. Resolva o caminho no mesmo servidor da API com a sessão vigente. |
| `DELETE /jobs/{jobId}` | O dono pode cancelar uma tarefa em espera, em andamento ou pronta. O estado passa a `cancelled`. Repetir a operação é seguro. O servidor descarta qualquer saída tardia e impede novo download. Não há como recolher uma cópia já baixada. |

Reenvie o mesmo corpo e `operationId` quando houver dúvida sobre a confirmação. O servidor reaproveita o pedido anterior durante a validade, mesmo que a revisão atual tenha avançado. Para mudar o formato, o trecho ou a mistura, escolha outro `operationId`. Em caso de `failed` ou `cancelled`, uma nova tentativa também recebe um identificador de operação novo. O cliente deve consultar com espaçamento e encerrar a consulta ao receber um estado terminal.

## Formatos e escopo

O [núcleo da fila](../src/api/jobs/contracts.ts) oferece `solano` e `midi`. O serviço pode registrar processadores de `musicxml`, `mxl`, `pdf` e `mp3`. Um formato sem processador disponível retorna 422. O projeto editável sempre reúne a revisão integral. Para ele, omita `parts` ou use uma lista vazia.

Nos demais formatos, `parts` contém IDs de partes da revisão solicitada. A lista vazia representa a obra inteira. Cada ID pode aparecer uma vez, até 64 partes por pedido. Cada processador recebe uma cópia da grade completa dessa revisão e usa o escopo solicitado para produzir a entrega.

| Campo de `options` | Uso |
| --- | --- |
| `startMeasure`, `endMeasure` | Trecho MIDI ou MP3 em índices a partir de zero, inclusive os dois extremos. Para ouvir apenas o segundo compasso, use 1 em ambos. A ausência de início indica o primeiro compasso. A ausência de fim permite seguir até o fim da execução. |
| `linear` | Solicita execução linear no lugar da rota de repetições. |
| `view` | Seleciona `written` ou `concert` para processadores de notação. |
| `allowSubstitutes` | Registra a decisão do músico sobre o uso de timbres aproximados. O processador de áudio aplica a decisão. |
| `scope` | `full` para a obra completa ou `current` para usar a mistura de ensaio na produção de áudio. |
| `mix` | Mapa de até 64 partes, com `volume` de 0 a 1, `pan` de −1 a 1, `solo` e `mute` booleanos e `instrument` como ID de perfil da revisão. |

## Limites e diagnóstico

| Situação | Tratamento |
| --- | --- |
| Sem sessão válida | HTTP 401. Renove o login antes de consultar. O servidor recusa outros provedores e usuários desativados. |
| Recurso ausente, de outra conta ou vencido | HTTP 404 sem dados da obra. Use a conta que pediu o arquivo. |
| Operação reutilizada com intenção diferente ou download indisponível | HTTP 409. Confira o estado e o identificador da operação. |
| Corpo acima de 16 KiB | HTTP 413. O pedido descreve uma revisão existente. |
| Campos, referências ou formato incompatíveis | HTTP 422. Corrija o pedido. JSON malformado retorna 400 e tipo de conteúdo incompatível retorna 415. |
| Fila cheia | HTTP 429. São oito pendências por conta por padrão e até 24 pedidos armazenados por conta, incluindo os estados terminais, até o vencimento. |
| Erro de processamento, saída vazia ou acima de 8 MiB | Estado `failed`. O servidor guarda um aviso curto e não publica o arquivo. |
| Serviço temporariamente indisponível | HTTP 503. Consulte ou repita com a mesma operação quando o serviço voltar. |

## Integração do servidor

`createApi(scores, origins, verify, options)` e `firebaseApi(app, origins, options)` aceitam [JobOptions](../src/api/jobs/start.ts). Os processadores de `options.renderers` recebem `(project, request, signal)` e retornam bytes ou `{ bytes, warnings }`, de forma síncrona ou assíncrona. `request.parts` e `request.options` estão sempre presentes. Cada processador precisa respeitar o escopo e o sinal de interrupção. Emita avisos para o músico, sem dados internos ou de terceiros.

A [persistência](../src/api/jobs/store.ts) mantém a ordem, a revisão, a identidade do pedido e a tentativa ativa em um documento de estado por UID autenticado. O adaptador Firebase usa Firestore e grava os arquivos em blocos de até 768 KiB. A gravação do estado pronto e dos blocos ocorre na mesma transação. O download verifica novamente a autorização, o prazo e a integridade dos bytes. A API usa cache privado com `no-store`.

A validade padrão é de 24 horas a partir do pedido. A API bloqueia o acesso depois do prazo e remove os registros vencidos no próximo acesso à fila daquela conta. **O vencimento do acesso não garante exclusão física imediata.** Contas sem atividade exigem uma política de expurgo do armazenamento. Cada bloco recebe o campo de data `expiresAt`. Nenhuma política externa é configurada pela fila.

O processo local executa até quatro trabalhos de contas distintas. A fila reserva uma execução por titular, com prazo padrão de 120 segundos. Uma consulta ou nova solicitação pode retomar uma tentativa interrompida após o prazo. Somente o identificador da tentativa ainda ativa permite publicar. Uma interrupção pode repetir o processamento, portanto os processadores devem devolver o resultado à fila sem publicar por conta própria.

O adaptador Firestore preserva pedidos e entregas entre instâncias. A coordenação local depende de um processo ativo e de novas consultas para retomar trabalho abandonado. O adaptador de memória dos testes perde os dados quando destruído. O limite de tempo impede a publicação atrasada. Ele não interrompe à força código síncrono ou processos externos que ignorem o sinal. Processamento pesado precisa de recursos isolados, limites próprios e transporte durável antes de operar sem consultas do cliente.

## Verificação

Use `npx vitest run tests/api/jobs/start.test.ts` e `npm run check`. Para validar os [casos de autenticação e Firestore](../tests/api/firestore.emulator.test.ts), siga o [roteiro dos emuladores locais](conta.md). As contas são fictícias e o banco precisa ser de demonstração.

Os [testes HTTP](../tests/api/jobs/start.test.ts) exercitam o pedido de r18 antes de salvar r19, a leitura da cópia entregue, isolamento entre titulares, cancelamento em dois estados, repetição idempotente, limites de dados, expiração e retomada. O teste de emuladores verifica o acesso a um arquivo maior que 1 MiB e a negativa de restauração e download pela outra conta em uma segunda instância.

Em 28 de dezembro de 2026, no Ubuntu com Node.js 24.24.0, os [dez casos iniciais](https://github.com/dellanio/solanomusic/actions/runs/52229052578) falharam antes da inclusão das rotas. A [verificação seguinte](https://github.com/dellanio/solanomusic/actions/runs/52229730815) confirmou os dez. Na [prova de trechos](https://github.com/dellanio/solanomusic/actions/runs/52229935253), somente os dois cenários novos de MIDI e MP3 ainda falharam neste arquivo de testes.
