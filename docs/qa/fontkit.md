# SM-61 · Origem do motor de fontes de PDF

**31/12/2026 · Atualização** — O editor e a impressão usam a tabela verificada de FontTools em todas as instalações, inclusive somente com Node. O histórico abaixo descreve revisões anteriores. O pacote reprovado foi separado em [ambiente próprio de auditoria](../../tools/qa/historico/README.md), com instalação obrigatória antes das provas históricas e da leitura independente dos dois HTMLs.

**28 de dezembro de 2026 · Distribuição pública pendente.** O código público que declara a versão 1.1.0 recompõe os quatro arquivos JavaScript de `@pdf-lib/fontkit@1.1.1` byte a byte. A auditoria do pacote completo [terminou com código 2](https://github.com/dellanio/solanomusic/actions/runs/52264839131/job/161627248346). Oito tabelas avulsas, o manifesto e a declaração de tipos diferem. Seguem em aberto a revisão exata usada para publicar o pacote e os avisos de terceiros.

A [revisão medida](https://github.com/dellanio/solanomusic/commit/585f8f12fc64324966fb7579c7427e5326f633bf) complementa o [levantamento anterior](licencas.md). Preserva a regra de divergência de versão, o arquivo de dependências e as bibliotecas usadas pelo editor na coleta.

**Atualização do editor.** O [experimento de impressão](#experimento-de-impressão-sem-o-analisador-em-produção) separou o analisador da aplicação distribuída e da imagem final. A divergência histórica do pacote permanece registrada. A prova técnica não libera por si só a publicação geral.

A [prova com FontTools](tabela-pdf.md) reproduziu os dois HTMLs sem executar o analisador histórico. Agora o Orca prepara essa tabela. A CI principal, a prova dos perfis e a construção da imagem de impressão exigem o arquivo verificado. Em uma instalação somente com Node, sem tabela, permanece a alternativa de desenvolvimento com o módulo UMD conferido.

## O que a compilação comprova

O [registro npm](medicoes/origem-52264839131/publicacao.json) data a publicação da 1.1.0 em 14 de novembro de 2020 e da 1.1.1 em 28 de novembro. A consulta à 1.1.1 não devolveu `gitHead`. O SHA-512 coincide com o [lock do projeto](../../package-lock.json) e já aparece no lock do pdf-lib na [versão 1.14.0](https://github.com/Hopding/pdf-lib/blob/c9577682b6176ead2bf5167418702db987e15b45/yarn.lock#L625-L628) e na [1.17.1](https://github.com/Hopding/pdf-lib/blob/4beebbef7a261ed0be089bb1d63a5b6e28cc488a/yarn.lock#L625-L628). Isso identifica os bytes referenciados pelos projetos. Falta o vínculo do publicador com o commit de lançamento.

A revisão [72b8e42 de Hopding/fontkit](https://github.com/Hopding/fontkit/blob/72b8e42bd6a398d496a63a6d483eabeed43861fb/package.json) declara 1.1.0. A coleta obteve os 118 arquivos da [seleção fixada](../../tools/qa/licenca-origens.json), conferiu os objetos Git e instalou as dependências com Yarn 1.22.22 e o lock da revisão. O [contêiner de compilação](../../tools/qa/fontkit-container.mjs) rodou sem acesso à rede ou ao projeto, como usuário sem privilégios. Nenhum JavaScript de saída foi executado.

| Arquivo em `dist/` | Bytes instalados e recompilados | Resultado |
| --- | ---: | --- |
| `fontkit.es.js` | 1.249.783 | Idêntico |
| `fontkit.es.min.js` | 714.357 | Idêntico |
| `fontkit.umd.js` | 1.506.282 | Idêntico |
| `fontkit.umd.min.js` | 758.440 | Idêntico |

O [resultado original para ES](medicoes/origem-52264839131/fontkit.json) assinala `versao-divergente`. O [relatório ampliado](medicoes/origem-52264839131/fontkit-auditoria.json) registra ambos os SHA-256 de cada par, o inventário e todas as discrepâncias. O campo `equal` na raiz cobre somente a entrada ES. O campo `ok` continua falso nos dois relatórios.

## Diferenças nos 13 demais arquivos do pacote

A [receita de compilação](https://github.com/Hopding/fontkit/blob/72b8e42bd6a398d496a63a6d483eabeed43861fb/Makefile.js) gera tabelas em `src/opentype/shapers/` e JavaScript em `dist/`. Não contém etapa que crie ou limpe as cópias em `es/` e `lib/`. O [Rollup](https://github.com/Hopding/fontkit/blob/72b8e42bd6a398d496a63a6d483eabeed43861fb/rollup.config.js) parte de `src/index.js`. Assim, é possível recompilar os módulos mesmo que as tabelas distribuídas à parte sejam diferentes. A causa histórica dessas cópias segue sem comprovação.

As duas pastas do pacote contêm cópias idênticas de cada tabela. Os tamanhos correspondem a um arquivo por coluna.

| Tabela em `opentype/shapers/` | Bytes no npm | Bytes gerados | Cópias diferentes |
| --- | ---: | ---: | ---: |
| `indic.json` | 6.958 | 6.958 | 0 |
| `trie.json` | 582 | 718 | 2 |
| `trieIndic.json` | 4.714 | 5.298 | 2 |
| `trieUse.json` | 4.246 | 4.826 | 2 |
| `use.json` | 1.382 | 1.398 | 2 |

O README corresponde ao objeto Git público. No manifesto, trocar apenas a versão de 1.1.1 para 1.1.0 recupera o objeto original. Na [declaração de tipos](https://github.com/Hopding/fontkit/blob/72b8e42bd6a398d496a63a6d483eabeed43861fb/fontkit.d.ts#L543), a edição npm acrescenta 12 bytes, ` | undefined`, à assinatura de `TypeFeatures`. A [sondagem](../../tools/qa/fontkit.mjs) desfaz cada alteração isoladamente em memória e exige o identificador exato do objeto público. Os arquivos originais e o resultado permanecem intactos. O [objeto de tipos publicado](https://api.github.com/repos/Hopding/fontkit/git/blobs/685b8aecfe44393fa298f3b6edef45348d3d4160) foi localizado no repositório. Um objeto isolado tampouco estabelece a revisão da publicação.

## Componentes que entram no módulo ES

O observador de Rollup registrou 114 módulos em `src/`, 9 virtuais e 99 arquivos de pacotes com código retido. São 29 nomes e 31 pares de nome e versão, pois aparecem duas versões de `base64-js` e de `tiny-inflate`. A única importação externa da saída ES foi `pako`. Esse inventário mede a composição da biblioteca antes de o editor otimizar o HTML. A saída UMD tem [inventário e avisos próprios](#inventário-da-saída-umd).

A [conferência independente](medicoes/origem-52264839131/objetos.json) usa 32 revisões públicas. Para reproduzi-la, abra cada repositório na revisão indicada e compare o ID de objeto Git de cada caminho em `matched` com `blobs` do par nome e versão no relatório ampliado. Houve correspondência direta para 77 dos 99 arquivos e para os 13 arquivos de dados lidos pelos geradores. Os 22 caminhos em `unconfirmed` foram examinados na [prova complementar](#prova-complementar-dos-22-arquivos-gerados) abaixo. O registro original foi mantido.

| Pacote | Arquivos sem confirmação direta | Receita pública |
| --- | ---: | --- |
| `@pdf-lib/restructure@0.0.1` | 17 | [Compilar CoffeeScript e limpar o JS após publicar](https://github.com/Hopding/restructure/blob/8af8c49f3a63681d90554be1600d1b381ff9114d/package.json) |
| `@pdf-lib/unicode-properties@0.0.1` | 3 | [Gerar o módulo ES e copiar duas tabelas](https://github.com/Hopding/unicode-properties/blob/6d5bf7baeb9ab501706fac329058d7f75a323e55/Makefile.js) |
| `dfa@1.2.0` | 1 | [Executar make na pré-publicação](https://github.com/foliojs/dfa/blob/3f5e603e5082caedabefefdf53e8a6ca3111e966/package.json) |
| `unicode-trie@0.3.1` | 1 | [Compilar e limpar após publicar](https://github.com/foliojs/unicode-trie/blob/0e19655c9c291c133e577bcacd2c25b7c82455f7/package.json) |

### Prova complementar dos 22 arquivos gerados

[PR #73](https://github.com/dellanio/solanomusic/pull/73) · [Controle de cobertura](../../tools/qa/licenca-fontes.test.ts) · [Receita de reprodução](../../tools/qa/reproduzir-geradores.sh)

O controle cruza o mapa de objetos da revisão anterior e o [inventário do módulo ES](medicoes/origem-52549126472/fontkit-auditoria.json) por nome, versão e caminho. Contabiliza 77 coincidências diretas, 21 arquivos recompilados e um arquivo recomposto por transformação textual. Os 13 arquivos de dados da coleta original ficam fora desses 99 arquivos de código.

| Pacote | Verificação | Evidência |
| --- | --- | --- |
| @pdf-lib/restructure 0.0.1 | Compilação dos 17 arquivos CoffeeScript com cabeçalho e encapsulamento | [17 objetos Git](medicoes/coffee-1.7.1.json) |
| unicode-trie 0.3.1 | Compilação de index.coffee com cabeçalho e opção bare | [Objeto de index.js](medicoes/coffee-1.7.1.json) |
| @pdf-lib/unicode-properties 0.0.1 | Babel e gerador de dados, sem rede durante a compilação. Conferidos os bytes de es/index.js, es/data.json e es/trie.json | [Execução no Docker](https://github.com/dellanio/solanomusic/actions/runs/52601701546/job/162768989523) e [três resultados](medicoes/unicode-52601701546.json) |
| dfa 1.2.0 | Transformação textual dos 2.442 bytes de entrada. A saída tem 2.462 bytes e o mesmo identificador Git do módulo observado | [Registro separado](medicoes/dfa-1.2.0.json) |

O [verificador CoffeeScript](../../tools/qa/coffee.mjs) confere o SHA-256 do [compilador 1.7.1](https://github.com/jashkenas/coffeescript/blob/4ab8503e5afc567f784d0e69c75a75a6e2bbab38/extras/coffee-script.js) e o objeto Git de cada fonte. A coleta inicial usou Node.js 24.24.0, com processo filho sem variáveis herdadas nem permissão para abrir arquivos ou iniciar processos. O isolamento de rede da repetição usa Docker. O JavaScript produzido é lido como texto.

A [comparação de dfa](../../tools/qa/dfa.mjs) só aceita o SHA-256 da [revisão indicada de StateMachine.js](https://github.com/foliojs/dfa/blob/3f5e603e5082caedabefefdf53e8a6ca3111e966/src/StateMachine.js). Converte as declarações e a exportação e ajusta os espaços e comentários conforme a edição observada. O resultado comprova a correspondência de conteúdo. As versões históricas de Babel e Rollup continuam sem confirmação.

A geração de Unicode usa o [yarn.lock do próprio pacote](https://github.com/Hopding/unicode-properties/blob/6d5bf7baeb9ab501706fac329058d7f75a323e55/yarn.lock), com codepoints 1.2.1. A coleta de dados do fontkit usou 1.3.0. O [inventário de dados](../../tools/qa/ucd.json) separa as duas edições e registra os objetos das revisões de origem.

### Origem dos dados de caracteres

A conferência por caminho e objeto Git encontrou 13 correspondências em cada edição. A contagem dos 99 módulos não inclui estes arquivos de dados.

| Pacote | Revisão de origem | Base oficial e arquivos |
| --- | --- | --- |
| codepoints 1.2.1 | [foliojs/codepoints](https://github.com/foliojs/codepoints/tree/d34dd5abd44d9e201ed2a2737293388cc5b6713f/data) | [Unicode 8.0.0](https://github.com/unicode-org/unicodetools/tree/243a758f24ad7d9a900235c580d3ac97de8668e8/unicodetools/data/ucd/8.0.0-Update) · 13/13 |
| codepoints 1.3.0 | [foliojs/codepoints](https://github.com/foliojs/codepoints/tree/9004b7fa6d806891aec4e0c1a06ce3c912e86fd2/data) | [Unicode 12.0.0](https://github.com/unicode-org/unicodetools/tree/243a758f24ad7d9a900235c580d3ac97de8668e8/unicodetools/data/ucd/12.0.0-Update) · 13/13 |

O [teste local](../../tools/qa/ucd.test.ts) compara os dados de 1.3.0 medidos no inventário original. Na prova isolada, o [verificador](../../tools/qa/ucd.mjs) lê os bytes instalados de 1.2.1, que o gerador de Unicode recebe do lock. Uma alteração de arquivo, de versão ou de quantidade invalida a prova.

Os manifestos de codepoints declaram MIT para o código. A revisão 1.2.1 não contém licença na raiz. Para as bases, o kit preserva uma cópia exata da [licença da revisão consultada](https://github.com/unicode-org/unicodetools/blob/243a758f24ad7d9a900235c580d3ac97de8668e8/LICENSE) em [unicode.txt](../../tools/qa/licenses/unicode.txt), junto das referências aos [termos do Unicode](https://www.unicode.org/copyright.html) e ao [texto vigente](https://www.unicode.org/license.txt). Os anos do aviso na revisão e no site diferem. Conferir com os responsáveis a cobertura dos dados históricos, a manutenção das atribuições e o conteúdo de cada entrega antes da distribuição.

Para repetir os controles locais dos registros, execute `npx vitest run tools/qa/{coffee,dfa,licenca-fontes}.test.ts` em Bash. Para repetir a geração a partir das origens, o [workflow](../../.github/workflows/core.yml) usa o marcador `[reproduzir-unicode]` no assunto do commit. O ensaio baixa os arquivos pelas revisões fixadas e instala dependências com scripts desativados. Executa os geradores na imagem privada sem rede e compara os resultados com os objetos de referência. A divergência da publicação completa do fontkit continua registrada e o controle histórico segue separado.

### Conferência por versão

A auditoria de desenvolvimento agora confere o trio nome, versão e licença declarada de cada entrada dos [avisos](../../tools/qa/licenses/fontkit.txt). Na coleta de referência são 31 edições com código e uma com dados. Os dois avisos de `base64-js` e o de `codepoints` incluem os textos das respectivas revisões. O [teste](../../tools/qa/fontkit.test.ts) reconstrói o identificador de cada um dos três objetos Git a partir dos bytes transcritos. O gerador e os dados Unicode que ele lê têm origens distintas.

O coletor produz em ordem estável os caminhos de 99 arquivos com código e 13 arquivos de dados. A comparação com o [inventário preservado](medicoes/origem-52264839131/fontkit-auditoria.json) inclui as duas listas, os objetos de cada arquivo, os avisos encontrados e a versão de Unicode. Omissão, duplicação ou substituição de um item gera `inventario-divergente`. Uma troca legítima exige nova análise da referência. O histórico original continua intacto.

As sete edições sem aviso próprio na raiz continuam identificadas no relatório. A divergência de procedência de `@pdf-lib/fontkit` ainda exige revisão. Mantenha a biblioteca restrita à compilação e repita as provas da imagem e dos dois HTMLs antes da distribuição.

### Resultado da nova coleta

A [nova compilação isolada](https://github.com/dellanio/solanomusic/actions/runs/52549126472/job/162586530655) da [revisão 9a5eda8e](https://github.com/dellanio/solanomusic/commit/9a5eda8eaddd7b111fefe028ed0d19eec544b727) recompôs os quatro módulos JavaScript byte a byte. A lista de componentes, os objetos Git e os avisos observados coincidem com a referência. No [relatório desta execução](medicoes/origem-52549126472/fontkit-auditoria.json), `unlisted` e `dataWithoutEntry` estão vazios. O arquivo reproduz o JSON da etapa de auditoria com indentação para leitura.

**A auditoria terminou com código 2.** Permanecem 12 divergências registradas. A revisão declara 1.1.0 e o pacote 1.1.1, oito cópias de tabelas e a declaração de tipos diferem, e faltam o identificador da revisão publicada e o arquivo de licença do próprio pacote. O controle continua reprovando essa origem. A suíte comum e a prova do codificador usam etapas separadas.

### Revisão dos avisos na coleta original

Os [avisos do editor](../../tools/qa/licenses/fontkit.txt) mencionavam os 29 nomes. Em 25 dos 32 pares, incluindo o gerador de dados, foi possível conferir um arquivo de licença na revisão indicada. O texto integral de 24 deles aparece nos avisos após remover espaços das extremidades do arquivo público. Um texto compartilhado pode aparecer sem identificar o componente a que também se aplica. A correspondência textual não resolve a atribuição.

- **Fontkit.** O manifesto declara MIT. O pacote não traz um arquivo de licença próprio. A [proposta de inclusão](https://github.com/Hopding/fontkit/pull/6) estava aberta na coleta. Conservar o aviso da [origem foliojs](https://github.com/foliojs/fontkit/blob/e0232dddbb4decf040e5ed1b10fd921c831d4e40/LICENSE) e confirmar os termos das alterações no fork.
- **Versões paralelas.** Os JS de `base64-js` diferem. O texto da [1.3.0](https://github.com/beatgammit/base64-js/blob/e331da161ff0af7f7745b738b2217ebb35c62c49/LICENSE) difere do aviso da [1.3.1](https://github.com/beatgammit/base64-js/blob/3c7872b37c994e1d8ee91314b5975b0730692ff6/LICENSE) incluído na coleta. Ambos estão registrados na revisão atual. Em `tiny-inflate` 1.0.2 e 1.0.3 o JS é idêntico, mas só a segunda traz arquivo de licença na raiz.
- **Avisos ausentes na raiz.** Além de `tiny-inflate@1.0.2`, a coleta sinalizou `@pdf-lib/brotli`, `@pdf-lib/restructure`, `dfa`, `rollup-plugin-node-builtins`, `rollup-plugin-node-globals` e `unicode-trie`. Conferir atribuições e cabeçalhos individuais. Preservar o aviso [Apache 2.0 do decodificador Brotli](https://github.com/Hopding/brotli.js/blob/9e1b097706fefb429808d7ffaa6629d6bed6ea1c/dec/decode.js) e o [texto da licença](https://www.apache.org/licenses/LICENSE-2.0). Verificar o titular do aviso [ISC](https://spdx.org/licenses/ISC.html) de `rollup-plugin-node-builtins`.
- **Dados de caracteres.** Os geradores leram 13 arquivos de `codepoints@1.3.0`. O [cabeçalho da base](https://github.com/foliojs/codepoints/blob/9004b7fa6d806891aec4e0c1a06ce3c912e86fd2/data/Blocks.txt) especifica Unicode 12.0.0. O gerador já está identificado. Falta conferir os [termos de dados](https://www.unicode.org/copyright.html) e a [licença Unicode](https://www.unicode.org/license.txt) para as tabelas derivadas. Verificar também a versão de ICU usada na [adaptação de unicode-trie](https://github.com/foliojs/unicode-trie/blob/0e19655c9c291c133e577bcacd2c25b7c82455f7/README.md) e a origem das [tabelas de iconv-lite](https://github.com/pillarjs/iconv-lite/tree/efbbb0937ca8dda1c14e0b69958b9d6f20771f7a/encodings/tables).

### Cabeçalhos dos módulos de desenvolvimento

Em 29 de dezembro de 2026, a revisão cruzou as sete entradas sem aviso na raiz com o [mapa de objetos](medicoes/origem-52264839131/objetos.json) e o [inventário da remontagem](medicoes/origem-52549126472/fontkit-auditoria.json). Os sete manifestos coincidiram em nome, versão e licença declarada. Dos 42 módulos dessas entradas, 23 coincidiram diretamente por objeto Git. Para os outros 19, o código disponível requer compilação. As três revisões com arquivos gerados têm referências aos respectivos README na [ficha do kit](../../tools/qa/licenses/fontkit.txt).

| Manifesto na revisão examinada | Módulos coincidentes | Observação |
| --- | ---: | --- |
| [@pdf-lib/brotli 0.0.0](https://github.com/Hopding/brotli.js/blob/9e1b097706fefb429808d7ffaa6629d6bed6ea1c/package.json) | 11/11 | Seis arquivos em `dec` repetem o aviso Apache 2.0 de 2013. O bloco comum corresponde às linhas 1 a 13. O manifesto declara MIT. |
| [@pdf-lib/restructure 0.0.1](https://github.com/Hopding/restructure/blob/8af8c49f3a63681d90554be1600d1b381ff9114d/package.json) | 0/17 | Dezessete módulos JavaScript sem objeto correspondente. O script de publicação compila os arquivos CoffeeScript. O README indica MIT. |
| [dfa 1.2.0](https://github.com/foliojs/dfa/blob/3f5e603e5082caedabefefdf53e8a6ca3111e966/package.json) | 0/1 | Um módulo JavaScript gerado. O processo de publicação usa Make e o repositório inclui uma configuração do Rollup. O README indica MIT. |
| [rollup-plugin-node-builtins 2.1.2](https://github.com/calvinmetcalf/rollup-plugin-node-builtins/blob/385b27079d74dff17eaaff87215078b407f44946/package.json) | 10/10 | O manifesto declara ISC. As linhas 1 a 20 de `src/es6/util.js` trazem o aviso de Joyent e demais colaboradores do Node, também preservado no trecho de `string_decoder`. |
| [rollup-plugin-node-globals 1.4.0](https://github.com/calvinmetcalf/rollup-plugin-node-globals/blob/9ef911c16e33a43e306394d19b7066fa64629403/package.json) | 1/1 | O manifesto declara MIT. A verificação de `src/global.js` não identificou cabeçalho de licença. |
| [tiny-inflate 1.0.2](https://github.com/foliojs/tiny-inflate/blob/3ec48d93136ddabfd4829cb0312840e675b71053/package.json) | 1/1 | O `index.js` coincide ainda com o da versão 1.0.3, que tem um arquivo de licença na raiz. A atribuição de cada edição segue sujeita a revisão. |
| [unicode-trie 0.3.1](https://github.com/foliojs/unicode-trie/blob/0e19655c9c291c133e577bcacd2c25b7c82455f7/package.json) | 0/1 | O arquivo `index.js` é gerado. Há um `index.coffee` na revisão de origem. O README indica MIT. |

Os [testes de avisos](../../tools/qa/fontkit.test.ts) fixam os endereços e os dois textos comuns por SHA-256. Na comparação, o bloco do Brotli conserva a abertura do comentário e termina na última linha dos termos. O de Joyent dispensa o prefixo de comentário de cada linha. Ambos usam LF e terminam sem quebra de linha. A prova offline compara os textos locais com os resumos calculados na revisão de origem. Para repetir a inspeção, compare as linhas indicadas na ficha com os objetos da revisão e execute `npx vitest run tools/qa/fontkit.test.ts`.

O conjunto de sete entradas continua visível em `withoutNotice`. A [prova complementar](#prova-complementar-dos-22-arquivos-gerados) examina esses 19 módulos e mais três arquivos de Unicode. Permanecem abertas as diferenças de publicação do fontkit, os termos dos dados Unicode e a suficiência das atribuições. O arquivo de avisos acompanha o kit de remontagem. A aplicação e a imagem de impressão continuam sem o JavaScript desse analisador.

## Inventário da saída UMD

A preparação de fontes sem a tabela do FontTools lê `dist/fontkit.umd.js`. A [configuração de origem](https://github.com/Hopding/fontkit/blob/72b8e42bd6a398d496a63a6d483eabeed43861fb/rollup.config.js) deixa `pako` externo em ES e incorpora o compressor em UMD. O [observador](../../tools/qa/fontkit-container.mjs) captura cada lista antes da minificação, sem executar os arquivos gerados.

Na [execução isolada do PR #74](https://github.com/dellanio/solanomusic/actions/runs/52604006132/job/162776946653), os [bytes e o inventário UMD](medicoes/umd-52604006132.json) foram comparados com a [referência histórica](medicoes/origem-52264839131/fontkit-auditoria.json). A saída tinha o mesmo SHA-256 da UMD medida anteriormente. O Rollup registrou 114 módulos próprios, 9 virtuais e 115 arquivos de dependências, sem importações externas. A lista de 99 arquivos comuns coincidiu com a referência ES por pacote, versão, caminho e objeto Git. Os demais 16 pertencem a [pako 1.0.11](https://github.com/nodeca/pako/tree/a718e4f6e5ce87b0964d8f84541d92a23263365b).

O [mapa de objetos](../../tools/qa/pako.json) fixa esses 16 arquivos e a licença na mesma revisão pública. O [teste local](../../tools/qa/fontkit-umd.test.ts) compara a cópia instalada e procura nos [avisos do kit](../../tools/qa/licenses/fontkit.txt) o texto MIT e o cabeçalho Zlib de cada um dos onze arquivos de `lib/zlib`. A verificação também rejeita trocas de conteúdo, perdas de módulos e duplicação de pako.

Após a primeira coleta, o [comparador](../../tools/qa/fontkit-umd.mjs) passou a exigir também os bytes e o inventário ES da **mesma compilação**. Para repetir essa prova no Actions, use `[inventariar-umd]` no título do commit. A saída atual inclui `esSha256`, ausente na primeira coleta. O ensaio `[validar-p0]` inclui a prova e mantém a auditoria integral da edição, que ainda exige revisão das divergências. As comparações técnicas não autorizam a distribuição do kit.

## Opções de empacotamento

Uma edição própria a partir da revisão fixada poderia incluir só o JS necessário e os tipos conferidos. Ainda seria preciso resolver as atribuições, revisar dependências, atualizar o lock e inspecionar os arquivos distribuídos nos dois HTMLs e na imagem. O [Dockerfile medido](https://github.com/dellanio/solanomusic/blob/585f8f12fc64324966fb7579c7427e5326f633bf/Dockerfile) instala o pacote npm completo no estágio final.

Outra opção seria o [projeto original](https://github.com/foliojs/fontkit/blob/e0232dddbb4decf040e5ed1b10fd921c831d4e40/package.json), que conserva o aviso MIT. A versão examinada expõe [`encode()` para subconjuntos TrueType](https://github.com/foliojs/fontkit/blob/e0232dddbb4decf040e5ed1b10fd921c831d4e40/src/subset/TTFSubset.js), enquanto o [pdf-lib 1.17.1](https://github.com/Hopding/pdf-lib/blob/4beebbef7a261ed0be089bb1d63a5b6e28cc488a/src/core/embedders/CustomFontSubsetEmbedder.ts) espera `encodeStream()`. A migração exigiria adaptação e uma nova auditoria da cadeia.

O experimento recomendado mantém a biblioteca exclusivamente no ambiente de desenvolvimento e gera métricas e contornos das fontes autorizadas durante a compilação. A avaliação deve comparar as páginas nos mesmos leitores, o texto pesquisável, a qualidade dos glifos, o tamanho dos artefatos e a composição da imagem. Uma aprovação futura desse caminho preserva a divergência histórica do pacote.

## Repetição e controles

Com Node 24.24.0, instale as dependências da revisão e execute as suítes de controle. Os testes locais dispensam acesso aos repositórios de terceiros.

```sh
npm ci --ignore-scripts --no-fund --no-audit
./node_modules/.bin/vitest run tools/qa/licenca-fontes.test.ts tools/qa/fontkit.test.ts tools/qa/origem-remota.test.ts
```

A [primeira prova de comparação](https://github.com/dellanio/solanomusic/actions/runs/52261020870/job/161614605070) e os [controles de coleta](https://github.com/dellanio/solanomusic/actions/runs/52263666006/job/161623415493) registraram falhas antes das respectivas implementações. Os 16 testes das três suítes [passaram na execução final](https://github.com/dellanio/solanomusic/actions/runs/52264839131/job/161627248027). Cobrem mudança de um byte, versões diferentes com o mesmo JS, ausência de metadados e falhas de rede. Os controles com cópias locais validam o comparador. A prova de recompilação usa os arquivos da origem.

Para repetir a compilação, a matriz `origem` do [workflow](../../.github/workflows/core.yml) reconhece `[conferir-fontes]` no assunto do commit do PR. Cada execução mede uma biblioteca por trabalho e guarda os JSONs em `build/qa/origem`. O código 1 indica impossibilidade de concluir a coleta ou comparação. O código 2 indica divergência constatada. Uma execução sem o marcador pode pular a prova.

Após um [HTTP 503 durante a coleta do lamejs](https://github.com/dellanio/solanomusic/actions/runs/52262413956/job/161619301766), o [coletor](../../tools/qa/licenca-fontes.mjs) passou a limitar cada arquivo a cinco tentativas de 25 segundos para HTTP 429, respostas 5xx e expiração de tempo. A espera cresce de 1 a 8 segundos e respeita `Retry-After`. Acima de 30 segundos solicitados, a coleta falha. Após o terceiro erro, uma falha de servidor ou de tempo pode levar à [consulta do mesmo objeto Git](https://docs.github.com/en/rest/git/blobs#get-a-blob). Não se troca de rota por limite de frequência. Permanecem o limite de 512 KiB, a recusa de redirecionamentos e a rejeição imediata de bytes divergentes.

A [nova compilação do lamejs](https://github.com/dellanio/solanomusic/actions/runs/52264839131/job/161627247911) conferiu as 40 entradas e gerou os [259.508 bytes esperados](medicoes/origem-52264839131/lamejs.json). O resultado se restringe ao módulo medido. Os demais requisitos de distribuição do codificador permanecem no [levantamento anterior](licencas.md).

## Experimento de impressão sem o analisador em produção

A [página de controle](../../tools/qa/pdf-fonts.test.ts) usa as três fontes TTF, caracteres compostos e decompostos, um pentagrama e símbolos musicais. A [referência](../../tools/qa/pdf-reference.json) veio da [execução anterior à alteração](https://github.com/dellanio/solanomusic/actions/runs/52269630234/job/161643105359). Os cinco testes falharam pelas razões esperadas. A versão anterior aceitava a troca de fontes, incorporava apenas um TTF completo e incluía o analisador na aplicação.

### O que mudou no pacote

O [plug-in do Vite](../../tools/qa/pdf-fonts.ts) confere o SHA-256 do módulo UMD reproduzido na auditoria antes de carregá-lo, e os SHA-256 de Inter regular, Lora regular, Lora negrito e Bravura antes de analisá-los. O resultado é um módulo virtual com dados comprimidos. Ele contém métricas, códigos e avanços por glifo, substituições de caracteres isolados e contornos SVG de Bravura. O editor continua usando a fonte musical autorizada para a tela.

O [adaptador de impressão](../../src/workers/export/pdf-metrics.ts) confere as cópias de cada TTF, fornece as métricas ao pdf-lib 1.17.1 e incorpora o arquivo completo de cada face usada. O [exportador](../../src/workers/export/pdf.ts) continua a emitir um caractere NFC por vez e a desenhar símbolos como vetores. A adaptação é limitada a esse contrato do pdf-lib. Requer nova verificação ao mudar de versão, incorporar outras fontes ou introduzir composição de palavras inteiras. Fontes trocadas e glifos ausentes interrompem a operação.

O [inventário de desenvolvimento](../../tools/qa/licenses/packages.json) preserva a entrada da biblioteca para reproduzir a prova histórica. A [verificação do Vite](../../tools/qa/licenses.ts) rejeita a entrada em qualquer módulo de produção, incluindo os processadores. Os avisos dos dois HTMLs continuam a identificar as fontes da aplicação. O [inventário de produção](../../tools/qa/licenses-server.tsv) passa de 301 para 300 candidatos no lock, com os mesmos 99 opcionais. O [Dockerfile](../../Dockerfile) instala somente as dependências de produção no estágio final e interrompe a preparação se encontrar o pacote do analisador em qualquer nível de `node_modules`.

### Medição

A [execução principal](https://github.com/dellanio/solanomusic/actions/runs/52270999917/job/161647716928) e a [prova na imagem sem rede](https://github.com/dellanio/solanomusic/actions/runs/52270999917/job/161647716737) passaram. Os [registros dos dois trabalhos](medicoes/pdf-fontes-52270999917.json) provêm da revisão `6cde0a3b`.

| Medida | Versão anterior | Experimento |
| --- | ---: | ---: |
| Página de controle em PDF | 189.911 a 189.912 bytes | 326.943 bytes |
| Elementos vetoriais no PDF | 14 | 14 |
| Texto em NFC nos dois leitores | Referência | Igual |
| Pixels RGB no MuPDF | 1.191 × 1.684 | SHA-256 idêntico |
| Pixels RGB no Poppler | 1.191 × 1.684 | SHA-256 idêntico |
| HTML do editor | 4.909,28 kB | 4.973,54 kB |
| HTML do editor com gzip | 2.167,52 kB | 2.443,64 kB |
| HTML de impressão | 4.270,33 kB | 4.334,60 kB |
| HTML de impressão com gzip | 1.967,60 kB | 2.243,65 kB |

A execução de referência gerou a página duas vezes. A segunda gravação alimentou os leitores. A imagem de produção, sob o usuário `node` e sem rede, também gerou um PDF de 145.271 bytes com seu próprio controle. O tamanho desse controle não é comparável ao da página A4 acima.

Nos registros desta rodada, `pdfWorkers` conta somente blocos em base64 com o identificador de registro de fontes. O valor zero nos dois arquivos corresponde a JavaScript incorporado literalmente. A verificação posterior distingue `literal` de `pdfWorkersInBase64` e mantém a dupla inspeção dos HTMLs e módulos.

A comparação é entre cada leitor e sua própria referência a 144 dpi. O texto extraído é normalizado em NFC e tem os espaços removidos para evitar diferenças de segmentação. A captura mede o desenho de uma página sintética. Não estabelece equivalência para qualquer partitura. Incorporar os TTF completos altera o tamanho e a estrutura do PDF.

Para repetir, use as versões de Node, MuPDF e Poppler do [workflow](../../.github/workflows/core.yml). Na raiz do projeto, após preparar as dependências, execute os comandos abaixo.

```sh
./node_modules/.bin/vitest run tools/qa/pdf-fonts.test.ts tests/workers/pdf.test.ts tools/qa/licenses.test.ts
npm run build
.venv/bin/python tools/qa/pdf_fonts.py
```

A [prova dos leitores](../../tools/qa/pdf_fonts.py) exige os mesmos hashes RGB da referência, os mesmos caracteres, o mesmo papel e o mesmo número de vetores. Também procura os avisos das fontes e sequências de dados do analisador nos HTMLs e nos processadores PDF incorporados. O teste da imagem usa o assunto `[validar-imagem]` em um commit do PR, sem publicar a imagem. O ensaio histórico de origem continua disponível com `[conferir-fontes]`.
