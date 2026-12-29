# SM-29 · Recuperar o acesso ao Drive após espera sem resposta

**29 de dezembro de 2026 · Em validação** · Dependência 22 · Complemento de I01

Ao escolher **Conectar Google Drive** na biblioteca, a janela de autorização podia ficar sem resposta indefinidamente. A biblioteca aguardava a conclusão para desbloquear as abas e permitir fechar o painel. A mesma espera podia ocorrer durante a identificação da conta.

## Comportamento esperado

A tentativa admite até três minutos para o consentimento, como o seletor de pastas. Após a autorização, o Drive tem mais 25 segundos para responder a `/about`, incluindo a leitura do corpo. O segundo prazo segue o limite de requisição do cliente da conta. Se o tempo acabar, o editor avisa “A conexão com o Drive demorou demais. Tente novamente.” A pessoa pode repetir a tentativa. O aplicativo ignora respostas antigas. Uma janela do Google que permaneça aberta pode ser fechada manualmente.

O limite de tempo cancela apenas a tentativa em curso. A pasta escolhida e as reservas de envio ficam disponíveis na sessão. Encerrar a sessão continua descartando esses dados.

## Provas locais

Em Node.js 24.24.0, com relógio controlado e respostas simuladas de autorização, seleção de pasta e HTTP, execute `npm test -- tests/web/drive/consent.test.ts`. Antes do ajuste, cinco dos seis cenários falharam por espera pendente. Após o ajuste, todos passaram.

| Cenário em [consent.test.ts](../../tests/web/drive/consent.test.ts) | Resultado verificado |
| --- | --- |
| Autorização sem resposta | A primeira tentativa expira. Um retorno tardio não inicia a identificação. Uma nova autorização funciona. |
| Atraso nos cabeçalhos de `/about` | A requisição é abortada. O acesso da segunda tentativa continua ativo quando a primeira responde. |
| Atraso na leitura do corpo | O mesmo limite vale até o fim da leitura. A resposta tardia não troca o acesso ativo. |
| Fechamento do pop-up ou saída durante o consentimento | A espera termina imediatamente, sem consulta ao Drive. |
| Saída durante a identificação | A espera termina mesmo se o serviço ignorar o cancelamento. A resposta tardia não reconecta a conta. |
| HTTP 401 depois de reservar a cópia | Após a espera expirar, uma nova tentativa usa a mesma pasta, o mesmo ID e os mesmos metadados. Apenas uma chamada reserva o ID. As duas tentativas de criação recebem 401 neste teste. |

A regressão `npm test -- tests/web/drive` passou com 65 testes em sete arquivos. A verificação `npm run typecheck` passou.

## Homologação pendente

Em ambiente autorizado, repetir I01 e deixar a janela de consentimento sem resposta. Conferir o aviso, fechar o painel, editar e baixar a obra. Conectar novamente, confirmar apenas o escopo `drive.file` e verificar o destino de uma cópia pendente. A prova isolada acima usa apenas Node. A [verificação complementar](drive-retomada.md) inclui o navegador com Auth e Firestore emulados. A validação com contas reais continua pendente.
