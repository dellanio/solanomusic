# Pré-verificação da homologação do SolanoMusic

Antes de testar SM-22, SM-29, SM-31 a SM-33, SM-56, SM-60 e SM-64, use um projeto de homologação dedicado. A [configuração da biblioteca](../conta.md) detalha o serviço e os dois emuladores. As verificações abaixo não criam recursos, não enviam partituras e não iniciam sessões.

## Configuração

1. Injetar no processo de verificação os valores públicos efetivos do build e os identificadores do servidor conforme [.env.example](../../.env.example). Incluir o Picker para conferir seleção de pasta. Acrescentar `SOLANO_EDITOR_ORIGIN` com a origem HTTPS exata do editor sem caminho ou barra final. Essa variável é usada somente na conferência.
2. Confirmar que `GOOGLE_CLOUD_PROJECT` coincide com `VITE_FIREBASE_PROJECT_ID`, que a origem consta em `ALLOWED_ORIGINS` e que o número de projeto do Picker corresponde ao aplicativo Web. Remover todas as variáveis de emuladores. Não fornecer segredo OAuth, senha, token de usuário ou chave privada do serviço.
3. Executar a verificação local na raiz, após instalar as dependências. O comando lê o ambiente do processo. Não carrega automaticamente arquivos de ambiente do Vite.

```sh
node --import tsx tools/qa/homologacao.ts
```

Saída 2 indica pendências, 1 indica argumentos inválidos e 0 indica que as verificações solicitadas passaram. A saída omite valores das variáveis. Conferir também se a chave pública do Picker está restrita às origens e APIs corretas, se o domínio está autorizado no Firebase Authentication e se o cliente OAuth permite a origem do editor e o escopo drive.file. O verificador local não acessa os consoles nem testa a validade das chaves.

## Verificação do serviço autorizado

Conferir o destino de `VITE_API_URL` antes de usar a opção de rede. A ferramenta envia quatro requisições sem cookies ou autorização, recusa redirecionamentos e não imprime o corpo das respostas. Uma falha na configuração local interrompe a execução antes da primeira consulta.

```sh
node --import tsx tools/qa/homologacao.ts --consultar-api
```

| Consulta | Resultado esperado |
| --- | --- |
| GET /healthz | 200 e origem exata do editor em Access-Control-Allow-Origin |
| GET /scores | 401 sem credencial, com a mesma origem |
| OPTIONS /scores | 204 para o editor com GET, Authorization e Content-Type permitidos |
| OPTIONS /scores | 403 sem permissão CORS para a origem fictícia https://sem-acesso.invalid |

Não publicar arquivos de configuração nem dados de usuários. Conservar somente revisão, data, resultado agregado e referência privada do ensaio. A aprovação automática não atesta o consentimento do Google, a política de retenção ou a restauração no ambiente contratado.

## Execução controlada

Com JDK 21, Node 24 e Chrome instalado, ou `CHROME_PATH` apontando para o executável, repetir os comandos abaixo em sequência. Os testes de continuidade compilam o editor com identidades sintéticas, um seletor local e respostas de Drive controladas. O caso de conta também carrega scripts públicos do Google para o popup simulado.

```sh
node_modules/.bin/vitest run tools/qa/homologacao.test.ts
npx --yes firebase-tools@15.40.0 emulators:exec --project demo-solano --only auth,firestore 'npm run test:emulators'
npx --yes --package=firebase-tools@15.40.0 -- node tools/qa/recuperacao.mjs
```

A recuperação usa duas instâncias isoladas e confere o descarte das cópias de trabalho. Registrar em separado o tempo dos emuladores e os prazos contratados. A [matriz de fechamento](fechamento.md) mantém a homologação em dispositivos reais e a pesquisa com pessoas em etapas independentes.

## Salvamento automático em ambiente controlado

O caso SM-64 em [continuity.browser.test.ts](../../tests/integration/continuity.browser.test.ts) usa consentimento simulado. A primeira tentativa deve ser recusada. Na segunda, a pessoa ainda precisa marcar **Salvar automaticamente no Drive**. A prova confere a partitura e o conteúdo remoto com a API da conta após a primeira criação e a reconexão, preservando o ID no Drive. Ao trocar a versão no serviço de controle, exige aviso de conflito e criação de outra cópia, preservando a anterior. A última etapa desmarca a opção.

O [simulador de Drive](../../tests/integration/continuity/drive-local.ts) lê o corpo multipart recebido, calcula o SHA-256 dos bytes da partitura e confere o If-Match da atualização com a versão anterior. A prova gera capturas locais em `build/qa/sm64-LARGURA.png`. Conferir a legibilidade dos avisos e a ausência de identificadores antes de publicar. O provedor controlado não comprova exposição de ETag pelo serviço real, suporte efetivo à condição de escrita ou disponibilidade das permissões no domínio escolhido. Se a versão não puder ser confirmada, preservar o arquivo anterior e oferecer uma cópia.
