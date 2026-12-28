# Biblioteca, histórico e cópias

## Antes da aula

1. Abra a partitura. Clique na marca **SolanoMusic** e escolha **Histórico → Guardar versão** antes de mudar a tonalidade ou recortar um exercício. O navegador mantém até dez pontos por obra, conforme o espaço disponível.
2. Após editar, volte ao histórico e escolha **Restaurar como cópia**. A obra atual permanece com o mesmo nome e conteúdo. A versão escolhida abre com outro identificador e o sufixo “(cópia)”.
3. Na versão web compilada, escolha **Biblioteca → Preparar aula offline**. Extraia o ZIP, abra `SolanoMusic.html` e importe `Partitura.solano` por **Abrir .solano**. Teste no aparelho da aula antes de sair. O arquivo baixado pode ser lido por quem tiver acesso à pasta. Para distribuir apenas a folha, use **Exportar → Imprimir ou salvar em PDF**.
4. Exporte o projeto editável depois de editar offline. Importe essa cópia no aparelho de destino. O navegador pode apagar dados locais ao limpar o armazenamento, remover o perfil ou encerrar uma janela privada.

![Biblioteca e ferramentas de aula no computador](qa/conta-desktop.png)

## Quando o ambiente tem login

**Conta** abre pela nuvem na barra superior. Sem configuração, a tela informa **Modo local**. O acesso ao endereço privado da prévia é independente do login do editor.

- Em um aparelho compartilhado, entre sem marcar a caixa. O rascunho da conta fica em memória. Antes de fechar a aba, confirme a revisão ou baixe o projeto. A biblioteca local sem login é compartilhada por todos que usam o mesmo perfil do navegador.
- Em um aparelho pessoal, marque a caixa para manter a sessão e os rascunhos no navegador. Esses dados ficam em IndexedDB, sem criptografia adicional pelo aplicativo. Para retomar um envio após fechar a aba, entre na mesma conta no mesmo perfil com a caixa marcada. Escolha **Alterações pendentes → Retomar**. Se a API estiver indisponível, uma cópia local já confirmada pode ser aberta enquanto o editor e a sessão estiverem disponíveis.
- A entrada não transmite partituras locais. Para migrar uma obra de forma explícita, exporte o projeto, entre e use **Abrir .solano**. A importação cria uma nova obra. Ao sair, a tela volta à biblioteca local e à sua última partitura sem login.
- Se duas abas alterarem a mesma base, confira os títulos, datas e compassos indicados. **Manter as duas versões** cria outra obra com sua edição e preserva a revisão aceita pelo servidor. **Baixar minha edição** permite guardar uma cópia antes da decisão.
- O histórico da conta exibe revisões confirmadas. **Restaurar** e a confirmação criam uma revisão nova. O histórico anterior permanece disponível.

## Salvar no Google Drive

**Exportar → Google Drive** e a aba **Drive** abrem a mesma tela. A permissão é separada do login. Para salvar, confirme a revisão na conta e selecione **Conectar Google Drive** com o mesmo e-mail. Recusar mantém a biblioteca disponível. A opção **Salvar cópia no Drive** envia um arquivo `.solano` para **Meu Drive**. Um novo envio da mesma revisão durante a sessão reaproveita o pedido. Se a cópia conhecida mudou fora do editor, a interface oferece outra cópia e preserva a anterior.

A aba **Conta** distingue o que existe no aparelho, a revisão aceita pela conta e a última cópia confirmada no Drive nesta sessão. Abrir um arquivo do Drive cria uma obra independente. Desconectar interrompe o acesso local. A revogação completa é feita nas permissões da Conta Google. O seletor de pasta e a abertura de arquivos externos via Google Picker ficam para uma etapa posterior.

## Ambiente de desenvolvimento

O editor local dispensa credenciais. As dependências travadas do Firebase exigem Node.js 24.12.0 ou superior, inclusive em worktrees do Orca. Para testar o fluxo completo com identidades fictícias, instale Node.js 24.24.0, JDK 21 e Chrome. O comando de emuladores abaixo sobe Authentication e Firestore apenas na interface local. A primeira execução baixa a CLI e o emulador. O popup do provedor simulado ainda carrega scripts públicos de `apis.google.com`.

```sh
npm ci --ignore-scripts --engine-strict
npm run check
npm run build
npm run test:web
npx --yes firebase-tools@15.40.0 emulators:exec --project demo-solano --only auth,firestore 'npm run test:emulators'
```

Para experimentar manualmente, abra três terminais na raiz do projeto. O primeiro executa os emuladores. O segundo inicia a API vinculada a essas portas. O terceiro inicia o editor. Os valores de demonstração servem apenas para esse ambiente local.

```sh
# Terminal 1
npx --yes firebase-tools@15.40.0 emulators:start --project demo-solano --only auth,firestore

# Terminal 2
GOOGLE_CLOUD_PROJECT=demo-solano ALLOWED_ORIGINS=http://127.0.0.1:5173 \
 FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 npm run api

# Terminal 3
VITE_FIREBASE_API_KEY=demo-solano VITE_FIREBASE_PROJECT_ID=demo-solano \
 VITE_FIREBASE_APP_ID=1:1234567890:web:demo VITE_FIREBASE_AUTH_DOMAIN=demo-solano.firebaseapp.com \
 VITE_FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 VITE_API_URL=http://127.0.0.1:8800 \
 VITE_GOOGLE_DRIVE_CLIENT_ID='' npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

Abra [o editor local](http://127.0.0.1:5173). O pacote offline exige o HTML de produção. Para testá-lo use `npm run build` e `npm run preview` sem as variáveis do emulador.

## Ativação em um ambiente real

1. Use um projeto Firebase dedicado. Registre um aplicativo Web, habilite o provedor Google e inclua o domínio do editor nos domínios autorizados do Authentication. Crie o banco Firestore padrão e valide a região e o orçamento. As regras incluídas bloqueiam o acesso direto de clientes ao banco inteiro. **Não substitua as regras de um projeto compartilhado.** O Admin SDK usa as permissões da identidade do servidor.
2. Revise `firestore.rules` e `firestore.indexes.json` no ambiente de homologação. A isenção de índice se aplica ao campo binário `solanoChunks.bytes`. A API armazena revisões completas em blocos de até 768 KiB. Defina política de retenção, cotas, exclusão de conta, alertas e limites de custo antes de abrir inscrições.
3. O serviço HTTP usa o [Dockerfile](../Dockerfile) e o comando `npm run api`. Configure `GOOGLE_CLOUD_PROJECT` e `ALLOWED_ORIGINS` com origens HTTPS exatas, separadas por vírgula, sem caminho ou barra final. No Cloud Run, use a identidade do serviço com acesso mínimo para ler usuários do Firebase Auth e operar os documentos no Firestore. Atribua as permissões no ambiente. O processo usa credenciais padrão, sem arquivo de chave integrado à imagem. A porta vem de `PORT`. A borda HTTPS deve encaminhar o bearer do Firebase e permitir a pré-verificação CORS. Confira `GET /healthz` e a rejeição de `GET /scores` sem token.
4. No build web, preencha apenas os quatro identificadores públicos do Firebase e `VITE_API_URL` do [modelo](../.env.example). Cada variável `VITE_*` é visível no HTML. Nunca inclua chaves privadas, segredos OAuth, tokens ou credenciais administrativas. Remova todas as variáveis de emuladores antes de compilar. O editor em arquivo local desativa a autenticação.
5. Para o Drive, ative a API Google Drive no projeto, configure a tela de consentimento com o escopo `drive.file`, cadastre os usuários de teste e autorize a origem JavaScript do editor no cliente OAuth Web. Informe só o ID em `VITE_GOOGLE_DRIVE_CLIENT_ID`. Recompile e teste em HTTPS. O cliente solicita o consentimento após ação da pessoa e verifica a identidade retornada pelo Drive.
6. Antes de liberar, execute a [verificação de homologação](qa/fase-3.md) com duas contas de teste, em dois dispositivos. Esta entrega não cria infraestrutura paga.

## Contrato da biblioteca

| Método e caminho | Uso |
| --- | --- |
| GET /scores | Obras do UID autenticado |
| GET /scores/:id | Última revisão e projeto |
| GET /scores/:id/revisions | Histórico de revisões |
| GET /scores/:id/revisions/:n | Leitura de uma revisão específica |
| POST /scores/:id/revisions | Recebe `project`, `base` e `operationId` |
| POST /scores/:id/restore | Recebe `from`, `base` e `operationId` |

O servidor verifica o token de ID do Firebase, sua revogação e o provedor Google. O UID vem do token. Um pedido repetido recebe o mesmo recibo. Mudanças sobre base desatualizada retornam 409. Obras de terceiros e ausentes retornam 404. O projeto tem limite de 8 MiB e a requisição JSON também possui limite de tamanho. Há uma fila por conta e cópia de trabalho. O aceite de uma operação anterior não confirma edições posteriores.

## Referências técnicas

- [Autenticação com Google](https://firebase.google.com/docs/auth/web/google-signin), [persistência no navegador](https://firebase.google.com/docs/auth/web/auth-state-persistence) e [validação do token no servidor](https://firebase.google.com/docs/auth/admin/verify-id-tokens).
- [Emulador de Authentication](https://firebase.google.com/docs/emulator-suite/connect_auth) e [emulador do Firestore](https://firebase.google.com/docs/emulator-suite/connect_firestore).
- [Escopos de acesso ao Drive](https://developers.google.com/workspace/drive/api/guides/api-specific-auth), [autorização com token](https://developers.google.com/identity/oauth2/web/guides/use-token-model) e [envio de arquivos](https://developers.google.com/workspace/drive/api/guides/manage-uploads).
