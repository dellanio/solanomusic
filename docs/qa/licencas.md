# SM-61 · Licenças da distribuição

**Coleta em 28 de dezembro de 2026** · Engenharia do SolanoMusic · Editor 0.3.0.

**Decisão** — Prosseguir com os ensaios internos. Repetir a verificação antes de liberar uma cópia pública. Falta fechar a proveniência de componentes incorporados ao pacote de fontes do PDF, comparar a reconstrução do codificador MP3 com o módulo instalado e conferir o conteúdo da imagem final. Não houve publicação ou implantação nesta auditoria.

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
| Incorporação de fontes ao PDF | @pdf-lib/fontkit 1.1.1 | MIT declarada no manifesto instalado. Ver a pendência de componentes já empacotados abaixo. |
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

A edição anterior declarava 1.2.6. O manifesto continua indicando o nome antigo do repositório. Antes de publicar, comparar uma recompilação com `node_modules/@breezystack/lamejs/dist/lamejs.js`, explicar qualquer divergência e conservar as fontes correspondentes, os dados e os comandos da edição entregue. Um link para o repositório de desenvolvimento, sozinho, não comprova que o destinatário consegue remontar aquela edição.

Para ensaiar a substituição em uma cópia local, use o seguinte procedimento.

1. Instale o SolanoMusic com `npm ci --ignore-scripts`. Use um diretório separado para o código do codec na revisão indicada.
2. No codec, use o arquivo `pnpm-lock.yaml` com `pnpm install --frozen-lockfile` e `pnpm run build`. Compare o módulo ES gerado com o que consta no pacote npm original antes de modificar a biblioteca.
3. Após a alteração, copie o módulo compatível para `node_modules/@breezystack/lamejs/dist/lamejs.js` no diretório do editor.
4. Execute `npx vitest run tests/workers/audio/encode.test.ts` e `npm run build` no editor. Confira o MP3 produzido por `dist/index.html` e repita a [prova de áudio](audio.md). Reverta a troca com uma instalação limpa.

O ensaio de áudio funcional não comprova a disponibilidade da fonte correspondente. Antes de entregar uma versão pública, verifique também a forma de disponibilizar a remontagem, conforme a seção 4 da [LGPLv3](https://spdx.org/licenses/LGPL-3.0-only.html).

### PDF

O pacote `@pdf-lib/fontkit@1.1.1` não forneceu arquivo próprio de licença na instalação auditada. A [configuração pública do fork](https://github.com/Hopding/fontkit/blob/72b8e42bd6a398d496a63a6d483eabeed43861fb/rollup.config.js) incorpora outras bibliotecas. Seu [manifesto](https://github.com/Hopding/fontkit/blob/72b8e42bd6a398d496a63a6d483eabeed43861fb/package.json) identifica Andrew Dillon e Devon Govett e declara 1.1.0. O número diverge da versão instalada.

A [compilação de avisos](../../tools/qa/licenses/fontkit.txt) indica a origem de cada texto, incluindo a [MIT de foliojs/fontkit](https://github.com/foliojs/fontkit/blob/e0232dddbb4decf040e5ed1b10fd921c831d4e40/LICENSE), a atribuição Apache do [decodificador Brotli](https://github.com/Hopding/brotli.js/blob/master/dec/decode.js), o aviso BSD de ieee754 e os textos disponíveis para os auxiliares.

Os créditos distinguem os autores declarados nos metadados das declarações de direitos dos projetos de origem. A licença do projeto de origem, por si só, não identifica as mudanças internas da cópia 1.1.1.

Antes de distribuir publicamente, conferir a procedência dos arquivos incorporados, em especial os forks de Brotli e Restructure, as tabelas de codificação e os auxiliares de execução. Registrar a resposta técnica ou comparar uma reconstrução a partir das fontes verificadas. As [dúvidas registradas no projeto](https://github.com/Hopding/pdf-lib/issues/1793) servem para acompanhamento.

Se os avisos não puderem ser confirmados, substituir o componente ou retirar a saída afetada da versão pública e repetir os testes de impressão. Os avisos disponíveis acompanham os dois HTMLs desde já.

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

## Como repetir

1. Use Node.js 24.24.0 e uma instalação limpa com `npm ci --ignore-scripts`. Para incluir o teste de teclado offline fora do CI, defina `CHROME_PATH` com o caminho do executável local.
2. Execute `npx vitest run tools/qa/licenses.test.ts` e `npm run build`. No editor compilado, abra a Ajuda e escolha **Licenças · LAME LGPLv3**. Verifique a leitura sem rede e o retorno do foco ao fechar. O texto também está no elemento `#licencas` das duas saídas.
3. Revise o [controle da compilação](../../tools/qa/licenses.ts). O Vite recusa módulos de pacotes sem ficha, divergências de versão, licença ou integridade declarada no arquivo de dependências e arquivos musicais ou tipográficos reconhecidos pelo controle sem autorização. A instalação limpa verifica a integridade do pacote baixado. O controle do Vite não recalcula o conteúdo da pasta local.
4. Para cada inclusão, revisar a licença do pacote, seus dados, as partes já empacotadas e as modificações locais. Atualize o inventário e as provas em conjunto. Inspecione também CSS, conteúdo embutido em strings e arquivos estáticos copiados fora do grafo de módulos. A lista de módulos não detecta todo conteúdo de terceiros nesses casos.

## Evidência

A [coleta inicial](https://github.com/dellanio/solanomusic/actions/runs/52235357102/job/161532314854) identificou as 27 entradas, incluindo as ausências de textos na instalação de saxes, Firebase e fontkit. Quatro verificações de omissão falharam antes da implementação. A [prova seguinte](https://github.com/dellanio/solanomusic/actions/runs/52236035706/job/161534414280) também identificou a ausência do leitor acessível.

Na [verificação do inventário e dos avisos](https://github.com/dellanio/solanomusic/actions/runs/52236690881/job/161536519694), em Ubuntu com Node.js 24.24.0, passaram os seis [testes da SM-61](../../tools/qa/licenses.test.ts). O ensaio de teclado usou Chromium offline em 360 por 740 pixels. A Ajuda de teste abriu os avisos com Enter e recuperou o foco após Escape e após acionar Fechar. A página não pediu recursos externos.

A compilação produziu `dist/index.html` com 4.761,39 kB e `build/press/index.html` com 4.247,31 kB. A tipagem, os 30 testes do cliente da fila e os testes dos emuladores passaram. As sete falhas unitárias da execução geral ficaram nas provas de fidelidade XML e de revisão musical. A compilação e a prova automatizada de interface não encerram as verificações de procedência acima.
