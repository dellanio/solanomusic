# SM-61 · Prova independente das fontes do PDF

**29 de dezembro de 2026 · [PR #61](https://github.com/dellanio/solanomusic/pull/61) · [abd324a4](https://github.com/dellanio/solanomusic/commit/abd324a4754f1bb1b714fcb15388cd50e5e120f1)**

## Resultado

Foi possível gerar os dois HTMLs da revisão do [PR #60](https://github.com/dellanio/solanomusic/pull/60) sem executar o JavaScript de `@pdf-lib/fontkit`. O editor e a impressão usaram a tabela produzida por [um leitor independente](../../tools/qa/pdf_table.py). Cada HTML coincidiu byte a byte com a compilação de controle, verificado com `cmp`. A comparação também passou quando os diretórios de JavaScript do analisador de desenvolvimento ficaram fora da cópia de trabalho.

| Arquivo | Bytes | SHA-256 |
| --- | ---: | --- |
| Tabela antes da compressão | 2.483.425 | `35df2dfdfd2936c108ed4b3e9fbb1d435ff5dfbab23ac29a023d5f2306f10a41` |
| Editor | 5.284.307 | `f173e113da6e7520234a2d463040574cc84bdae24c450faf81485d734705e57e` |
| Impressão | 4.388.936 | `479ad70eaa56c24f7153b0e3c81770e6c0f124cf5cb31da4d0f4953d9c92d957` |

A tabela cobre 3.650 contornos de Bravura, 2.849 entradas de Inter regular e 778 de cada face de Lora. A leitura reproduz a variante de U+0402 do negrito e a substituição de três escalares invisíveis em Inter. Não é um leitor de fontes arbitrárias. As entradas precisam coincidir com os quatro resumos da [referência de impressão](../../tools/qa/pdf-reference.json).

A [compilação](../../tools/qa/pdf-fonts.ts) só aceita o arquivo opcional com o tamanho e o resumo fixados. Se a variável estiver definida e a tabela faltar ou for diferente, a compilação falha. O [teste](../../tools/qa/pdf-table.test.ts) rejeita inclusive a alteração de um único byte no mesmo comprimento. O teste original falhou porque ignorar a entrada e calcular a tabela pelo caminho habitual escondia essa troca.

## Reprodução local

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

## Limites e decisão

A prova revalida um caminho alternativo com as quatro fontes atuais. O caminho padrão continua usando o módulo de desenvolvimento verificado. A divergência da publicação histórica, a análise dos avisos, os termos dos dados Unicode e a oferta dos materiais continuam registrados em [origem das fontes](fontkit.md) e [licenças](licencas.md). Não houve distribuição, mudança de dependência obrigatória ou homologação jurídica.
