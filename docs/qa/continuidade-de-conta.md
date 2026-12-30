# Continuidade de edição e troca de conta

A suíte de integração abre o editor em Chrome, usa identidades sintéticas e lê
as revisões diretamente pela API local depois das ações na interface. Cada
aparelho é um contexto de navegador com armazenamento próprio. Duas abas do
mesmo aparelho compartilham o contexto.

## Executar o controle isolado

No ambiente de desenvolvimento com as dependências instaladas, use Chrome,
Java e a CLI do Firebase configurados para os emuladores do repositório.
A variável `CHROME_PATH` permite escolher o executável. Na ausência dela a
suíte abre o canal Chrome instalado.

```sh
firebase emulators:exec --project demo-solano --only auth,firestore 'npx vitest run tests/integration/continuity.browser.test.ts'
npx vitest run tests/web/drive/project-integrity.test.ts tests/web/storage/continuity.test.ts
```

Sem os dois emuladores ativos, o Vitest ignora a suíte de continuidade.
Confira se os 16 cenários de continuidade rodaram, incluindo os três formatos em I04. O comando mais amplo
`npm run test:emulators` também executa os roteiros anteriores da API e da
janela de login. Esse último roteiro usa o carregador público de scripts
`gapi.iframes`. Para a verificação isolada, execute apenas os comandos acima.

| Caso | Ação e conferência |
| --- | --- |
| I01 | Recusar a autorização do Drive, criar a partitura, salvar na conta e baixar o projeto. Comparar com a revisão lida pela API e conectar o Drive depois. A autorização pede apenas `drive.file`. |
| I02 | Sem rede, inserir nota e letra na voz 2, alterar o título e fechar a página após a confirmação local. Retomar antes de reconectar. Conferir um único envio, a revisão 2, a nota e sua letra em português. Simular também a perda do recibo depois de um envio iniciado. |
| I03 | Abrir a revisão 1 em duas abas, confirmar a primeira e decidir pela cópia na segunda. Digitar duas alturas diferentes no mesmo compasso. Conferir a comparação, a nota de cada versão e o histórico da original. |
| I04 | Interromper a resposta depois que o Drive de controle guarda o arquivo. Reautorizar por gesto e conferir o pedido anterior. Se houve edição externa sem resumo dos bytes, exigir uma decisão e conservar os dois arquivos editáveis. Repetir com MIDI, baixar os mesmos bytes e confirmar a revisão 1 depois da edição da revisão 2, sem gerar outra tarefa. |
| I05 | Deixar um rascunho pendente em aparelho confiável, sair e entrar com outra conta. Voltar à página anterior pelo histórico do navegador. Conferir tela, lista, revisão, recibo e tarefa com download pronto. A conta inicial ainda deve conseguir retomar seu rascunho. Em aparelho de uso comum, conferir o aviso de perda, baixar a edição em memória e verificar a saída após recarregar. |
| I11 | Abrir o arquivo nativo em outro aparelho. Comparar vozes, ligaduras, TAB, partes, instrumentos e quebras. Restaurar a revisão 2 na 6 e a 5 na 7, mantendo a sequência anterior acessível. |

## Limpeza na presença de outra aba

O controle adicional de I03 usa um navegador com duas abas e uma identidade sintética. A segunda aba vê a opção **Retomar** enquanto a primeira está sem rede. Só depois da confirmação da revisão 2 na primeira aba é que a segunda abre o rascunho. Assim, as duas passam a usar a mesma cópia de trabalho.

1. Interromper a conexão e mudar o título na segunda aba. Aguardar a gravação local.
2. Na primeira aba, usar **Conta e sincronização** e **Limpar cópias confirmadas**. Confirmar a limpeza e editar o título.
3. Fechar ambas e reabrir ainda sem rede. As duas edições devem oferecer **Retomar**. O histórico da conta deve continuar nas revisões 2 e 1.

A limpeza confere se a cópia ainda corresponde à edição aberta. Quando a outra aba já gravou, a próxima edição ganha um identificador local próprio. A obra e a revisão de base continuam as mesmas. O [teste de armazenamento](../../tests/web/storage/continuity.test.ts) compara o conteúdo e o identificador do pedido da outra aba, inclusive quando a resposta de um envio se perdeu. A [prova com emuladores](../../tests/integration/continuity.browser.test.ts) cobre a reabertura pelo editor.

## Como distinguir uma nova revisão de um reenvio

- Uma operação que ainda está na fila reúne as edições do aparelho. A primeira
  tentativa congela o conteúdo e registra esse estado na mesma transação local.
  Se a transação for interrompida, o editor conserva o rascunho e não o envia.
- Quando o pedido pode ter chegado à conta, a próxima tentativa repete o
  identificador, a base e o conteúdo já enviados. Uma edição posterior só segue
  depois do recibo. O editor aplica esse cuidado também a registros antigos
  sem a indicação de que o pedido ainda estava na fila.
- Na gravação, na renomeação e nas restaurações de histórico e do Drive, o
  cliente exige a revisão imediatamente posterior à base do pedido. Se o
  servidor indicar uma revisão de origem, o número deve coincidir com a
  restauração solicitada no histórico. Recibos antigos podem omitir esse
  campo. Os [testes de conta](../../tests/web/account.test.ts) verificam as
  respostas incompatíveis sem utilizar uma conta do Google.
- Para confirmar um arquivo reencontrado, o cliente confere a reserva conhecida,
  o projeto, a revisão, o pedido, o tamanho e o resumo SHA-256 dos bytes locais.
  Se o Drive não informar o resumo, o cliente lê o conteúdo com limite igual ao
  tamanho local. Uma cópia modificada ainda pode ser aberta separadamente. A
  opção **Criar outra cópia** conserva a alteração externa. Ao criar outra
  cópia da mesma revisão na sessão, o nome recebe um número. Se a resposta
  ao novo envio também se perder, uma nova tentativa confere a reserva dessa
  cópia e conserva seu nome.

## Limites da prova

A suíte `continuity.browser.test.ts` usa um build temporário que troca o
seletor de conta por uma credencial do Auth local. O SDK gerencia a sessão.
A API e o Firestore usam o projeto de demonstração. As requisições de
navegador ficam limitadas ao endereço de loopback. A autorização e o envio do
Drive usam um serviço de controle em memória, capaz de guardar o arquivo e
responder com 401. Não há acesso ao Drive de uma pessoa.

Na reabertura sem conexão, o servidor local ainda fornece o editor. O roteiro
interrompe as rotas do Auth e da API e usa o protocolo de depuração do Chrome
para reproduzir o estado de rede do navegador. Essa condição mede a recuperação
do rascunho com sessão persistente. A instalação ou atualização do editor e o
funcionamento do seletor externo do Google em produção exigem conferências próprias.

## Evidências

A [primeira prova dos arquivos](https://github.com/dellanio/solanomusic/actions/runs/52284014850/job/161690920935)
detectou seis falhas na confirmação de uma cópia. A [prova da fila](https://github.com/dellanio/solanomusic/actions/runs/52285075502/job/161694435001)
também mostrou o envio de uma versão intermediária antes da última edição.
Nessas rodadas o roteiro de entrada no Chrome ainda parava na autenticação de controle.

Na [rodada com o editor em loopback](https://github.com/dellanio/solanomusic/actions/runs/52288005940/job/161704269255)
passaram os sete cenários então cobertos no navegador, as seis provas de
integridade e as cinco da fila. A [conferência adicional](https://github.com/dellanio/solanomusic/actions/runs/52289106139/job/161707942744)
confirmou a recuperação da nota e da letra na voz 2 e a troca de conta pelo
histórico, mas mostrou duas cópias com o mesmo nome após uma alteração externa.

Na [prova de reautorização da segunda cópia](https://github.com/dellanio/solanomusic/actions/runs/52290291529/job/161711952167)
o Chrome já distinguiu os nomes corretos. Duas provas isoladas mostraram que,
ao recuperar o novo envio, o programa ainda consultava a versão externa da
primeira cópia. Isso interrompia a confirmação mesmo quando o Drive já tinha
recebido o segundo arquivo.

Na [execução após o ajuste](https://github.com/dellanio/solanomusic/actions/runs/52291611980/job/161716281917),
passaram as nove provas de integridade, as cinco da fila e os oito cenários do
Chrome. A confirmação da segunda cópia funciona inclusive antes de ela aparecer
na busca do Drive de controle. Em aparelho compartilhado, o aviso permite baixar
a edição em memória antes de sair. A próxima pessoa não recebe a sessão nem o
rascunho anterior.
