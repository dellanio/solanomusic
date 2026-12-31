# Auditoria histórica do analisador de fontes

Esta pasta é independente do editor. O pacote 1.1.1 aqui fixado serve exclusivamente como amostra para leitura de bytes. Não importe nem execute o pacote. Para comparar os módulos sem alterar as dependências do editor, na raiz do repositório execute os comandos abaixo após a instalação normal.

```sh
npm ci --prefix tools/qa/historico --ignore-scripts --no-audit --no-fund
npm run test:historico
```

A auditoria integral no Actions mantém o código 2 nos dois comparadores de origem para uma edição reprovada. A prova histórica exige esse diagnóstico, confere o relatório inteiro contra a coleta 52549126472, salvo o identificador da imagem de compilação, e exige ausência do analisador no lock principal. Qualquer diferença, inclusive uma publicação corrigida, exige nova revisão. O teste não autoriza redistribuir o pacote. A leitura independente dos PDFs usa os bytes desta amostra para procurar indícios de incorporação nos dois HTMLs.

A instalação comum usa a tabela de FontTools compactada no repositório. A preparação do Orca e o Docker geram os dados novamente. Para reproduzir o arquivo compactado com Node 24.24.0 após a preparação, execute na raiz

```sh
.venv/bin/python tools/qa/pdf_table.py
node -e "const fs=require('node:fs'),z=require('node:zlib'); fs.writeFileSync('tools/qa/tabela-pdf.br',z.brotliCompressSync(fs.readFileSync('build/fontes/tabela-pdf.json'),{params:{[z.constants.BROTLI_PARAM_QUALITY]:6}}))"
git diff --exit-code tools/qa/tabela-pdf.br
```

A tabela contém contornos de Bravura e métricas de Inter e Lora. Consulte os avisos e os termos OFL preservados no projeto. A conferência compara tamanho e SHA-256 descompactados e os hashes das quatro fontes originais.
