# Biblioteca, histórico e cópias

Abra **Minhas partituras** pela marca do editor ou por **Biblioteca**. A aba mostra as obras desta conta ou, sem login, as deste perfil do navegador. No celular, role o painel para ver as ações abaixo da lista. [Confira os casos de reprodução com dados de demonstração](qa/conta.md).

Se a outra janela não abrir, escolha **Entrar nesta aba** em uma instalação com [retorno do Google configurado](qa/retorno-google.md). Ao cancelar, a obra local continua disponível. Em aparelho compartilhado, deixe a opção de manter sessão e rascunhos desmarcada.

## Encontrar e organizar uma obra

- Em **Buscar partituras**, combine palavras do título, autoria, arranjo, instrumentos, pasta ou etiquetas. Escrever `sao joao` encontra a etiqueta “São João”. A busca aceita palavras em qualquer ordem e ignora maiúsculas e acentos.
- Na ficha da obra, use a estrela para marcar um favorito. Combine **Favoritos** com o filtro de pasta. **Limpar filtros** volta à lista completa. A miniatura resume até oito notas dos compassos iniciais para ajudar a reconhecer a obra.
- Em **Ações da partitura → Mover e etiquetar**, digite uma pasta ou escolha uma existente. Para retirar a obra da pasta, deixe o campo vazio. A lista mostra as pastas que ainda contêm obras. Cada obra pode ter uma pasta e até 16 etiquetas distintas, separadas por vírgulas. Guarde a organização sem mudar a revisão musical.
- No mesmo menu, **Renomear** grava o novo título, **Duplicar** abre uma obra independente e **Baixar .solano** baixa a edição escolhida. Duas obras podem ter o mesmo título. Confira a revisão e os instrumentos antes de escolher. **Modelos** abre o fluxo de criação de uma partitura.

## Antes da aula

1. Abra a partitura. Clique na marca **SolanoMusic** e escolha **Histórico → Guardar versão** antes de mudar a tonalidade ou recortar um exercício. O navegador mantém até dez pontos por obra, conforme o espaço disponível.
2. Após editar, volte ao histórico e escolha **Restaurar como cópia**. A obra atual permanece com o mesmo nome e conteúdo. A versão escolhida abre com outro identificador e o sufixo “(cópia)”.
3. Na versão web compilada, escolha **Biblioteca → Preparar aula offline**. Extraia o ZIP, abra `SolanoMusic.html` e importe `Partitura.solano` por **Abrir .solano**. Teste no aparelho da aula antes de sair. O arquivo baixado pode ser lido por quem tiver acesso à pasta. Para distribuir apenas a folha, use **Exportar → Imprimir ou salvar em PDF**.
4. **Ao editar em `SolanoMusic.html`, baixe o `.solano` atualizado antes de recarregar ou fechar a página.** Num dos ensaios, a página aberta diretamente pelo arquivo (`file:`) voltou com o armazenamento vazio. Importe a cópia editável para continuar a aula. No editor web, use o mesmo endereço e perfil de navegador. Limpar os dados do site, remover o perfil ou encerrar uma janela privada também pode apagar dados locais. Consulte a [prova de reabertura](qa/conta.md#reabertura-no-editor-web-e-no-arquivo-local).

Veja a biblioteca em [360 px](qa/telas/biblioteca-360.jpg) e em [1440 px](qa/telas/biblioteca-1440.jpg).

## Quando o ambiente tem login

**Conta** abre pela nuvem na barra superior. Sem configuração, a tela informa **Modo local**. O acesso ao endereço privado da prévia é independente do login do editor.

- Em um aparelho compartilhado, entre sem marcar a caixa. O rascunho da conta fica em memória. Antes de fechar a aba, confirme a revisão ou baixe o projeto. A biblioteca local sem login é compartilhada por todos que usam o mesmo perfil do navegador.
- Em um aparelho pessoal, marque a caixa para manter a sessão e os rascunhos no navegador. Esses dados ficam em IndexedDB, sem criptografia adicional pelo aplicativo. Para retomar um envio após fechar a aba, entre na mesma conta no mesmo perfil com a caixa marcada. Escolha **Alterações pendentes → Retomar**. Se a API estiver indisponível, uma cópia local já confirmada pode ser aberta enquanto o editor e a sessão estiverem disponíveis.
- A entrada não transmite partituras locais. Para migrar uma obra de forma explícita, exporte o projeto, entre e use **Abrir .solano**. A importação cria uma nova obra. Ao sair, a tela volta à biblioteca local e à sua última partitura sem login.
- Se duas abas alterarem a mesma base, confira os títulos, datas e compassos indicados. **Manter as duas versões** cria outra obra com sua edição e preserva a revisão aceita pelo servidor. **Baixar minha edição** permite guardar uma cópia antes da decisão.
- No **Histórico** da conta, selecione **Nomear** e escreva até 80 caracteres, como “Leitura coletiva”. **Restaurar** e a confirmação criam uma nova revisão com o conteúdo escolhido. O histórico conserva a revisão atual e as nomeadas enquanto a obra existir. As outras ficam disponíveis por 30 dias a partir de sua gravação. Remover o nome de uma revisão antiga pode fazê-la expirar imediatamente.

## Lixeira, dados e privacidade

Nos exemplos em [360 px](qa/telas/privacidade-360.jpg) e [1440 px](qa/telas/privacidade-1440.jpg), a nuvem da barra superior abre a aba **Conta**. Estes controles têm efeitos diferentes.

| O que deseja fazer | Como proceder e o que permanece |
| --- | --- |
| Retirar uma obra da lista | Na ficha, clique na lixeira e confirme o envio. Abra **Biblioteca → Lixeira** para recuperá-la em até 30 dias. Restaurar mantém a mesma revisão. O conteúdo deixa de estar disponível ao vencer o prazo. O descarte no serviço ocorre em lotes ao consultar a biblioteca ou a lixeira. |
| Apagar em definitivo | Na lixeira, confira o título, a revisão e o local. A exclusão definitiva exige digitar `EXCLUIR` e confirmar. A operação remove a obra e seu histórico daquele local. |
| Retirar cópias confirmadas do aparelho | Em **Conta → Limpar cópias confirmadas**, confira o aviso e confirme. A obra aberta continua no editor. As edições pendentes e a biblioteca da conta são preservadas. Para abrir novamente uma obra que saiu do aparelho, reconecte-se à internet. |
| Guardar os próprios dados | Em **Conta → Meus dados**, clique em **Baixar meus dados**. Guarde todos os volumes ZIP oferecidos. O `manifesto.json` lista a conta, a organização das obras, as revisões disponíveis, as edições pendentes desta sessão e a lixeira. Para incluir o **conteúdo** de uma obra na lixeira, restaure-a antes. Os arquivos editáveis ficam nas pastas `partituras` e `rascunhos`. |
| Encerrar a conta SolanoMusic | Confira as edições pendentes em cada aparelho, sincronize-as e guarde os arquivos. A opção **Encerrar minha conta** exige digitar `ENCERRAR` e entrar novamente com a mesma conta Google. A confirmação é irreversível. Remove os dados da conta no serviço, a identidade no SolanoMusic e as cópias daquela conta neste perfil do navegador. |

A Conta Google, os arquivos no Drive, os downloads e os dados locais em outros aparelhos permanecem sob seu controle. A retenção de backups externos ainda depende de definição operacional. As exportações temporárias na conta ficam disponíveis por até 24 horas. Guarde os seus ZIPs em uma pasta privada.

## Salvar no Google Drive

**Exportar → Google Drive** e a aba **Drive** abrem a mesma tela. A permissão é separada do login. Para salvar, confirme a revisão na conta e selecione **Conectar Google Drive** com o mesmo e-mail. Recusar mantém a biblioteca disponível. A opção **Salvar cópia no Drive** envia um arquivo `.solano` para **Meu Drive** ou para a pasta escolhida. Confira as permissões da pasta e o nome antes de confirmar. Para PDF, MIDI, MusicXML ou MP3, escolha a saída em **Exportar** e confira a revisão do recibo. Um novo envio da mesma revisão durante a sessão reaproveita o pedido. Se a cópia conhecida mudou fora do editor, a interface oferece outra cópia e preserva a anterior.

A aba **Conta** distingue o que existe no aparelho, a revisão aceita pela conta e a última cópia confirmada no Drive nesta sessão. Abrir um arquivo do Drive cria uma obra independente. Desconectar interrompe o acesso local. A revogação completa é feita nas permissões da Conta Google. O [Google Picker](qa/destino-drive.md) seleciona pastas. Uma tentativa de recuperação conserva a pasta do pedido original. A busca de outros arquivos externos pelo Picker continua pendente.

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
4. No build web, preencha os quatro identificadores públicos do Firebase e `VITE_API_URL` do [modelo](../.env.example). Cada variável `VITE_*` é visível no HTML. Nunca inclua chaves privadas, segredos OAuth, tokens ou credenciais administrativas. Remova todas as variáveis de emuladores antes de compilar. O editor em arquivo local desativa a autenticação.
5. Para o Drive, ative a API Google Drive no projeto, configure a tela de consentimento com o escopo `drive.file`, cadastre os usuários de teste e autorize a origem JavaScript do editor no cliente OAuth Web. Informe o ID em `VITE_GOOGLE_DRIVE_CLIENT_ID`. Para selecionar pastas, ative também Google Picker e defina `VITE_GOOGLE_PICKER_API_KEY` com restrições de origem e API e `VITE_GOOGLE_PICKER_APP_ID` com o número do projeto. Recompile e teste em HTTPS. O cliente solicita o consentimento após ação da pessoa e verifica a identidade retornada pelo Drive.
6. Antes de liberar, execute a [verificação de homologação](qa/fase-3.md) com duas contas de teste, em dois dispositivos. Esta entrega não cria infraestrutura paga.

## Contrato da biblioteca

| Método e caminho | Uso |
| --- | --- |
| GET /account | Identificador, e-mail e provedor da sessão autenticada |
| GET /scores | Obras ativas e fichas do UID autenticado |
| GET /trash | Obras ainda recuperáveis, com identificador da operação e vencimento |
| GET /scores/:id | Última revisão e projeto |
| GET /scores/:id/revisions | Histórico de revisões |
| GET /scores/:id/revisions/:n | Leitura de uma revisão específica |
| POST /scores/:id/revisions | Recebe `project`, `base` e `operationId` |
| POST /scores/:id/restore | Recebe `from`, `base` e `operationId` |
| POST /scores/:id/name | Recebe `base`, `revision`, `previous` e `label`. Valor vazio em `label` remove o nome |
| POST /scores/:id/organize | Recebe `base`, `version`, `folder`, `tags` e `favorite` |
| POST /scores/:id/trash | Recebe `base` e `operationId` |
| POST /scores/:id/recover | Recebe `base`, `operationId` e `trashId` |
| POST /scores/:id/discard | Recebe `base`, `trashId` e a confirmação `EXCLUIR` em `confirm` |
| POST /account/close | Exige a confirmação `ENCERRAR` em `confirm` e nova autenticação recente |

O servidor verifica o token de ID do Firebase, sua revogação e o provedor Google. O UID vem do token. Repetir a mesma operação de gravação com o mesmo identificador devolve o recibo já registrado. Mudanças sobre base desatualizada retornam 409. Obras de terceiros e ausentes retornam 404. O arquivo .solano tem limite de 8 MiB e o projeto expandido de 16 MiB. O corpo de uma gravação admite 8 MiB mais 4 KiB de envelope. A rota de revisões aceita gzip. Há uma fila por conta e cópia de trabalho. O aceite de uma operação anterior não confirma edições posteriores.

## Referências técnicas

- [Autenticação com Google](https://firebase.google.com/docs/auth/web/google-signin), [persistência no navegador](https://firebase.google.com/docs/auth/web/auth-state-persistence) e [validação do token no servidor](https://firebase.google.com/docs/auth/admin/verify-id-tokens).
- [Emulador de Authentication](https://firebase.google.com/docs/emulator-suite/connect_auth) e [emulador do Firestore](https://firebase.google.com/docs/emulator-suite/connect_firestore).
- [Escopos de acesso ao Drive](https://developers.google.com/workspace/drive/api/guides/api-specific-auth), [autorização com token](https://developers.google.com/identity/oauth2/web/guides/use-token-model) e [envio de arquivos](https://developers.google.com/workspace/drive/api/guides/manage-uploads).
