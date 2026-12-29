# SolanoMusic · Como remontar o editor com o codificador MP3

Material técnico para avaliação em uma pasta descartável. A revisão do SolanoMusic e a origem do codificador constam de `ORIGEM.json`. O diretório `editor/` contém o código do editor, as entradas para impressão, os avisos e uma prova com dados sintéticos. O diretório `codec/` contém as entradas da compilação do módulo ES de @breezystack/lamejs 1.2.7. Os dois diretórios têm seus próprios manifestos e arquivos de versões.

## Conferir a cópia

Antes de instalar dependências, compare o SHA-256 de `SHA256SUMS` com o informado por quem preparou esta revisão, por um canal confiável. Confira todos os arquivos em um ambiente Linux de testes.

```sh
sha256sum SHA256SUMS
sha256sum --check --strict SHA256SUMS
```

Os resumos detectam alterações em relação ao inventário. Para conferir a procedência de uma montagem original, use também o verificador do projeto em uma cópia confiável da revisão indicada. Guarde a montagem intacta e trabalhe em uma segunda cópia.

## Alterar e testar

Use Python 3.12, Node.js 24.24.0, npm e pnpm 8.15.9. A instalação consulta os registros dos pacotes. As dependências de terceiros não estão incluídas. Use uma máquina descartável sem contas, credenciais ou partituras privadas. Examine primeiro o código que pretende executar.

1. Em `editor/`, instale as dependências e faça a prova de referência.

```sh
npm ci --ignore-scripts --no-fund --no-audit --engine-strict
python3 -m venv .venv
.venv/bin/python -m pip install --only-binary=:all: -r tools/qa/requirements-pdf.txt
.venv/bin/python tools/qa/pdf_table.py
export SM61_TABELA_PDF="$PWD/build/fontes/tabela-pdf.json"
node_modules/.bin/vitest run tests/workers/audio/encode.test.ts
npm run build
```

2. Em `codec/`, instale as dependências do codificador. Edite a cópia de trabalho em `src/js/` se desejar. Mantenha a interface de `Mp3Encoder`. Compile a versão escolhida.

```sh
pnpm install --frozen-lockfile --ignore-scripts
pnpm run build
```

3. Na raiz desta cópia de trabalho, substitua o módulo ES no editor já preparado e reconstrua os dois HTMLs.

```sh
cp codec/dist/lamejs.js editor/node_modules/@breezystack/lamejs/dist/lamejs.js
cd editor
node_modules/.bin/vitest run tests/workers/audio/encode.test.ts
npm run build
```

Executar `npm ci` de novo reinstala o módulo original. Abra `dist/index.html` em um perfil de navegador novo e sem rede. Na demonstração, escolha **Exportar**, confira os timbres, aceite a síntese e escolha **Baixar MP3**. Abra o áudio em um leitor independente. O segundo HTML fica em `build/press/index.html`.

## Alcance

A prova trata do editor local com saída MP3. Não inclui um ambiente hospedado, uma conta Google, credenciais de serviço, timbres externos ou autorização para distribuir uma versão alterada. Confira os avisos da edição antes de qualquer entrega, inclusive a indicação de alterações no codec. Consulte `editor/LICENSE`, `codec/LICENSE`, `editor/tools/qa/licenses/LGPL-3.0.txt` e a seção de licenças do editor.
