# SM-61 · Fontes da edição e impressão

**31/12/2026 · Atualização** — O editor e a impressão usam a tabela verificada de FontTools em todas as instalações, inclusive somente com Node. O histórico abaixo descreve revisões anteriores. O pacote reprovado foi separado em [ambiente próprio de auditoria](../../tools/qa/historico/README.md), com instalação obrigatória antes das provas históricas e da leitura independente dos dois HTMLs.

**29 de dezembro de 2026 · [PR #66](https://github.com/dellanio/solanomusic/pull/66)** · [Testes](https://github.com/dellanio/solanomusic/commit/1a78df606811cbd468466f3a6db556359079dea7) · [Implementação](https://github.com/dellanio/solanomusic/commit/865a29ffc2e97730db9a922b750b33d645c112c6) · [Automação](https://github.com/dellanio/solanomusic/commit/e9e7ce2b74f169ebe7e4b496daa0f556ec4ba5eb) · [Verificações](https://github.com/dellanio/solanomusic/actions/runs/52581792255)

## Caminhos de compilação

O [Orca](../../tools/orca_setup.py) instala as ferramentas na pasta da worktree, instala o VexFlow e gera `build/fontes/tabela-pdf.json`. O [gerador](../../tools/qa/pdf_table.py) lê somente as quatro fontes fixadas. O arquivo é substituído após a verificação do resumo, em uma única operação no mesmo diretório. Fica fora da pasta de evidências do Actions e do Git.

- A compilação principal no GitHub e a verificação dos 66 perfis exigem essa tabela por meio de `SM61_TABELA_PDF`. Um caminho explícito tem prioridade. Um arquivo ausente nesse caminho, inválido ou com um único byte alterado interrompe a compilação.
- A [imagem privada](../../Dockerfile) gera a tabela em um estágio com Python 3.12. O estágio de impressão recebe o arquivo verificado. A imagem final recebe o HTML de impressão, sem o ambiente de geração. O [teste da imagem privada](https://github.com/dellanio/solanomusic/actions/runs/52581792255/job/162700305741) confirmou o mesmo resumo da tabela com as versões fixadas.
- Sem a variável, o Vite e a [prova de caracteres](../../tools/qa/proof-glyphs.ts) usam a tabela preparada quando presente. Ambos recusam o arquivo corrompido. Uma instalação somente com Node, sem a tabela, usa o módulo de desenvolvimento conferido. Esse caminho permanece nos ensaios separados de navegadores, resposta e troca do codificador. O resultado de ambos os caminhos deve coincidir com o mesmo SHA-256.
- Para exigir o leitor independente em toda compilação local após o preparo, defina a variável no terminal. Se remover a pasta `build`, repita a geração antes de compilar.

## Comparação com a revisão anterior

Os três testes iniciais detectaram que a preparação não gerava a tabela, que um arquivo local incorreto passava despercebido e que o kit de remontagem não incluía o gerador. A seleção de 19 testes passou após as correções. Em uma cópia de trabalho sem os diretórios de JavaScript de desenvolvimento de `@pdf-lib/fontkit`, 8 dos 19 testes e os dois builds passaram. Os diretórios foram restaurados antes da inspeção dos HTMLs. MuPDF e Poppler conferiram a página de controle contra os respectivos resumos RGB.

A comparação com [a base do PR #65](https://github.com/dellanio/solanomusic/commit/aaf3ea022b92fc42cc1d56cce035cfc61b6fd9a5) passou com `cmp`. Em outra pasta descartável, o kit com 239 arquivos do editor e 40 do codificador recompilou os mesmos HTMLs primeiro com Node e depois com a tabela preparada. As duas execuções usaram dependências locais já instaladas. O ensaio de troca efetiva do codificador é [uma prova separada](remontagem.md).

| Arquivo | Bytes | SHA-256 |
| --- | ---: | --- |
| Tabela antes da compressão | 2.483.425 | `35df2dfdfd2936c108ed4b3e9fbb1d435ff5dfbab23ac29a023d5f2306f10a41` |
| Editor | 5.286.617 | `3c11da560e1c2b1b531a6cb10afc8f9b985cfbfcf49efc250fcbb5d0d53cc946` |
| Impressão | 4.388.965 | `e03fb7f7b95236d93f5e10c3bd1c8f0c2eab5511e0067fd6afd604f24766f2fb` |

A execução local usou Python 3.13.5, FontTools 4.57.0 e Brotli 1.1.0. Outra execução com FontTools 4.61.1 e o mesmo Brotli produziu a mesma tabela. O [ambiente preparado](../../tools/qa/requirements-pdf.txt) fixa FontTools 4.61.1 e Brotli 1.2.1. A versão 1.2.1 corrige uma escrita fora dos limites no decodificador, e o texto da licença tem os mesmos bytes da 1.2.0. O Actions registra versões, licenças declaradas e resumos dos arquivos de licença em `leitores-fontes.json`. A revisão de distribuição permanece aberta.

## Conferência dos avisos dos leitores

[PR #70](https://github.com/dellanio/solanomusic/pull/70) · [Implementação](https://github.com/dellanio/solanomusic/commit/3371a99053d6d707eed91e9b31fe1244d809ff29) · [Referência com SHA-256](../../tools/qa/pdf-readers.json) · [Testes](../../tools/qa/test_pdf_readers.py)

No [job do editor do PR #68](https://github.com/dellanio/solanomusic/actions/runs/52588189235/job/162722464632), o arquivo `leitores-fontes.json` do artefato `solanomusic-provas` registrou as versões, licenças declaradas e resumos dos avisos instalados em Linux. A conferência dos bytes nas revisões dos mantenedores coincidiu nos três arquivos.

| Pacote | Arquivo de origem | Conteúdo verificado |
| --- | --- | --- |
| FontTools 4.61.1 | [LICENSE](https://github.com/fonttools/fonttools/blob/0a6517921cb779fef919a5e2cbc1a01e77375ced/LICENSE) | Licença MIT |
| FontTools 4.61.1 | [LICENSE.external](https://github.com/fonttools/fonttools/blob/0a6517921cb779fef919a5e2cbc1a01e77375ced/LICENSE.external) | Fontes de teste sob OFL 1.1, Adobe AGL e AGLFN sob BSD de três cláusulas, cu2qu sob Apache 2.0 e atribuições de PyFilesystem2 |
| Brotli 1.2.1 | [LICENSE](https://github.com/google/brotli/blob/db24a98aed38a16de78cc05ca15cdd8dc2a0d92d/LICENSE) | Licença MIT |

A regra anterior aceitava a retirada de `LICENSE.external` quando restava a licença principal. O [controle](../../tools/qa/pdf_readers.py) confere os arquivos registrados nos metadados da instalação. Inclui todos os caminhos na pasta `licenses` e os nomes iniciados por LICENSE, LICENCE, COPYING, NOTICE ou COPYRIGHT. O programa grava a coleta em `build/qa/leitores-fontes.json` antes de compará-la à referência. Mudanças de nome, conteúdo, versão ou licença exigem nova revisão. A ausência de um pacote ou falha de leitura também interrompe a verificação.

Para repetir, execute `python3 tools/qa/test_pdf_readers.py` com a biblioteca padrão. Em Linux, após preparar o Orca, rode `.venv/bin/python tools/qa/pdf_readers.py`. A CI faz a verificação na instalação do editor e quando a prova dos perfis é selecionada. O Docker aplica o mesmo controle na etapa de métricas antes de gerar a tabela. A imagem final recebe apenas o resultado da compilação de impressão dessa etapa. As ferramentas Python de leitura de fontes ficam fora da imagem final.

Os oito testes passaram localmente, incluindo a perda de um aviso externo e a presença de um aviso em subpasta com outro nome. Passaram também 20 testes relacionados. A comparação local com [o PR #69](https://github.com/dellanio/solanomusic/commit/76182c9130081fafd77528e7ba36f3af91e0edbe) encontrou os mesmos bytes no editor e no HTML de impressão. O escopo se limita aos avisos declarados pelas duas ferramentas de compilação. Continuam pendentes a análise do caminho somente com Node e a decisão dos responsáveis pela distribuição.

## Reprodução em uma cópia limpa

Use Python 3.12 com venv, Node 24.24.0 e Poppler. O controle inicial requer uma cópia sem a tabela local.

```sh
set -eu
unset SM61_TABELA_PDF
test ! -e build/fontes/tabela-pdf.json
npm ci --ignore-scripts --engine-strict
npm run build
mkdir -p build/qa
cp dist/index.html build/qa/editor-controle.html
cp build/press/index.html build/qa/press-controle.html
python3 tools/orca_setup.py
export SM61_TABELA_PDF="$PWD/build/fontes/tabela-pdf.json"
node_modules/.bin/vitest run tools/qa/pdf-table.test.ts tools/qa/pdf-fonts.test.ts tests/layout/proof-fonts.test.ts
npm run build
cmp dist/index.html build/qa/editor-controle.html
cmp build/press/index.html build/qa/press-controle.html
.venv/bin/python tools/qa/pdf_fonts.py
```

## Ensaio histórico anterior à adoção

**29 de dezembro de 2026 · [PR #61](https://github.com/dellanio/solanomusic/pull/61) · [abd324a4](https://github.com/dellanio/solanomusic/commit/abd324a4754f1bb1b714fcb15388cd50e5e120f1)**

### Resultado

Foi possível gerar os dois HTMLs da revisão do [PR #60](https://github.com/dellanio/solanomusic/pull/60) sem executar o JavaScript de `@pdf-lib/fontkit`. O editor e a impressão usaram a tabela produzida por [um leitor independente](../../tools/qa/pdf_table.py). Cada HTML coincidiu byte a byte com a compilação de controle, verificado com `cmp`. A comparação também passou quando os diretórios de JavaScript do analisador de desenvolvimento ficaram fora da cópia de trabalho.

| Arquivo | Bytes | SHA-256 |
| --- | ---: | --- |
| Tabela antes da compressão | 2.483.425 | `35df2dfdfd2936c108ed4b3e9fbb1d435ff5dfbab23ac29a023d5f2306f10a41` |
| Editor | 5.284.307 | `f173e113da6e7520234a2d463040574cc84bdae24c450faf81485d734705e57e` |
| Impressão | 4.388.936 | `479ad70eaa56c24f7153b0e3c81770e6c0f124cf5cb31da4d0f4953d9c92d957` |

A tabela cobre 3.650 contornos de Bravura, 2.849 entradas de Inter regular e 778 de cada face de Lora. A leitura reproduz a variante de U+0402 do negrito e a substituição de três escalares invisíveis em Inter. Não é um leitor de fontes arbitrárias. As entradas precisam coincidir com os quatro resumos da [referência de impressão](../../tools/qa/pdf-reference.json).

A [compilação](../../tools/qa/pdf-fonts.ts) só aceita o arquivo opcional com o tamanho e o resumo fixados. Se a variável estiver definida e a tabela faltar ou for diferente, a compilação falha. O [teste](../../tools/qa/pdf-table.test.ts) rejeita inclusive a alteração de um único byte no mesmo comprimento. O teste original falhou porque ignorar a entrada e calcular a tabela pelo caminho habitual escondia essa troca.

### Reprodução na revisão antiga do PR #61

A geração foi executada em Linux com Python 3.13.5, FontTools 4.57.0 e Brotli 1.1.0. Os componentes opcionais ficam no ambiente de verificação. O projeto continua usando Node 24.24.0 para os dois builds. Para a leitura da página de controle, foram usados Python 3.12.16, PyMuPDF 1.26.6 e Poppler. Use uma instalação limpa com as dependências do projeto e um interpretador com as duas bibliotecas opcionais. O comando abaixo supõe que o segundo interpretador esteja em `/usr/bin/python3`.

```sh
set -eu
unset SM61_TABELA_PDF
mkdir -p build/qa
npm run build
cp dist/index.html build/qa/editor-controle.html
cp build/press/index.html build/qa/press-controle.html
/usr/bin/python3 tools/qa/pdf_table.py
export SM61_TABELA_PDF="$PWD/build/qa/tabela-pdf.json"
node_modules/.bin/vitest run tools/qa/pdf-table.test.ts tools/qa/pdf-fonts.test.ts tools/qa/licenses.test.ts
npm run build
cmp dist/index.html build/qa/editor-controle.html
cmp build/press/index.html build/qa/press-controle.html
python3 tools/qa/pdf_fonts.py
unset SM61_TABELA_PDF
```

O ensaio normal teve 12 testes aprovados, incluindo a cobertura de caracteres da prova. A seleção alternativa teve 11 testes aprovados, repetidos na cópia isolada. A tabela gerada fica em `build/qa` e não é versionada.

### Ensaio de isolamento

A cópia foi feita em pasta temporária irmã, a partir de `git archive HEAD`. Ao copiar as dependências, foram excluídos apenas os diretórios `dist`, `es` e `lib` de `@pdf-lib/fontkit`, além dos caches do Vite. Foram mantidos o manifesto, a declaração de tipos e o inventário. Antes da prova foi conferido que não restava JavaScript nesse pacote e que `require.resolve("@pdf-lib/fontkit")` falhava. Não altere a instalação original.

Após gerar a tabela, rodar os 11 testes e compilar na cópia, a página de controle de 326.942 bytes foi conferida no ambiente de auditoria completo. Esse ambiente lê os módulos originais para procurar sinais de inclusão nos HTMLs. Os dois leitores confirmaram texto em NFC, três fontes, 14 elementos vetoriais e imagens de 1.191 × 1.684 pixels com os mesmos resumos RGB das respectivas referências. Os bytes do arquivo PDF podem variar com os metadados da gravação.

### Limites e decisão

A prova revalida um caminho alternativo com as quatro fontes atuais. Na revisão do PR #61 o caminho padrão ainda usava o módulo de desenvolvimento verificado. A divergência da publicação histórica, a análise dos avisos, os termos dos dados Unicode e a oferta dos materiais continuam registrados em [origem das fontes](fontkit.md) e [licenças](licencas.md). Não houve distribuição, mudança de dependência obrigatória ou homologação jurídica.
