# SM-61 · Licenças da distribuição

**Coleta em 28 de dezembro de 2026** · Engenharia do SolanoMusic · Editor 0.3.0.

**Decisão** — Prosseguir com ensaios internos e manter suspensa a distribuição pública. O módulo ES do codificador MP3 foi reproduzido com a versão esperada. A reconstrução do fontkit gera bytes idênticos com uma versão declarada diferente. Continuam pendentes a confirmação da origem e dos avisos do fontkit, a preparação do material de remontagem do codec para os destinatários e a revisão dos avisos transitivos da imagem a entregar. Não houve publicação ou implantação nesta auditoria.

**Atualização de 29/12/2026.** A [prova de remontagem e troca do módulo ES](remontagem.md) passou com a prévia 0.6.0-alpha.1. A oferta do material aos destinatários de uma edição e a revisão dos avisos seguem pendentes. As medições de origem abaixo preservam o histórico da revisão anterior.

## Ponto de partida

O [editor anterior](https://github.com/dellanio/solanomusic/blob/601385852c192d7f1d712eeae8d1aac766c8d6be/vite.config.ts) inseria uma lista fixa de avisos no HTML, sem o texto MIT do projeto, os pacotes de PDF, o leitor XML ou o codificador MP3. O texto do Firebase vinha do pacote de administração do servidor. A página interna de impressão não incorporava a relação de termos.

A coleta usou o [arquivo de dependências](../../package-lock.json), os textos instalados por `npm ci --ignore-scripts` e os projetos de origem. Foram utilizadas obras sintéticas do repositório. O protótipo da especificação e seus sons não participam da compilação do editor. A revisão não autoriza reutilizar gravações, partituras, fontes ou leitores trazidos de outros produtos.

## O que consta nos dois HTMLs

O [inventário conferido](../../tools/qa/licenses/packages.json) registra nome, versão, expressão de licença e integridade npm de 27 entradas. Duas versões de `tslib` são verificadas separadamente. O VexFlow é uma dependência de desenvolvimento, mas seus componentes entram no HTML durante a compilação. A lista cobre em conjunto `dist/index.html`, `build/press/index.html` e os módulos de processamento em segundo plano. Uma entrada pode constar nos avisos de ambos e ser usada em apenas um dos dois. O número de entradas não mede quantos módulos permanecem no JavaScript após a otimização.

| Uso | Pacotes e versões | Termos e origem |
| --- | --- | --- |
| Código próprio | SolanoMusic 0.3.0 | [MIT do projeto](../../LICENSE) |
| Interface | React e React DOM 19.3.1, scheduler 0.28.0 | [MIT](https://github.com/react/react/blob/main/LICENSE) |
| Ícones | lucide-react 1.96.0 | [ISC com atribuições MIT dos ícones derivados de Feather](https://github.com/lucide-icons/lucide/blob/main/LICENSE) |
| Validação e arquivos ZIP | zod 3.25.76, fflate 0.8.3 | [MIT do Zod](https://github.com/colinhacks/zod/blob/v3.25.76/LICENSE) e [MIT do fflate](https://github.com/101arrowz/fflate/blob/master/LICENSE) |
| Notação musical | vexflow 5.12.0, structured-clone-es 1.0.0 | [MIT do VexFlow](https://github.com/vexflow/vexflow/blob/5.12.0/LICENSE) e [ISC do auxiliar](https://github.com/vexflow/vexflow/blob/5.12.0/licenses/structured-clone-es.md) |
| Fontes do editor | @fontsource-variable/inter e @fontsource/lora 6.0.1 | [OFL 1.1](https://openfontlicense.org/open-font-license-official-text/), avisos de cada pacote |
| XML e MXL | saxes 6.0.0, xmlchars 2.2.0 | [ISC e créditos adicionais do saxes](https://github.com/lddubeau/saxes/blob/v6.0.0/LICENSE) e [MIT do xmlchars](https://github.com/lddubeau/xmlchars/blob/v2.2.0/LICENSE) |
| PDF | pdf-lib 1.17.1, @pdf-lib/standard-fonts 1.0.0 e @pdf-lib/upng 1.0.1 | [MIT do pdf-lib](https://github.com/Hopding/pdf-lib/blob/v1.17.1/LICENSE.md), [MIT das fontes padrão](https://github.com/Hopding/standard-fonts/blob/master/LICENSE.md) e [MIT do UPNG](https://github.com/Hopding/upng/blob/master/LICENSE) |
| Preparação das métricas no Orca e na imagem privada | FontTools 4.61.1 e Brotli 1.2.0 | Ferramentas de compilação. A [conferência das declarações e dos arquivos de licença](https://github.com/dellanio/solanomusic/actions/runs/52581792255/job/162700305528) registra resumos em `leitores-fontes.json`. Conferir também `LICENSE.external` do FontTools. |
| Compilação de desenvolvimento somente com Node e sem a tabela | @pdf-lib/fontkit 1.1.1 | MIT declarada no manifesto instalado. Ver a pendência de componentes já empacotados abaixo. |
| Compressão para PDF | pako 1.0.11 | [MIT e Zlib em lib/zlib](https://github.com/nodeca/pako/blob/1.0.11/README.md#license) |
| Código auxiliar TypeScript | tslib 2.8.1 e 1.14.1 interna ao pdf-lib | [0BSD](https://github.com/microsoft/tslib/blob/main/LICENSE.txt), com o aviso autoral de cada cópia |
| Conta | firebase 13.5.1, @firebase/app 0.16.8, @firebase/auth 1.13.13, @firebase/component 0.7.6, @firebase/logger 0.5.2 e @firebase/util 1.15.4 | [Apache 2.0 e aviso BSD do SDK JavaScript](https://github.com/firebase/firebase-js-sdk/blob/5cde592b76ca7cdfd5b423dded1390e5fab7eb24/LICENSE) |
| Banco local auxiliar | idb 7.1.1 | [ISC](https://github.com/jakearchibald/idb/blob/v7.1.1/LICENSE) |
| Codificação MP3 | @breezystack/lamejs 1.2.7 | [LGPL-3.0 declarada](https://github.com/gideonstele/lamejs/blob/1fb0ef5fa177413107e2e107d054a9b994e3f79c/package.json). A cópia de avisos inclui a LGPLv3 e a GPLv3. |

### Fontes, exemplos e timbres

O editor carrega Inter latina variável, Lora latina em negrito e Lora latina em itálico. O [processador de impressão](../../src/web/export/pdf.worker.ts) usa Inter 400, Lora 400 e 700 das cópias do projeto e Bravura do VexFlow. Os textos [da Inter](../../tools/documentacao/fontes/inter/OFL.txt) e [da Lora](../../tools/documentacao/fontes/lora/OFL.txt) acompanham as cópias para PDF. Mantivemos os nomes reservados indicados nos avisos. A pasta [licenses do VexFlow](https://github.com/vexflow/vexflow/tree/5.12.0/licenses) inclui Bravura, Academico, Petaluma e Petaluma Script sob OFL 1.1, além do aviso específico de Simon Tatham sobre Gonville. O inventário reproduz o conjunto de textos fornecido pelo pacote.

As [fichas instrumentais](../../src/core/instruments/catalog.ts) descrevem extensões e timbres substitutos. A [síntese](../../src/workers/audio/render.ts) e os [exercícios de demonstração](../../src/web/music.ts) são do projeto. Nenhum banco externo de amostras ou SoundFont foi autorizado por esta revisão. Um perfil sem timbre continua identificado como tal. O código de importação e exportação MIDI e MusicXML é do projeto, com os auxiliares de leitura e compressão acima.

A [entrada de arquivos](../../src/web/import/reader.worker.ts) reconhece a extensão de Encore, Finale, Sibelius e Dorico apenas para orientar a conversão no programa de origem. A leitura direta permanece desativada. Não foram incorporados Denigma, conversores de terceiros para esses formatos ou obras de referência externas.

## Componentes que exigem conferência adicional

### MP3

O pacote [@breezystack/lamejs](https://github.com/gideonstele/lamejs/tree/1fb0ef5fa177413107e2e107d054a9b994e3f79c) fornece um aviso resumido. Os HTMLs incluem esse arquivo e os textos integrais da [LGPLv3 com a GPLv3](../../tools/qa/licenses/LGPL-3.0.txt), obtidos da [lista de licenças do SPDX](https://github.com/spdx/license-list-data/blob/67703f3a37fea2bb626dd88c4ac8adb7f8113209/text/LGPL-3.0-only.txt).

O HTML registra o uso do codificador, a possibilidade de alterá-lo, a depuração dessas alterações e a forma de remontar o programa.

O commit `1fb0ef5fa177413107e2e107d054a9b994e3f79c` contém o [manifesto 1.2.7](https://github.com/gideonstele/lamejs/blob/1fb0ef5fa177413107e2e107d054a9b994e3f79c/package.json), a configuração do Vite, o código em `src/js` e o arquivo de versões do pnpm.

O manifesto continua indicando o nome antigo do repositório. A [conferência das fontes](#conferência-das-fontes-e-dos-módulos-es) compara a recompilação com `node_modules/@breezystack/lamejs/dist/lamejs.js`. Para cada edição entregue, conservar as fontes correspondentes, os dados, as versões das ferramentas e os comandos usados na montagem. Um link para o repositório de desenvolvimento, sozinho, não comprova que o destinatário consegue remontar aquela edição.

A substituição de uma versão do módulo deve ser ensaiada em cópia de integração descartável. Depois de conferir a origem em ambiente isolado, testar a troca na entrada ES acima, executar `npx vitest run tests/workers/audio/encode.test.ts` e `npm run build` no editor e repetir a [prova de áudio](audio.md) apenas com obras sintéticas autorizadas. Registrar separadamente o resultado dessa substituição e a oferta do material de remontagem. A comparação abaixo verifica o módulo original. Antes da entrega pública, revisar o atendimento à seção 4 da [LGPLv3](https://spdx.org/licenses/LGPL-3.0-only.html).

### PDF

O pacote `@pdf-lib/fontkit@1.1.1` não forneceu arquivo próprio de licença na instalação auditada. A [configuração pública do fork](https://github.com/Hopding/fontkit/blob/72b8e42bd6a398d496a63a6d483eabeed43861fb/rollup.config.js) incorpora outras bibliotecas. Seu [manifesto](https://github.com/Hopding/fontkit/blob/72b8e42bd6a398d496a63a6d483eabeed43861fb/package.json) identifica Andrew Dillon e Devon Govett e declara 1.1.0. O número diverge da versão instalada.

A [compilação de avisos](../../tools/qa/licenses/fontkit.txt) indica a origem de cada texto, incluindo a [MIT de foliojs/fontkit](https://github.com/foliojs/fontkit/blob/e0232dddbb4decf040e5ed1b10fd921c831d4e40/LICENSE), a atribuição Apache do [decodificador Brotli](https://github.com/Hopding/brotli.js/blob/master/dec/decode.js), o aviso BSD de ieee754 e os textos disponíveis para os auxiliares.

Os créditos distinguem os autores declarados nos metadados das declarações de direitos dos projetos de origem. A licença do projeto de origem, por si só, não identifica as mudanças internas da cópia 1.1.1.

Antes de distribuir publicamente, conferir a procedência dos arquivos incorporados, em especial os forks de Brotli e Restructure, as tabelas de codificação e os auxiliares de execução. A comparação abaixo reproduziu o JavaScript, mas continua sem uma ligação documental entre a revisão de origem e a versão publicada no npm. As [dúvidas registradas no projeto](https://github.com/Hopding/pdf-lib/issues/1793) servem para acompanhamento.

Se os avisos não puderem ser confirmados, substituir o componente ou retirar a saída afetada da versão pública e repetir os testes de impressão. Os avisos disponíveis acompanham os dois HTMLs desde já.

## Conferência das fontes e dos módulos ES

O [manifesto de entradas](../../tools/qa/licenca-origens.json) associa cada arquivo ao commit público e ao identificador de objeto Git observado. A seleção segue a entrada de cada módulo, os imports relativos, a configuração, o manifesto npm e o arquivo de dependências da biblioteca. Não inclui demos, partituras, gravações, bancos de amostras ou suítes de terceiros.

| Componente | Entrada instalada | Origem de comparação | Verificação estática |
| --- | --- | --- | --- |
| @breezystack/lamejs 1.2.7 | `dist/lamejs.js` | [1fb0ef5, 1.2.7](https://github.com/gideonstele/lamejs/tree/1fb0ef5fa177413107e2e107d054a9b994e3f79c) | 40 arquivos. O Vite aponta para `src/type.d.ts` na etapa de cópia, mas o repositório disponibiliza `type.d.ts` na raiz. A rotina não cria nem desloca esse arquivo para compensar a diferença. |
| @pdf-lib/fontkit 1.1.1 | `dist/fontkit.es.js` | [72b8e42, 1.1.0](https://github.com/Hopding/fontkit/tree/72b8e42bd6a398d496a63a6d483eabeed43861fb) | 118 arquivos. O build gera `trie.json`, `trieIndic.json`, `trieUse.json`, `indic.json` e `use.json` a partir do código e das duas entradas `.machine`. A versão pública diverge da instalada. |

O codec usa pnpm. O pacote de fontes usa Yarn Classic. A instalação das dependências resolveu os dois arquivos de versões sem modificar nenhum deles.

A condição de êxito para um pacote exige versão de origem e versão publicada iguais, manifesto e arquivo de dependências conferidos, compilação com as entradas fixadas e igualdade integral dos bytes do módulo ES. O relatório calcula SHA-256 e compara o conteúdo sem normalizar espaços, datas, comentários ou finais de linha. A inspeção não executa o módulo instalado nem o arquivo gerado. Somente os geradores e empacotadores necessários à compilação entram em execução no contêiner de ensaio. O resultado de um pacote não certifica o outro.


### Resultado da reconstrução

Em [3e3342f](https://github.com/dellanio/solanomusic/commit/3e3342f8bf954e6819baee5b755db0c08420ae89), os dois processos independentes de compilação geraram exatamente os arquivos JavaScript usados no editor. O resultado por versão é diferente.

| Componente | Bytes em cada cópia | SHA-256 comum às duas cópias | Resultado |
| --- | ---: | --- | --- |
| [lamejs](medicoes/origem-52238983767/lamejs.json) | 259.508 | `1c5f944911ccf2f6e29ab36c2e568363210ab16f50c0d76077060f40ecf91d28` | [Saída 0](https://github.com/dellanio/solanomusic/actions/runs/52238983767/job/161543853984). O código 1.2.7 recompõe o módulo 1.2.7. |
| [fontkit](medicoes/origem-52238983767/fontkit.json) | 1.249.783 | `62ad9c769e6a7a9028b0c711504908f0a231955b39619aaabd56dd4eabe800be` | [Saída 2](https://github.com/dellanio/solanomusic/actions/runs/52238983767/job/161543853952). O código 1.1.0 recompõe o módulo 1.1.1. A única divergência detectada foi `versao-divergente`. |

A comparação é limitada à entrada ES de cada pacote. Não cobre os demais arquivos do tarball npm, as declarações TypeScript, as versões UMD, os HTMLs minificados ou a concessão dos direitos necessários à distribuição. A execução de um pacote independe do estado do outro.

A conferência foi repetida para [lamejs](https://github.com/dellanio/solanomusic/actions/runs/52239634527/job/161545924815) e [fontkit](https://github.com/dellanio/solanomusic/actions/runs/52239634527/job/161545924939), com os mesmos tamanhos, SHA-256 e resultados. Antes de preparar a imagem do fontkit, o segundo ensaio consultou os metadados públicos do npm com `npm view @pdf-lib/fontkit@1.1.1 version gitHead dist.integrity --json --registry=https://registry.npmjs.org/ --ignore-scripts`. A versão e a integridade coincidiram com o inventário npm. A consulta não devolveu `gitHead`.

Das oito [branches públicas consultadas](https://github.com/Hopding/fontkit/branches), apenas `master` e `MoveDeps` tinham o nome `@pdf-lib/fontkit`. A primeira indicava 1.1.0 e a segunda 0.0.1. As referências `v1.1.1` e `1.1.1` não resolveram um manifesto. O [último commit consultado](https://github.com/Hopding/fontkit/commit/72b8e42bd6a398d496a63a6d483eabeed43861fb) trata de tipos. Esses dados não explicam como o pacote adquiriu a versão 1.1.1. Mantenha a divergência registrada até localizar uma fonte oficial correspondente.

### Comandos para a equipe de integração

Em um executor Linux x86-64 descartável, use Node.js 24.24.0, Docker local e uma cópia do repositório sem credenciais persistidas. Não injete segredos nem monte arquivos do usuário. Configure uma execução por pacote em matriz independente, com `id` igual a `lamejs` ou `fontkit`. O ambiente do GitHub Actions fornece `CI=true`, `GITHUB_ACTIONS=true` e `RUNNER_TEMP`.

```sh
npm ci --ignore-scripts --no-fund --no-audit
./node_modules/.bin/vitest run tools/qa/licenca-fontes.test.ts
node tools/qa/licenca-fontes.mjs instalado "$id"
base="$RUNNER_TEMP/$id"
node tools/qa/licenca-fontes.mjs coletar "$id" "$base"
docker build --iidfile "$base/image.id" -f tools/qa/licenca-deps.Dockerfile "$base/deps"
node tools/qa/licenca-fontes.mjs compilar "$id" "$base/fontes" "$(cat "$base/image.id")"
```

A [ferramenta de inspeção](../../tools/qa/licenca-fontes.mjs) distingue três etapas.

1. `instalado` lê os módulos ES de uma instalação limpa do editor e informa seus tamanhos e resumos. Sem um resultado independente, a comparação aparece como `sem-resultado`.
2. `coletar` cria um diretório novo. Baixa apenas os arquivos relacionados no manifesto em `raw.githubusercontent.com` por HTTPS, sem autenticação ou redirecionamentos. Cada resposta é confrontada com o identificador de objeto Git antes de ser salva. O contexto `deps` recebe somente o manifesto npm e as versões da biblioteca. A [imagem de preparação](../../tools/qa/licenca-deps.Dockerfile) instala as dependências com versões congeladas, sem scripts de instalação. Essa preparação requer acesso aos registros públicos de software. Os gerenciadores escolhidos para o ensaio são pnpm 8.15.9 e Yarn 1.22.22.
3. `compilar` reconfere as entradas e copia somente os arquivos aprovados para outra pasta temporária. Inicia a imagem pelo ID local, sem baixar imagens, sem rede, sem privilégios e sem montar o projeto. O [processo interno](../../tools/qa/licenca-container.mjs) confere os dois arquivos de dependências, trabalha na memória temporária do contêiner e devolve somente os bytes do módulo. As fontes e os resultados intermediários devem ser descartados com o executor. Para a evidência do ensaio, guarde somente o JSON de diagnóstico junto à identificação do job.

| Saída de `compilar` | Significado |
| --- | --- |
| 0 | Versão e bytes coincidentes para o módulo comparado. |
| 1 | A ferramenta não conseguiu validar as entradas, preparar o ambiente ou gerar o módulo. A ausência de resultado impede a confirmação. |
| 2 | A comparação foi executada e encontrou diferença de versão, conteúdo ou ambos. Examine `differences`, os tamanhos e os dois SHA-256. |

Os [testes de controle](../../tools/qa/licenca-fontes.test.ts) usam cópias dos módulos já instalados para demonstrar igualdade e discrepância de um byte. Também recusam caminhos não autorizados e simulação de uma aprovação por bytes iguais com versões diferentes. Uma cópia usada neste controle não conta como reconstrução.


## Serviço e ferramentas

O [inventário do servidor](../../tools/qa/licenses-server.tsv) lista 301 entradas do arquivo de dependências sem a marca `dev`, incluindo 99 opcionais. Cada linha registra o caminho, a versão, o campo de licença e se a dependência é opcional. O arquivo é uma lista de candidatos. O sistema operacional, a arquitetura e a etapa de instalação determinam quais pacotes realmente irão para a imagem.

| Componente | Uso e conferência |
| --- | --- |
| [Node.js 24.24.0](https://github.com/nodejs/node/blob/v24.24.0/LICENSE) | Execução do servidor, compilação e testes. A distribuição do Node inclui seus próprios termos de terceiros. |
| [firebase-admin 14.7.0](https://github.com/firebase/firebase-admin-node/blob/main/LICENSE) | Autenticação e Firestore no serviço, Apache 2.0. A interface web usa o SDK de cliente. |
| [Playwright Core 1.62.0](https://github.com/microsoft/playwright/blob/main/LICENSE) | Controle do navegador para a impressão, Apache 2.0. |
| [Chromium](https://github.com/chromium/chromium/blob/main/LICENSE) | Executável fornecido pelo Debian. Conferir também os componentes e avisos específicos da imagem em `/usr/share/doc`. |
| [tsx 4.23.16](https://github.com/privatenumber/tsx/blob/master/LICENSE) e [Vite 8.1.5](https://github.com/vitejs/vite/blob/main/LICENSE) | Execução TypeScript e empacotamento, respectivamente. Ambos declaram MIT. |

O arquivo de dependências não contém o campo de licença de [@types/node 22.20.1](https://github.com/DefinitelyTyped/DefinitelyTyped/blob/master/LICENSE), [undici-types 6.21.0](https://github.com/nodejs/undici/blob/v6.21.0/LICENSE) e [limiter 1.1.5](https://github.com/jhurliman/node-rate-limiter/blob/main/LICENSE.txt). As origens indicam MIT. A tabela mantém a ausência do campo para revisão do artefato instalado.

Para redistribuir uma imagem, registrar seu identificador, as versões exatas de Chromium e Debian, o conjunto efetivamente instalado e o atendimento dos termos próprios de cada pacote.

O [Dockerfile](../../Dockerfile) copia a licença do SolanoMusic, inclui a página de impressão com os avisos e preserva os textos OFL das fontes locais. A autenticação e as APIs do Google são integrações de serviço. Os termos das contas e dos arquivos do usuário são uma verificação separada. Ferramentas externas usadas somente para medir saídas, como MuPDF, Poppler, Mido e FFmpeg, não fazem parte dos dois HTMLs.

Na [prova privada da imagem](https://github.com/dellanio/solanomusic/actions/runs/52237802997/job/161540080000), os seis formatos de arquivo foram gerados no Debian 12, com Node.js 24.24.0 e os pacotes chromium e chromium-sandbox `156.0.8078.159-1~deb12u1`. Consulte o [relatório do servidor](servidor.md) e o [inventário observado na imagem](medicoes/imagem-161540080000/sistema.tsv). Esses registros identificam a instalação ensaiada. Uma instalação posterior pode selecionar outra versão dos pacotes de sistema.

## Como repetir

1. Use Node.js 24.24.0 e uma instalação limpa com `npm ci --ignore-scripts`. Para incluir o teste de teclado offline fora do CI, defina `CHROME_PATH` com o caminho do executável local.
2. Execute `npx vitest run tools/qa/licenses.test.ts` e `npm run build`. No editor compilado, abra a Ajuda e escolha **Licenças · LAME LGPLv3**. Verifique a leitura sem rede e o retorno do foco ao fechar. O texto também está no elemento `#licencas` das duas saídas.
3. Revise o [controle da compilação](../../tools/qa/licenses.ts). O Vite recusa módulos de pacotes sem ficha, divergências de versão, licença ou integridade declarada no arquivo de dependências e arquivos musicais ou tipográficos reconhecidos pelo controle sem autorização. A instalação limpa verifica a integridade do pacote baixado. O controle do Vite não recalcula o conteúdo da pasta local.
4. Para cada inclusão, revisar a licença do pacote, seus dados, as partes já empacotadas e as modificações locais. Atualize o inventário e as provas em conjunto. Inspecione também CSS, conteúdo embutido em strings e arquivos estáticos copiados fora do grafo de módulos. A lista de módulos não detecta todo conteúdo de terceiros nesses casos.

## Evidência

A [coleta inicial](https://github.com/dellanio/solanomusic/actions/runs/52235357102/job/161532314854) identificou as 27 entradas, incluindo as ausências de textos na instalação de saxes, Firebase e fontkit. Quatro verificações de omissão falharam antes da implementação. A [prova seguinte](https://github.com/dellanio/solanomusic/actions/runs/52236035706/job/161534414280) também identificou a ausência do leitor acessível.

Na [verificação do inventário e dos avisos](https://github.com/dellanio/solanomusic/actions/runs/52236690881/job/161536519694), em Ubuntu com Node.js 24.24.0, passaram os seis [testes da SM-61](../../tools/qa/licenses.test.ts). O ensaio de teclado usou Chromium offline em 360 por 740 pixels. A Ajuda de teste abriu os avisos com Enter e recuperou o foco após Escape e após acionar Fechar. A página não pediu recursos externos.

A compilação produziu `dist/index.html` com 4.761,39 kB e `build/press/index.html` com 4.247,31 kB. A tipagem, os 30 testes do cliente da fila e os testes dos emuladores passaram. As sete falhas unitárias da execução geral ficaram nas provas de fidelidade XML e de revisão musical. A compilação e a prova automatizada de interface não encerram as verificações de procedência acima.

Os [seis testes da ferramenta de conferência](https://github.com/dellanio/solanomusic/actions/runs/52238144945/job/161541175259) falharam antes da implementação e [passaram após a implementação](https://github.com/dellanio/solanomusic/actions/runs/52238983767/job/161543854044). O resultado é específico de `tools/qa/licenca-fontes.test.ts`. Na mesma execução houve falhas em outras suítes. A reconstrução em contêiner foi medida em dois processos próprios, identificados na tabela acima.
