# SM-52 · I06 · Grade, partes e folha de exercícios

**SolanoMusic 0.3.0.** A amostra sintética *Quatro sinais* percorre o [caso I06](../solanomusic-plano.md#anexo--regressões-obrigatórias) a partir de uma única obra na revisão 18. As duas pautas têm oito compassos em 4/4. Nos compassos 1, 3, 5 e 7 começam os exercícios PULSO, ESCUTA, GRUPO e FECHO.

## Critérios por documento

| Saída | Papel e orientação | Compassos por página | Último ataque de cada compasso |
| --- | --- | --- | --- |
| Grade de flauta e clarinete em Si bemol | A4 retrato | 1 a 4 · 5 a 8 | Dó4 na flauta e Ré4 no clarinete |
| Folha de flauta com quatro exercícios | A4 retrato | 1 a 8 | Dó4 |
| Parte de clarinete em Si bemol | Carta paisagem | 1 a 2 · 3 a 6 · 7 a 8 | Ré4 |
| ZIP das duas partes | Conforme cada parte | 1 página de flauta e 3 de clarinete | Mesmo desenho do PDF avulso de cada parte |

O ataque do quarto tempo tem altura real Dó4, MIDI 60, nas duas pautas. A distância até a linha inferior da clave de Sol distingue as posições escritas na prova. Cada ataque traz duas palavras exclusivas, uma em cada estrofe. No fim do oitavo compasso devem aparecer **Cor** e **Fim** na flauta, **Cais** e **Trem** no clarinete. A ausência dessas palavras pode denunciar um corte no fim do sistema mesmo com a contagem de páginas correta.

## Como verificar

1. O [ensaio de navegador](../../tests/web/regressoes-pdf.browser.test.ts) abre a partitura em uma origem de teste sem rede. Em **Exportar → Ver prova**, mede os retângulos das notas e das sílabas no papel visível. Compara títulos, sistemas, compassos, pautas, altura escrita, texto, ordem das estrofes e ausência de sobreposição de caixas. Usa os intervalos da tabela como referência independente da paginação da aplicação. Em cada download individual observa também o papel usado para gerar o PDF e compara as posições e fontes com as da prova visível. A 1440 px verifica os três documentos. A 360 px repete o percurso da grade.
2. O teste baixa três PDFs e o ZIP. Confere revisão, nomes únicos, páginas, dimensões e igualdade dos comandos de desenho de cada página entre a parte avulsa e a compactada. Datas do arquivo e outros metadados não entram na comparação dos comandos. O projeto persistido deve permanecer idêntico depois de cada download.
3. A [inspeção geral de PDF](../../tools/qa/pdf.py) abre os três PDFs avulsos em MuPDF e Poppler. Verifica contagem, fontes incorporadas, vetores, ausência de imagens rasterizadas e de rótulos de ferramentas. A diferença média absoluta dos canais RGB entre as duas renderizações a 96 dpi precisa ser inferior a 6 em cada página, na escala de 0 a 255.
4. A [inspeção local detalhada](../../tests/acceptance/impressao.py) usa os documentos avulsos e as entradas do ZIP abertas em memória. Confere a presença de cada palavra na página esperada nos dois leitores, as caixas de texto de MuPDF e a tinta de cada letra e de cada cabeça a 288 dpi nos dois leitores. A comparação dos centros aproveita as [tolerâncias dos 66 perfis](../../tests/qa/perfis.py) de 1,5 ponto horizontal e 1,2 vertical. O total esperado, incluindo as cópias do ZIP, é de 10 páginas, 48 cabeças e 96 palavras de controle.

### Reprodução local

Na raiz de uma cópia de teste limpa, usar as dependências da aplicação, Chromium, Poppler com `pdfinfo`, `pdftoppm` e `pdftotext`, e um ambiente Python com PyMuPDF, Pillow e Mido. O leitor de perfis importa Mido. Se o navegador estiver em um caminho local, definir `CHROME_PATH` para o executável.

```sh
npm run build
npx vitest run --hookTimeout=35000 tests/web/regressoes-pdf.browser.test.ts
.venv/bin/python tools/qa/pdf.py
.venv/bin/python -B tests/acceptance/impressao.py
```

Examinar em `build/qa/` os PDFs `i06-grade.pdf`, `i06-folha.pdf`, `i06-clarinete.pdf`, o arquivo `i06-partes.zip` e as posições da prova em `i06-provas.json`. O ensaio de celular acrescenta `i06-celular.json`. A inspeção geral produz `pdf.json` e uma imagem por página avulsa. A detalhada produz `i06.json` ao concluir todas as verificações. A suíte de navegador inclui a comparação de geometria. A inspeção detalhada com dois leitores é uma etapa local adicional.

## Evidência e limites

O ensaio antes do ajuste encontrou a cabeça do último ataque do compasso 1 da grade 11,14 pt acima do local indicado pela prévia. A folha chegou a 64,39 pt de desvio no último sistema. A regra de espaçamento do painel de exportação também atingia os sistemas musicais, que usam o elemento `section`. O estilo do título do diálogo mudava a margem e o espaçamento das letras no cabeçalho das páginas seguintes. Em 360 px a redução arredondava a altura de cada caixa de sílaba para 4 px, embora as linhas estivessem a 3,81 px uma da outra.

A correção limita as regras de espaçamento às seções diretas do painel e preserva o título da continuação. Na miniatura, o navegador usa precisão geométrica para as sílabas. A comparação usou as mesmas tolerâncias antes e depois. Nos PDFs avulsos, os textos extraídos e os centros das cabeças permaneceram iguais.

| Medição local | Resultado |
| --- | --- |
| [Centros dos últimos ataques](medicoes/impressao-i06/centros.tsv) | Nas seis páginas avulsas, o maior desvio vertical entre a prévia em 1440 px e as cabeças vetoriais caiu de 64,3942 para 0,3051 pt. O maior desvio horizontal permaneceu em 0,2618 pt. |
| [Prévia e suporte de impressão](medicoes/impressao-i06/previas.tsv) | Nas duas larguras, os maiores desvios dos alvos de seleção foram 0,4819 pt horizontal e 0,7735 pt vertical. A dimensão normalizada em 360 px foi 595,2393 × 841,8823 pt. O A4 do arquivo mede 595,276 × 841,890 pt. |
| Tamanhos de fonte na prova | Título 26 pt, subtítulo 15 pt, exercício 12 pt, abreviatura 9 pt, título de continuação 15,75 pt e sílabas de 6,94 a 6,95 pt. O maior desvio de tamanho entre a prévia e o suporte de impressão foi inferior a 0,001 pt. |
| [MuPDF e Poppler](medicoes/impressao-i06/leituras.tsv) | Dez páginas lidas, 48 cabeças, 96 palavras e 318 letras verificadas. Diferença média por página de 1,0148 a 3,0542 nas seis páginas avulsas. As entradas do ZIP participaram dos testes de texto e visibilidade a 288 dpi. O traço identifica medições ausentes ou que só se aplicam ao PDF avulso. |

Como controle, três cópias modificadas em memória foram rejeitadas. A primeira ocultou a letra **F** de **Fim** sob um retângulo branco e manteve o texto pesquisável. A segunda cobriu a cabeça do último ataque do compasso 8. A terceira perdeu a última página de clarinete. Os erros indicaram a letra sem tinta, a nota invisível e a contagem de páginas, respectivamente.

A execução local passou em `npm run build`, em `npm run check` com 667 testes aprovados e em todos os 86 testes de `npm run test:web`. Os três testes de emulador não fazem parte desta rodada. Os dois scripts de leitura passaram depois da geração dos arquivos.

A prova é digital e local. Ainda cabe revisar em papel a legibilidade dos textos, as viradas de página e a adequação da escrita para o intérprete. A fila autenticada de impressão e o aceite em homologação têm verificações próprias.


## Capturas do navegador

[Prova em 360 e 1440 px e páginas das três vistas](https://github.com/dellanio/solanomusic/actions/runs/52296299410/artifacts/18051580594). O artefato pode expirar em 11 de janeiro de 2027. A tabela de coordenadas permanece versionada. Use o roteiro acima para repetir os testes após mudanças na diagramação.
