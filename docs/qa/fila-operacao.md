# SM-51, SM-59 e SM-60 · Operação da fila e expiração

A [fila da conta](../fila.md) aceita uma revisão específica. O servidor consulta essa revisão mesmo que o editor já tenha salvo outra. Esta prova cobre o ciclo da entrega com controles sintéticos. As [medições de áudio](audio.md) e o [ensaio de recuperação](recuperacao.md) continuam disponíveis separadamente.

## O que foi observado

| Cenário | Evidência | Resultado observado |
|---|---|---|
| Duas instâncias, interrupções, espera, descarte e autorização | [Primeiro ensaio](https://github.com/dellanio/solanomusic/actions/runs/52289854729/job/161710448183) | As oito regressões se manifestaram. Uma leitura concluída depois da perda de acesso à revisão ainda entregava os bytes. |
| Retomada de pedido órfão no início da API | [Firestore local antes da correção](https://github.com/dellanio/solanomusic/actions/runs/52290185062/job/161711582869) | Sem consultas à conta, o estado permanecia em processamento. |
| Liberação da vaga, limpeza e retomada | [Após a correção](https://github.com/dellanio/solanomusic/actions/runs/52291307180/job/161715281555) | Passaram os 20 testes HTTP anteriores, os oito novos e os três casos do Firestore. A nova API recuperou o projeto e removeu a outra entrega sem sondagens HTTP. |
| Cancelamento entre processos | [Dois processos Node](https://github.com/dellanio/solanomusic/actions/runs/52291867531/job/161717142828) | Os quatro casos do Firestore passaram. Os dois testes do instrumento de volume ainda falharam nessa rodada. |
| Retomada antes do prazo | [Controle de espera](https://github.com/dellanio/solanomusic/actions/runs/52293222686/job/161721610693) | Após a devolução da vaga, o servidor que ainda aguardava a reserva antiga não retomou a tarefa. Os dois testes de volume já passaram. |
| Teste local de diagnóstico e compatibilidade | [Casos de operação](../../tests/api/jobs/operation.test.ts) | As quatro verificações de código falharam antes da mudança. Depois dela, passaram os 13 testes de operação, inclusive a vaga devolvida e a leitura de registros antigos. |

O teste de dois processos cria uma API filha com acesso somente aos emuladores de demonstração via loopback. A primeira execução espera um sinal e mantém a etapa de limpeza bloqueada. A segunda API cancela a primeira entrega, confirma que o pedido seguinte continua na fila e exige que a primeira URL permaneça indisponível. Depois da liberação, apenas os bytes do segundo pedido ficam disponíveis. O processador de controle devolve um byte identificável. Esse teste isola a coordenação da fila. A verificação de MP3 real está nos testes originais de áudio e da API.

## Regras e limites operacionais

- A reserva pertence à conta e vale para todos os formatos. Cada processo atende até quatro contas, com rotação local entre titulares e ordem de chegada dentro de cada fila. Não há ordenação global de todas as contas do serviço. O padrão aceita oito pedidos pendentes por conta e até 24 registros, incluindo os já terminados.
- O prazo normal da reserva é 120 segundos. Uma interrupção sem devolução admite uma única retomada. Se os dois prazos vencerem, o primeiro pedido falha e o próximo pode começar. Uma resposta atrasada não substitui o resultado da tentativa mais recente.
- O cancelamento fica visível imediatamente. A reserva cobre a interrupção da tarefa anterior até o término da limpeza ou do prazo original. O adaptador recebe as alterações da fila no Firestore. Na ausência do observador, ou se ele falhar, cada tarefa ativa consulta o estado a cada 1,5 segundo, sem acumular verificações simultâneas. A exclusão mútua de publicação é transacional. Um processador que ignore o sinal pode continuar consumindo recursos após o prazo. A proteção física de CPU depende da interrupção cooperativa e do isolamento do processo.
- Ao fechar a API, os temporizadores locais e as inscrições são cancelados. Uma execução devolvida volta à fila com a revisão original. Se o encerramento impedir a transação de devolução, outra instância pode assumir depois do prazo. Ao consultar uma fila ocupada, a instância guarda um aviso para reavaliar a reserva no vencimento. Se a vaga for devolvida antes, uma nova consulta já pode aproveitá-la.
- O acesso à entrega termina no prazo original de 24 horas desde o pedido, mesmo com repetição idempotente. O caminho de download exige autenticação em cada uso. Quem tem somente a URL não recebe o arquivo. O servidor confirma conta, obra, revisão e integridade da entrega. A leitura passa por nova verificação antes do envio. Arquivar na lixeira ou encerrar a conta invalida as entregas. Downloads anteriores permanecem sob controle de quem os recebeu.
- Ao concluir, falhar ou cancelar, a fila descarta a mistura e as demais opções, mantendo um resumo para comparar reenvios. O estado privado retém os identificadores necessários, a revisão, o formato, as partes, o prazo e os avisos. A entrega disponível também precisa do nome sugerido e dos dados de integridade. A URL e o nome do arquivo não entram no relatório de volume.
- Em falhas, o registro interno associa o identificador da operação a um código fechado. `render_failed` indica falha do processador, `invalid_output` saída inválida, `timeout` tempo esgotado e `interrupted` duas tentativas interrompidas. A API retorna um aviso curto ao titular. O código interno e os detalhes da exceção ficam fora da resposta. Registros antigos sem esse campo continuam legíveis.
- Os arquivos temporários têm limite de 8 MiB, divididos em blocos de até 768 KiB. Cada transação de coleta apaga no máximo uma entrega e seus blocos. Ao remover o último registro sem reserva ativa, o Firestore exclui o documento da fila.

## Custos de coordenação

A cada abertura do servidor, o adaptador busca uma página de até oito filas. A consulta projeta o marcador de prazo e o caminho do documento, sem baixar partituras ou resultados. Só as contas devidas ou ainda sem marcador entram na verificação detalhada. Com página cheia, a próxima consulta ocorre em um minuto. No fim da lista, a próxima varredura aguarda cinco minutos. Os limites são por instância. Cada processo aceita até 128 esperas por prazo e limita a entrada local a 128 contas em espera, além das quatro tarefas que podem voltar à fila. A fila persistida permite retomar o excedente em nova consulta.

Os ciclos e as inscrições exigem uma instância ativa com tempo de CPU. Não foi provisionado serviço, agendador externo, nova permissão ou política de TTL. Sem instância em execução, a remoção física fica pendente até a retomada. O vencimento lógico permanece aplicável à próxima solicitação. O prazo de coleta depende da quantidade de páginas, do limite de trabalho local e da disponibilidade do banco.

## Conferência de volume

O [instrumento](../../tools/qa/queue-volume.ts) grava duas revisões em documentos de memória com `Scores`, reabre as duas e pede uma cópia da primeira ao `JobStore` quando a segunda já está vigente. Compara os blocos da cópia com os da revisão, reabre o arquivo baixado, avança o relógio para a expiração e verifica se restou algum documento temporário.

- `scoreFileBytes` soma o tamanho dos arquivos .solano efetivamente gravados nas duas revisões. `revisions` detalha arquivos e blocos por revisão.
- `scoreMetadataBytes` soma as representações JSON em UTF-8 do cabeçalho vigente, das duas revisões e dos dois comprovantes de gravação. Essa aproximação local exclui índices, caminhos e a representação interna do Firestore.
- `delivery` separa a cópia temporária e o tamanho serializado do estado da fila. `temporaryAfterExpiry` conta os documentos de entrega ou de fila que permaneceram depois da coleta.
- `revisionReads`, `processingReads`, `deliveryReads` e `expiryReads` contam consultas a documentos de metadados e blocos em cada etapa. O ensaio não inclui autenticação, varredura, inscrições, tentativas internas do Firestore, tráfego de rede ou cobrança por operação.

O [registro local](medicoes/fila-local/queue-volume.json) foi obtido com Node 24.24.0 em Linux x86-64. Três execuções produziram o mesmo JSON. As duas revisões de cada controle foram reabertas e a cópia baixada correspondeu byte a byte à primeira, inclusive depois da edição do andamento na segunda. Em cada perfil o expurgo deixou zero documentos temporários.

| Obra sintética | r1 em bytes | r2 em bytes | Soma das revisões | Metadados da obra em bytes | Cópia temporária em bytes | Blocos por arquivo |
|---|---:|---:|---:|---:|---:|---:|
| 2 pautas, 32 compassos e 400 eventos | 60.705 | 60.705 | 121.410 | 710 | 60.705 | 1 |
| 12 pautas, 120 compassos e 10 mil eventos | 848.006 | 848.006 | 1.696.012 | 766 | 848.006 | 2 |
| 32 pautas, 300 compassos e 60 mil eventos | 2.691.715 | 2.691.714 | 5.383.429 | 708 | 2.691.715 | 4 |

O estado da entrega mediu 545 bytes em JSON para cada perfil. A abertura de r1 consultou seis documentos de metadados. O pedido, a reserva e a publicação somaram seis consultas adicionais. O download consultou oito documentos de metadados e a coleta consultou dois. Tanto a abertura quanto o download leram um, dois ou quatro blocos, conforme o tamanho da obra. Releituras do mesmo caminho entram na contagem. Os tamanhos dependem do conteúdo e da compressão. Nenhuma tarifa foi aplicada.

O teste unitário usa somente o perfil pequeno. A coleta completa foi executada explicitamente no terminal, sem alteração do workflow.

Para reproduzir os testes locais e a coleta completa, use Node 24 com as dependências já instaladas na raiz do repositório.

```sh
npx --no-install vitest run tests/api/jobs tests/web/cloudExports.test.ts tools/qa/queue-volume.test.ts
node --import tsx tools/qa/queue-volume.ts
```

O comando de terminal gera `build/qa/queue-volume.json` e uma linha agregada com o prefixo `SM59_VOLUME`. Para a prova entre processos, execute apenas o [roteiro dos emuladores](../conta.md) com projeto de demonstração e ambos os serviços em loopback.

A [verificação da fila com os códigos de falha](https://github.com/dellanio/solanomusic/actions/runs/52295282616/job/161728487826) passou com 676 testes principais, 73 de navegador, 1 de layout, 1 de referência, 2 de escala e 5 nos emuladores. Os cinco testes separados da etapa principal rodaram nos serviços locais.
