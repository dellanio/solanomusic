# SM-60 · Recuperação operacional com duas contas sintéticas

**Responsável pelo ensaio** — Engenharia do SolanoMusic

**Data** — 28 de dezembro de 2026

**Ambiente** — Node.js 24, Java 21, Firebase CLI 15.40.0, Authentication e Firestore em loopback, projeto `demo-solano`.

O [roteiro de recuperação sequencial](recuperacao.md) continua verificando r1 e r2, o reparo de um bloco e as restaurações que criam r3 e r4. Este ensaio acrescenta duas obras de titulares diferentes com **o mesmo identificador, título e números de revisão**. Ele complementa a [recuperação pelo editor](recuperacao-e-historico.md), a [continuidade da sessão](continuidade-de-conta.md) e a [operação da fila](fila-operacao.md).

## Reproduzir

Use um ambiente de teste sem contas ou tokens. Prepare as dependências com `npm ci --ignore-scripts`. Reserve as portas locais 19099 e 18080 na origem e 29099 e 28080 no destino. Execute na raiz do repositório, fora dos emuladores já iniciados.

```sh
npm run typecheck
npx vitest run --no-file-parallelism tests/api/recovery.test.ts \
  tests/api/privacy/recovery.test.ts tests/api/privacy/operational-recovery.test.ts \
  tests/api/jobs/replica.test.ts tests/api/jobs/operation.test.ts
npx --yes --package=firebase-tools@15.40.0 -- node tools/qa/recuperacao.mjs
```

A preparação pode baixar as ferramentas e o emulador. O [controlador](../../tools/qa/recuperacao.mjs) só recebe o comando de início. Ele recusa parâmetros, serviços de produção, outro projeto ou instâncias já definidas no ambiente. Cria uma pasta pessoal temporária por etapa e passa uma lista explícita de variáveis aos processos. Nenhuma credencial do operador é necessária. Os dados do ensaio circulam em `127.0.0.1`.

## O que conferir

1. **Origem.** Cada conta grava r1, r2 e r3. O controle retira os resumos de r1 para representar uma versão legada, dá nome a r1, restaura r1 como r4 e assinala um marco de importação. A terceira revisão usa quatro pautas, 300 compassos e 7.500 eventos sintéticos. O arquivo ocupa vários blocos. No [ensaio de recibos](https://github.com/dellanio/solanomusic/pull/65), A conserva o identificador da operação e B depende da consulta pelo número da primeira revisão.
2. **Seleção.** A fila gera três arquivos editáveis por titular. O manifesto v2 registra r1, r3 e r4, conserva data, nome, marco e referência de restauração e confere tamanho e SHA-256 de cada arquivo. A omissão de r2 é deliberada. Cada titular recebe 404 quando tenta baixar a entrega da outra conta. Antes de avançar o relógio, substitua o bloco de r1 de cada conta pelo da outra no emulador. A leitura e a restauração devem apontar dano, sem criar r5. A outra conta deve continuar lendo r1. Reponha o bloco original e confirme que a revisão volta a abrir. Após avanço controlado do relógio em pouco mais de 24 horas, o serviço retira as entregas e seus blocos. A revisão na conta continua acessível.
3. **Transferência.** O primeiro par de emuladores termina. O controlador retém uma referência SHA-256 por seleção e envia essas duas referências ao destino fora dos arquivos. Apenas o papel A ou B liga cada lote à nova conta de teste. Os tokens e os identificadores de origem ficam fora do manifesto. A conferência rejeita a troca de dois lotes internamente íntegros ou a alteração de um nome depois de fixada a referência. A falha ocorre antes de gravar.
4. **Destino.** O segundo par começa vazio. O ensaio interrompe a primeira tentativa dentro da transação, depois de preparar r1 e r3. Confere a ausência dos registros e dos blocos. A tentativa completa publica cada seleção em uma transação própria e recusa uma nova gravação sobre o mesmo destino. A API devolve r4, r3 e r1, com r2 indisponível. A restauração de r3 cria r5. Repetir o mesmo pedido retorna r5.
5. **Integridade.** A cópia importada de r1 passa a ter resumo. Trocar integralmente seu conteúdo pelo da outra conta provoca o erro `revision_damaged` e impede exportar essa revisão. O ensaio repõe os bytes íntegros. Quando o dano atinge apenas um bloco temporário, o primeiro download responde 404. A fila registra falha, remove os blocos e deixa de oferecer o arquivo. Repetir o identificador da operação preserva o resultado. Uma nova operação sobre a mesma revisão produz os bytes corretos. As [provas de concorrência](../../tests/api/jobs/replica.test.ts) inserem um cancelamento ou o vencimento entre a autorização e a atualização da entrega. Uma interrupção da leitura do banco permite repetir o download sem invalidar uma réplica boa.
6. **Descarte.** O envio da obra A para a lixeira revoga a entrega. A exclusão confirmada remove o histórico e seus blocos. A entrega B permanece íntegra. Encerrar a conta B no emulador elimina a fila, a obra e os objetos dessa conta, invalida a sessão e conserva a outra obra de A. O controlador remove a pasta temporária e verifica sua ausência ao final.

O [teste com os dois pares](../../tests/api/recovery.emulator.test.ts) usa o [controle esparso](../../tests/api/recovery-operational.ts). A escrita direta no Firestore fica restrita a esse código de teste. A API pública continua restaurando uma revisão por vez. As rotinas de leitura, autorização, reexportação, restauração comum e descarte são as do serviço. O [manifesto](../../tools/qa/recovery.ts) mantém a variante v1 com revisões consecutivas e aceita seleções v2 anteriores, sem os novos campos opcionais.

## Evidência da correção

| Prova | Observação |
| --- | --- |
| [Primeiros nove controles](https://github.com/dellanio/solanomusic/actions/runs/52305437302/job/161762484068) | O ensaio local reproduziu nove falhas, incluindo o diagnóstico de r18 como r2, a rejeição dos novos marcos e a oferta de um arquivo danificado como pronto. Após a correção, 832 testes gerais e o roteiro sequencial passaram. |
| [Troca do lote completo](https://github.com/dellanio/solanomusic/actions/runs/52306553158/job/161766260208) | A cópia alheia era aceita nos dois ensaios do mesmo controle. As outras 832 provas gerais passaram. |
| [Transferência esparsa completa](https://github.com/dellanio/solanomusic/actions/runs/52307175294/job/161768377740) | Passaram 833 testes gerais, 123 de navegador, 14 de conta e o ensaio ampliado. A origem levou 8.049 ms e o destino, 8.297 ms. O controlador confirmou a ausência da pasta temporária. |
| [Leitura concorrente ou interrompida](https://github.com/dellanio/solanomusic/actions/runs/52308285684/job/161772106082) | A etapa de testes gerais passou com três controles adicionais. O cancelamento e a expiração prevaleceram sobre a verificação de dano. Uma indisponibilidade passageira permitiu baixar a mesma entrega depois. |

## Limites e decisão

**Aprovar o ensaio isolado e repetir em homologação autorizada antes da liberação do serviço.** O resultado atesta a recuperação lógica destes controles em ambiente local. A homologação de contas reais, o consentimento no Drive e a recuperação da infraestrutura continuam pendentes.

Os resumos detectam danos acidentais. O vínculo por referência depende da integridade do controlador e do instante em que ele lê os manifestos. Ele não autentica um fornecedor externo. Na origem, o [recibo de gravação](recuperacao-e-historico.md#conferência-de-recibos-antigos) permite detectar a troca quando identifica o conteúdo. As restaurações sem resumo do arquivo e os históricos sem vínculo de conteúdo ainda podem aceitar outra versão válida da mesma obra. As conferências internas do formato e a comparação com os dados de controle continuam necessárias.

A transação do controle esparso reúne apenas três revisões pequenas o bastante para caber juntas no emulador. A restauração sequencial original continua exigindo conferir as etapas e repetir as operações com os mesmos identificadores em caso de interrupção. Não há transferência de credenciais, fila de trabalho, recibos de chamadas, configurações da biblioteca, arquivos do Drive ou rascunhos restritos ao aparelho.

Os prazos medidos incluem o início e o fim dos emuladores, a geração dos controles e as falhas intencionais. As metas propostas de perder no máximo 24 horas de dados e restaurar a infraestrutura em até quatro horas dependem de um ensaio autorizado de cópias remotas, retenção e restauração. O prazo de 24 horas da fila regula apenas entregas temporárias. A remoção da pasta privada usa o encerramento normal do controlador, inclusive quando uma etapa falha. Uma queda abrupta da máquina pode interromper a limpeza.
