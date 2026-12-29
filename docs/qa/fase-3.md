# Fase 3 · Biblioteca e recuperação no editor 0.3.0

A interface foi conferida no Chromium com o exemplo de clarinete. Veja a [biblioteca no computador](conta-desktop.png) e o [histórico no celular](conta-celular.png). O [guia de uso e configuração](../conta.md) reúne os comandos e os requisitos do serviço.

## Verificações locais

| Comando | Resultado |
| --- | --- |
| `npm ci --ignore-scripts --engine-strict` | Instalação a partir do arquivo de versões travadas |
| `npm run check` | TypeScript e 116 testes passaram. O caso que exige emuladores foi executado à parte. |
| `npm run build` | HTML portátil com fontes, scripts e licenças incorporados |
| `npm run test:web` | 5 testes passaram, incluindo reabertura do ZIP e regressão das duas paletas |
| `npm run test:layout` e `npm run test:reference` | 2 testes de desenho e leitura passaram |
| `npm run test:emulators` dentro de `emulators:exec` | 2 testes passaram com Authentication, Firestore, API local e um navegador com duas abas |

## O que os testes provaram

| Tarefas | Evidência |
| --- | --- |
| 22–24 | O [fluxo no Chromium](../../tests/integration/account.browser.test.ts) usa o popup de Google simulado pelo Firebase. A conta confirma a primeira revisão e volta a abri-la após recarregar. Os [testes da API](../../tests/api) cobrem dois proprietários, token inválido, usuário desativado, erros de serviço, isolamento de título e conteúdo, projetos maiores que 1 MiB e disputas sobre a mesma base. |
| 25–26 | O teste interrompe a conexão com a API, recarrega o editor e retoma o rascunho. Uma aba grava a revisão 3. A outra recebe o conflito, vê os dois títulos e cria uma cópia na revisão 1. A original continua na revisão 3. A [fila](../../tests/web/drafts.test.ts) protege contra gravações concorrentes no mesmo rascunho. A [sincronização](../../tests/web/sync.test.ts) conserva o aviso de falta de espaço mesmo com a falha de um envio anterior. |
| 27–28 | A restauração da revisão 2 perde a primeira resposta, repete o mesmo pedido e abre a revisão 4. A saída remove a obra das duas abas. O [teste de recuperação em memória](../../tests/web/reauth.test.ts) recusa a outro UID o acesso a uma fila interrompida. O [histórico local](../../tests/web/library.browser.test.ts) cria uma cópia preservando a original. |
| 29–34 | Os [testes de Drive](../../tests/web/drive/client.test.ts) simulam consentimento, e-mail divergente, recusa, cota, falhas de rede, repetição, modificação externa e reabertura. A interface usa confirmações independentes do armazenamento local, da conta e do Drive. Ainda falta a prova dos três estados em dispositivos reais. |
| 35 | O teste web confere a largura do painel entre 320 e 1440 px, abre o ZIP, compara o HTML com o build e reabre a partitura sem rede. A cópia portátil exige extração e abertura manual. |

## O que falta validar

- Usar os domínios reais e duas contas de homologação. Entrar, negar o Drive, salvar, sair, trocar de usuário e voltar pelo histórico do navegador. Verificar a ausência de dados da primeira conta. Repetir em aparelho compartilhado e testar a expiração no provedor real.
- Conectar o Drive e conferir a revisão 18 na conta com uma cópia da 16 no Drive e uma edição local pendente. Simular perda de autorização após o envio, recuperar sem duplicar, editar externamente e conferir a criação de outra cópia. Baixar o arquivo em um segundo dispositivo.
- Verificar o pacote em aparelhos físicos e outros navegadores. A pasta extraída contém material legível sem login. O fluxo de leitura protegida offline continua em aberto.
- Construir a imagem em ambiente com Docker, validar IAM, CORS e regras em projeto dedicado. Avaliar retenção, custos e paginação antes de ampliar o uso. O serviço ainda armazena revisões completas. A última confirmação e o pedido repetível do Drive valem para a sessão do editor. Após recarregar, consulte a lista de arquivos.
- A prévia sem configuração do Google opera localmente. Os testes usaram identidades fictícias e respostas controladas para o Drive. Não houve publicação da API em nuvem nem teste com dados pessoais reais.
