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
| `GET /jobs/{jobId}/download` | HTTP 200 com o arquivo binário e o nome sugerido em `Content-Disposition`. O nome inclui a revisão da conta. Os processadores sugerem título e escopo. O nome de reserva usa o identificador do pedido. Resolva o caminho no mesmo servidor da API com a sessão vigente. |
| `DELETE /jobs/{jobId}` | O dono pode cancelar uma tarefa em espera, em andamento ou pronta. O estado passa a `cancelled`. Repetir a operação é seguro. O servidor descarta qualquer saída tardia e impede novo download. Não há como recolher uma cópia já baixada. |

Reenvie o mesmo corpo e `operationId` quando houver dúvida sobre a confirmação. O servidor reaproveita o pedido anterior durante a validade, mesmo que a revisão atual tenha avançado. Para mudar o formato, o trecho ou a mistura, escolha outro `operationId`. Em caso de `failed` ou `cancelled`, uma nova tentativa também recebe um identificador de operação novo. O cliente deve consultar com espaçamento e encerrar a consulta ao receber um estado terminal.

### Uso no editor

O [cliente autenticado](../src/web/cloud/exports.ts) recebe `exportFromAccount(api, frozen, signal, stage)`. Monte `frozen` com [freezeExport](../src/workers/export/frozen.ts), o projeto da conta, as opções e a revisão positiva de `account.sync.snapshot().base`. Para exportar a edição atual, confira se a obra corresponde à conta, se a gravação terminou e se não há mudanças pendentes ou conflitos. A revisão local do editor pode começar em zero.

O cliente envia somente os identificadores, o formato e as opções pertinentes. Durante a espera, chama `stage` com a etapa em português. Ele confere a obra, a revisão, a ordem das partes, o formato, o prazo e o ID de cada resposta. Constrói o caminho de download no servidor da conta, verifica os cabeçalhos e conta os bytes recebidos. A entrega tem o mesmo tipo `Artifact` das saídas locais.

Use um `AbortController` por pedido. Se houver cancelamento durante o envio inicial, o cliente aguarda a identificação do trabalho para pedir a exclusão. A exclusão depende de conexão e sessão válidas. Uma resposta 401 provoca uma única renovação do token por operação HTTP. A troca de conta encerra o cliente anterior. Uma entrega expirada ou removida exige um novo pedido.

## Formatos e escopo

O [núcleo da fila](../src/api/jobs/contracts.ts) fornece processadores padrão de `solano` e `midi` para os testes da API. O [servidor](../src/api/server.ts) registra processadores especializados. Um formato sem processador disponível retorna 422. O projeto editável sempre reúne a revisão integral. Para ele, omita `parts` ou use uma lista vazia.

Nos demais formatos, `parts` contém IDs de partes da revisão solicitada. A lista vazia representa a obra inteira. Cada ID pode aparecer uma vez, até 64 partes por pedido. Cada processador recebe uma cópia da grade completa dessa revisão e usa o escopo solicitado para produzir a entrega.

| Campo de `options` | Uso |
| --- | --- |
| `startMeasure`, `endMeasure` | Trecho MIDI ou MP3 em índices a partir de zero, inclusive os dois extremos. Para ouvir apenas o segundo compasso, use 1 em ambos. A ausência de início indica o primeiro compasso. A ausência de fim permite seguir até o fim da execução. |
| `linear` | Solicita execução linear no lugar da rota de repetições. |
| `view` | Seleciona `written` ou `concert` para processadores de notação. |
| `allowSubstitutes` | Registra a decisão do músico sobre o uso de timbres aproximados. O processador de áudio aplica a decisão. |
| `scope` | `full` para a obra completa ou `current` para usar a mistura de ensaio na produção de áudio. |
| `mix` | Mapa de até 64 partes, com `volume` de 0 a 1, `pan` de −1 a 1, `solo` e `mute` booleanos e `instrument` como ID de perfil da revisão. |

### Grade, parte e pacote PDF

Para imprimir a grade, use `format: "pdf"` com `parts: []`. Um ID gera somente a parte indicada. Dois ou mais IDs pedem um ZIP com um PDF por parte. No editor, o pacote inclui os IDs de todas as partes na ordem da grade. A opção local `allParts` é convertida nessa lista antes do envio. Ela não faz parte do JSON da API. O exemplo abaixo pede as duas partes de uma revisão fictícia.

```json
{
  "scoreId": "dueto",
  "operationId": "dueto-partes-18",
  "revisionId": 18,
  "format": "pdf",
  "parts": ["flauta", "clarinete"],
  "options": { "view": "written" }
}
```

O [processador PDF](../src/api/jobs/press.ts) usa a revisão congelada, a vista escolhida e as configurações de cada parte. Rode `npm run build:press` para criar a página de impressão interna em `build/press/index.html`. O comando `npm run build` também a prepara. Disponibilize Chrome ou defina `CHROME_PATH` com o caminho para Chromium. O navegador precisa de suporte à caixa de isolamento. A imagem de serviço prepara a página e aponta para o Chromium instalado.

O processador abre a página em um contexto temporário sem rede, com acesso apenas à página interna. A prévia recebe a revisão e a seleção de partes. O contexto não recebe os tokens da conta. Ao encerrar, o processador fecha o navegador e remove o diretório temporário.

### Tipo e nome da entrega

| Pedido | Tipo HTTP | Extensão |
| --- | --- | --- |
| Projeto completo | `application/octet-stream` | `.solano` |
| MIDI | `audio/midi` | `.mid` |
| MP3 com síntese aproximada autorizada | `audio/mpeg` | `.mp3` |
| MusicXML | `application/vnd.recordare.musicxml+xml` | `.musicxml` |
| MusicXML compactado | `application/vnd.recordare.musicxml` | `.mxl` |
| PDF da grade ou de uma parte | `application/pdf` | `.pdf` |
| Vários exercícios XML ou várias partes em PDF | `application/zip` | `.zip` |

Uma folha com mais de um bloco gera um ZIP com uma entrada por exercício em MusicXML ou MXL. O MXL individual usa compactação interna e mantém o tipo próprio. O nome sugerido para download usa caracteres ASCII seguros para o cabeçalho HTTP. Os nomes dentro do pacote podem preservar os acentos.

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

`createApi(scores, origins, verify, options)` e `firebaseApi(app, origins, options)` aceitam [JobOptions](../src/api/jobs/start.ts). Os processadores de `options.renderers` recebem `(project, request, signal)` e retornam bytes ou um objeto com `bytes` e, opcionalmente, `warnings`, `name` e `mime`, de forma síncrona ou assíncrona. `request.parts` e `request.options` estão sempre presentes. Cada processador precisa respeitar o escopo e o sinal de interrupção. Emita avisos para o músico, sem dados internos ou de terceiros.

Os [processadores de arquivos e áudio](../src/api/jobs/render.ts) iniciam uma thread do Node.js por entrega. A thread recebe uma cópia da revisão e do pedido, sem token ou UID. O cancelamento e o limite de tempo encerram a thread. O limite de memória antiga do V8 é de 192 MiB por thread. Isso não limita toda a memória do processo.

A [persistência](../src/api/jobs/store.ts) mantém a ordem, a revisão, a identidade do pedido e a tentativa ativa em um documento de estado por UID autenticado. O adaptador Firebase usa Firestore e grava os arquivos em blocos de até 768 KiB. A gravação do estado pronto e dos blocos ocorre na mesma transação. O download verifica novamente a autorização, o prazo e a integridade dos bytes. A API usa cache privado com `no-store`.

A validade padrão é de 24 horas a partir do pedido. O download confere o acesso à revisão antes e depois de ler os blocos. A API recusa entregas vencidas e remove os arquivos ao consultar a fila. Em contas inativas, o serviço Firebase também procura pendências e expirações ao abrir a API e enquanto ela estiver ativa. O descarte físico pode ocorrer depois do prazo de acesso. Cada bloco recebe a data `expiresAt`. Nenhuma política externa de exclusão foi configurada.

Cada processo atende até quatro titulares por vez e alterna a vez entre os que aguardam. Uma transação reserva uma única execução por conta, com prazo padrão de 120 segundos. O cancelamento impede a publicação imediatamente e mantém a vaga reservada até a limpeza do processador ou o fim do prazo. A fila permite uma nova tentativa após interrupção. Se esta também vencer, o pedido falha e a fila avança. Os processadores devem entregar o resultado à fila, pois só a tentativa ativa pode publicá-lo.

O adaptador Firestore preserva os pedidos entre instâncias. No fechamento da API, a instância interrompe seus processadores e devolve o trabalho pendente. Se o processo morrer antes de concluir a devolução, a reserva vence. Uma instância ativa pode recuperar o pedido. A [prova operacional](qa/fila-operacao.md) descreve limites de leitura, retomada, consumo e descarte. A disponibilidade de CPU no serviço real e o encerramento de código externo que ignore o sinal continuam exigindo avaliação no ambiente de operação.

## Verificação

Use `npx vitest run tests/api/jobs tests/web/cloudExports.test.ts tools/qa/queue-volume.test.ts` para a fila e o cliente. `npm run check` inclui também a tipagem e os demais testes unitários. Para validar os [casos de autenticação e Firestore](../tests/api/firestore.emulator.test.ts), siga o [roteiro dos emuladores locais](conta.md). As contas são fictícias e o banco precisa ser de demonstração.

Os [testes HTTP](../tests/api/jobs/start.test.ts) exercitam o pedido de r18 antes de salvar r19, a leitura da cópia entregue, isolamento entre titulares, cancelamento em dois estados, repetição idempotente, limites de dados, expiração e retomada. Os testes também geram arquivos nativos, MIDI, MusicXML, MXL e MP3 em threads e conferem a identificação dos pacotes ZIP. O teste de emuladores verifica o acesso a um arquivo maior que 1 MiB e a negativa de restauração e download pela outra conta em uma segunda instância. Também usa o cliente para exportar a r2 com a r3 vigente e comparar o projeto recebido com a r2 original.

Para reproduzir a [prova de impressão](../tests/web/press.browser.test.ts), rode `npm run build:press` e `npx vitest run tests/web/press.browser.test.ts`. Com as dependências Python do projeto e os utilitários do Poppler disponíveis, rode `.venv/bin/python tools/qa/pdf.py` para comparar os leitores e gravar `build/qa/pdf.json`.

Em 28 de dezembro de 2026, no Ubuntu com Node.js 24.24.0, os [dez casos iniciais](https://github.com/dellanio/solanomusic/actions/runs/52229052578) falharam antes da inclusão das rotas. A [verificação seguinte](https://github.com/dellanio/solanomusic/actions/runs/52229730815) confirmou os dez. Na [prova de trechos](https://github.com/dellanio/solanomusic/actions/runs/52229935253), somente os dois cenários novos de MIDI e MP3 ainda falharam neste arquivo de testes.

A [execução 52233423573](https://github.com/dellanio/solanomusic/actions/runs/52233423573/job/161526198534) aprovou os 20 testes HTTP da fila e o teste dos emuladores, com falhas em testes de navegador de outras etapas.

Na [execução 52234083067](https://github.com/dellanio/solanomusic/actions/runs/52234083067/job/161528284002), as duas provas de impressão passaram. MuPDF e Poppler confirmaram uma página A4 para a grade, uma A4 para a flauta e duas Carta em paisagem para o clarinete. O maior desvio médio de leitura entre essas páginas foi de 2,8161, abaixo do limite 6 do [comparador](../tools/qa/pdf.py). A execução ainda continha testes de outras etapas em desenvolvimento.

A [primeira prova do cliente](https://github.com/dellanio/solanomusic/actions/runs/52233789040/job/161527364957) registrou a ausência da função de exportação em 25 casos e no teste dos emuladores. Na [verificação da implementação](https://github.com/dellanio/solanomusic/actions/runs/52234522259/job/161529691999), passaram os 25 casos do cliente, os 20 da fila HTTP e os dois testes de conta nos emuladores. As duas falhas unitárias dessa execução estavam nos testes de cotas de revisão da SM-58.
