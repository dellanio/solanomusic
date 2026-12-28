# SM-52 · Impressão vetorial de grade, folha e partes

[Execução dos controles](https://github.com/dellanio/solanomusic/actions/runs/52235910549) · [Dados das cinco páginas](medicoes/pdf-ci-52235910549.json) · [Leitor de controle](../../tools/qa/pdf.py)

As saídas de prova derivam da mesma grade de oito compassos com duas estrofes e cifras. A flauta conserva o tom de referência. O clarinete em Si bemol tem dois sustenidos na escrita, cifra transposta, tamanho Carta em paisagem e quebra no quinto compasso. A folha de exercícios é um controle separado gerado no editor.

| Vista | Papel | Páginas | Imagens produzidas dos PDFs |
|---|---|---:|---|
| Grade geral | A4 retrato | 1 | [Grade](telas/grade-1.jpg) |
| Flauta | A4 retrato | 1 | [Parte](telas/flauta-1.jpg) |
| Clarinete | Carta paisagem | 2 | [Primeira](telas/clarinete-1.jpg) · [Segunda](telas/clarinete-2.jpg) |
| Folha de exercícios | A4 retrato | 1 | [Folha](telas/folha-1.jpg) |

## Falha identificada e correção

As primeiras provas preservavam caracteres pesquisáveis com contornos invisíveis. A comparação entre leitores sozinha não detectou a perda. O [controle de regressão](https://github.com/dellanio/solanomusic/actions/runs/52235357102) passou a procurar letras individuais nas duas estrofes e detectou pixels vazios. O gerador agora incorpora Inter completa e reutiliza a referência enquanto a fonte não muda. Lora atende aos títulos e o Bravura fornece contornos vetoriais. Os arquivos revistos passaram na contagem de palavras, na presença de tinta em cada letra dos controles e na inspeção das abreviações. O resultado anterior não serve como aprovação.

O leitor compara o número e o tamanho das páginas, os vetores, as fontes incorporadas, a ausência de imagens raster e os textos de ferramentas. MuPDF e Poppler rasterizam a 96 dpi. A diferença média absoluta dos canais deve ficar abaixo de 6 na escala de 0 a 255. As caixas das letras são conferidas em escala de cinza a 288 dpi. Revisar também a aparência final e a ancoragem das estrofes em controles com melisma, hífen, muitas notas e mudanças de sistema.

Reprodução com `npm run build`, `npm run test:web` e `.venv/bin/python tools/qa/pdf.py` após preparar o ambiente e instalar Poppler. Os arquivos PDF de teste ficam nos artefatos do Actions. A passagem destes controles é parcial. Ainda faltam a prova física, a revisão das colisões em obras densas e os dispositivos reais do piloto.
