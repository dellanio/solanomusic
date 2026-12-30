# Recuperar uma obra e conferir o histórico

Este roteiro complementa a [continuidade entre contas e aparelhos](continuidade-de-conta.md) e o [preparo de aula](aula-offline.md). Cobre os fluxos de recuperação das páginas 37 e 38 com obras sintéticas, duas identidades de teste e uma cópia externa alterada. A conta e o Drive de uma pessoa ficam fora do ensaio.

## Diante de uma revisão danificada

1. Na biblioteca, abra a obra. Se o servidor confirmar um dano, confira o número da revisão e a data da última versão íntegra. Uma falha de rede ou de sessão interrompe a busca.
2. Use **Baixar diagnóstico** para guardar o código do problema, o número afetado e o número recuperável. O JSON não leva título, autoria, identificação da pessoa ou conteúdo musical.
3. **Baixar revisão íntegra** salva o projeto editável. **Recuperar como nova obra** cria outro identificador. A obra anterior e seu histórico continuam na conta.
4. Se não houver revisão recuperável, confira os arquivos `.solano` já baixados. O modo visitante pode oferecer **Recuperar marco como cópia** quando há um marco local íntegro. A lixeira fica fora dessa busca.

A prova I11 remove um bloco de cada uma das revisões 3 e 2 no Firestore local. Em 360 px, o navegador encontra a revisão 1, valida o diagnóstico e o download e cria outra obra. A abertura da revisão 3 original continua indicando dano. Os testes de API também trocam dois arquivos válidos com o mesmo título e identificador.

O servidor vincula novas revisões aos bytes do arquivo por SHA-256. Na ausência desse resumo, a API mantém as verificações do arquivo, do identificador e do título e consulta o recibo quando há uma referência utilizável. Quando o índice de uma revisão é inválido, o histórico ignora esse registro e mantém seus blocos isolados.

## Quando a confirmação se perde

Se a restauração de r1 sobre r2 criou r3, a perda da resposta não exige uma nova cópia. A mesma operação recebe de volta o número e a data de r3, inclusive depois de a limpeza apagar r1. Vale também quando outra tentativa terminou durante a leitura de r1. Uma nova operação continua dependendo de uma origem disponível.

- A API confere, na mesma transação, a conta, a obra, o pedido, o recibo e o índice de destino. A lixeira e o encerramento da conta continuam bloqueando a confirmação.
- Para confirmar uma gravação ou restauração, o destino precisa continuar no histórico. Se for uma versão antiga já removida ou vencida, a API devolve 404. Se o recibo contradiz o índice, a operação falha. Reutilizar o identificador com outra intenção resulta em conflito.
- A confirmação atesta que a gravação foi registrada. Abrir a obra ainda exige a verificação dos blocos e do conteúdo.
- Se a limpeza encontrar um recibo sem vínculo confiável, preserva esse registro para revisão e elimina os blocos da revisão vencida cujo índice foi validado. As outras revisões continuam acessíveis. O encerramento da conta inclui os recibos remanescentes.

Os [testes de reenvio](../../tests/api/privacy/retry-restore.test.ts) cobrem perda de confirmação, concorrência, retenção, corrupção e isolamento. Os [testes de histórico](../../tests/api/privacy/history.test.ts) verificam a limpeza com recibo incompleto, divergente ou órfão. O [ensaio de recuperação](../../tests/api/recovery.emulator.test.ts) avança o relógio de teste no segundo par de emuladores, confirma a remoção dos blocos de r2 e exige que o reenvio retorne r4 com a data original. O prazo real e a recuperação na infraestrutura contratada permanecem em validação.

## Conferência de recibos antigos

[PR #65](https://github.com/dellanio/solanomusic/pull/65) · [Casos de API](../../tests/api/privacy/legacy-receipt.test.ts) · [Recuperação operacional](recuperacao-operacional.md)

| Referência encontrada | Conferência antes de devolver o projeto |
| --- | --- |
| Resumo do arquivo | Comparar os bytes do arquivo com o resumo registrado no índice. Não consultar os recibos. |
| Operação indicada e gravação comum | Consultar o recibo no caminho da obra do titular autenticado. Conferir revisão, data, origem e conteúdo do pedido original. Uma referência explícita com recibo ausente ou divergente indica dano. |
| Operação indicada e restauração | Conferir a intenção de restaurar a revisão indicada. O recibo não vincula os bytes. A origem pode já ter expirado. |
| Primeira revisão sem operação indicada | Procurar o recibo pelo número da revisão no caminho do titular. Se existir, conferir a gravação. Sem recibo, permanecem as verificações internas do arquivo e do índice. |
| Revisões seguintes sem operação indicada | Preservar a leitura anterior. Os primeiros registros de restauração não distinguiam a origem. Falta uma referência de conteúdo independente. |

O [servidor inicial](https://github.com/dellanio/solanomusic/blob/ef9feae786eb845fbc36e2974298d54317cd3791/src/api/scores.ts) registrava o pedido com a revisão da conta que antecedeu a gravação. O [histórico nomeado](https://github.com/dellanio/solanomusic/commit/ba155436ced5c7fb1d8168502838e3cccc04d004) passou a gravar a operação e a origem das restaurações. A [vinculação do arquivo](https://github.com/dellanio/solanomusic/commit/2a169900ecc468bb6fb2bd45792ee1ef6e7c3275) acrescentou o resumo dos bytes. O novo leitor preserva a ordem dos campos do pedido original ao conferir o recibo. A normalização de leitura não precisa produzir a mesma ordem.

Uma troca de arquivo detectada retorna `revision_damaged` na leitura, restauração e nova exportação. O cliente pode buscar uma revisão anterior. Uma indisponibilidade do banco interrompe a consulta sem concluir que o arquivo está danificado. O leitor confere novamente o acesso e os dados do índice antes de entregar a revisão. A consulta não migra nem sobrescreve os originais.

Na prova local anterior à correção, 16 dos 17 controles falharam. A restauração sem identificação da origem continuou abrindo. Os testes [6611db80](https://github.com/dellanio/solanomusic/commit/6611db80a4c56bf39a8545c240f0f64c93a7e37d) passaram na etapa `npm run check` do [Actions](https://github.com/dellanio/solanomusic/actions/runs/52577435103/job/162685234375) após a correção [de870ada](https://github.com/dellanio/solanomusic/commit/de870ada00441c185f5ddb36615fc53e0d330632). O ensaio usa somente dados sintéticos e não valida a infraestrutura de produção.

## Decisões em caso de conflito

| Condição | O que conferir |
| --- | --- |
| Duas abas | A comparação exibe conta de edição, títulos, horários, autoria musical, total de compassos e posições alteradas. **Manter as duas versões** conserva a gravação já confirmada e abre outra obra. A conta identifica o editor autenticado. Composição e arranjo vêm dos créditos da partitura. |
| Revisão nomeada | O nome continua no histórico quando um marco é gravado. As revisões anteriores sem nome seguem a janela móvel de 30 dias. A revisão atual e as nomeadas permanecem disponíveis. Restaurar cria uma revisão adicional. |
| Mudança estrutural | Na conta, a transação marca a versão confirmada anterior à alteração da estrutura. O modo visitante registra a edição anterior à aplicação. Abrir a prévia não cria um marco. |
| Importação | A importação abre uma obra independente. Quando há revisão confirmada, o editor solicita um marco na obra anterior. A API confere proprietário e base. Se a solicitação falhar, a leitura do arquivo local continua e o editor avisa. |
| Histórico de visitante | O navegador mantém até dez marcos por obra. Se um estiver inválido, os íntegros continuam recuperáveis. O editor preserva o registro danificado e recusa gravar por cima do conjunto. |
| Sessão expirada | Uma fila em memória continua ligada ao mesmo proprietário, mesmo após duas expirações antes da retomada. A entrada de outra pessoa não recupera nem envia a edição anterior. Fechar a aba ou sair explicitamente pode descartá-la. |
| Encerramento da conta | A aplicação verifica rascunhos antes e depois da confirmação de identidade. Edições pendentes bloqueiam o encerramento. Um registro danificado exige confirmação própria de descarte. A inspeção de uma sessão pessoal anterior usa apenas a identidade da conta que pediu o encerramento. |

## Drive simulado

A resposta de falta de espaço preserva a conexão e oferece o download local. Falta de permissão sobre um arquivo permite escolher outro. A perda do escopo autorizado exige nova conexão por gesto. O teste também distingue arquivo removido ou indisponível, limite temporário de solicitações e indisponibilidade do serviço. Uma resposta com várias razões é examinada sem reproduzir a mensagem privada do provedor.

Ao abrir, o cliente compara a identificação do arquivo, a versão selecionada e o projeto que recebeu. Se o Drive fornecer o SHA-256 da versão atual, os bytes precisam conferir. Uma alteração externa legítima pode deixar o resumo inicial desatualizado.

O cenário I04 usa dois projetos diferentes com o mesmo número de revisão na cópia e na conta. Cancelar a comparação preserva ambos. Abrir como nova obra troca o identificador. **Restaurar como nova revisão** exige outra confirmação, usa a revisão da conta como base e deixa o arquivo do Drive intacto. A repetição do mesmo pedido recebe o mesmo resultado. Uma gravação concorrente com outra operação e base antiga recebe conflito.

## Reproduzir em ambiente isolado

Use Node e as dependências do projeto, Chromium, Java e a CLI do Firebase. Configure `CHROME_PATH` quando o executável não estiver no canal padrão. No ensaio local, Auth e Firestore usaram endereços de loopback com portas próprias. O comando abaixo usa as portas do arquivo de configuração do repositório.

```sh
npm run typecheck
npm test -- --maxWorkers=2
npx vite build
npx vitest run --no-file-parallelism --hookTimeout=35000 \
  tests/web/history-recovery.browser.test.ts tests/web/library.browser.test.ts \
  tests/web/library-catalog.browser.test.ts tests/web/measures.browser.test.ts \
  tests/web/import.browser.test.ts tests/web/lesson.browser.test.ts
firebase emulators:exec --project demo-solano --only auth,firestore \
  'npx vitest run --no-file-parallelism tests/integration/continuity.browser.test.ts tests/api/firestore.emulator.test.ts'
```

O ensaio usa o seletor de identidade sintético de `tests/integration/continuity/auth-local.ts`. O serviço de Drive do teste fica em memória. Os dados de autenticação ficam no ambiente de teste. O controle de encerramento usa autenticação simulada e IndexedDB de teste, inclusive para simular uma edição simultânea. Não executamos fechamento de contas reais, consentimento do Google em produção, escolha de pastas externas ou uma restauração operacional de backups.

## Resultado local

A verificação de tipos e a compilação passaram. Na suíte sem navegador, 823 testes passaram e cinco ficaram de fora por dependerem de emuladores. A execução com Auth e Firestore locais cobriu quatro desses testes de API e nove cenários de continuidade no Chromium. O cenário I11 passou outra vez com as verificações finais do marco anterior à importação. Outros 15 testes de navegador passaram sem conta. A quinta prova que requer emuladores trata de restauração operacional e ficou fora deste ensaio.
