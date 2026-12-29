# Fase 2 · Evidências do editor web 0.2.0

O piloto cobre a edição local de uma parte de até quatro vozes. As [capturas de computador](editor-desktop.png) e [celular](editor-celular.png) foram produzidas com o HTML compilado no Chromium, em janelas de 1440 × 900 e 390 × 844 pixels. São exemplos do mesmo documento.

## Como verificar

No ambiente de desenvolvimento, use Node.js 24.24.0 com npm e Google Chrome. Para outro Chromium instalado, indique o executável na variável opcional `CHROME_PATH`.

```sh
npm ci --ignore-scripts --engine-strict
npm run check
npm run build
npm run test:web
npm run test:layout
npm run test:reference
```

O último comando requer rede na primeira busca da versão fixada do OpenSheetMusicDisplay e depois pode usar a [cópia conferida](fase-1.md). A comparação é uma prova separada de leitura. O editor portátil funciona sem esse download e incorpora as fontes e licenças no HTML. O arquivo compilado fica fora do Git.

| Tarefas do plano | Evidência e critério de aceite |
| --- | --- |
| 08–10 | Criar oito compassos, conferir o terceiro tempo na voz 2 a 100% e 200%, redistribuir as linhas na tela estreita e repetir. Prévia de Mi5 e recarga da obra no navegador. |
| 11–12 | As duas paletas contêm oito abas, com os mesmos 160 comandos. O teste confere que a segunda paleta encaixada à direita deixa a folha livre em 1440 px. A bandeja pode ser recolhida e recuperada. |
| 13–14 | Um arraste aplica um acento a quatro notas. Um desfazer retira os quatro. Favoritar não cria uma revisão musical. Busca sem acento abre Anacruse e a seleção de favoritos sobrevive à recarga. |
| 15–19 | Anacruse e sua duração, ligaduras, ataques, cópia de uma tercina completa, distribuição de estrofes e transposição de cifras. Os testes cobrem operações no modelo. O editor rejeita um corte que retiraria uma pausa anotada ou uma parte da tercina. |
| 20–21 | Duplicar, reordenar mantendo os identificadores e paginar após o quarto sistema. A impressão do exemplo com quatro exercícios, partindo da vista de telefone, gera um PDF A4 com uma página. |
| Exportação experimental | O navegador baixa MIDI e .solano. O teste reabre a cópia e confere a dinâmica. Os testes do núcleo verificam os eventos MIDI e a integridade do projeto. |

Veja [os testes do editor](../../tests/web), [os testes musicais](../../tests/core) e [o catálogo](../../src/web/catalog.ts). Os testes de navegador rodam via Vitest com Playwright Core.

## Limites conhecidos

- Os testes de tela estreita usam Chromium com tamanho de janela simulado. Ainda faltam aparelhos físicos, outros navegadores e o piloto de primeira nota em até 90 segundos.
- O catálogo disponibiliza os comandos descritos no [guia](../editor.md). Instrumentos personalizados dispõem de nome e transposição. A edição de conjuntos, a pauta dupla de piano, tablatura e notações especializadas ainda exigem trabalho.
- A reprodução usa síntese simples. Ela considera alturas, acordes, ligadura de prolongamento, algumas dinâmicas, articulações e repetições simples. Ornamentos, saltos, pedal e técnicas instrumentais podem ser apenas indicações visuais. Linhas e ligaduras entre sistemas podem mostrar somente a saída.
- O formato .solano é experimental. As novas propriedades são opcionais para leitura de obras antigas. A versão anterior pode recusar documentos com os novos campos. A cópia local depende do armazenamento do navegador.
- A impressão usa a janela do navegador e quatro sistemas por página. O dimensionamento de referência da pauta é 7 mm. Partituras densas, muitas estrofes e títulos longos ainda exigem conferir a prévia de impressão. O aviso de página adicional usa a contagem de sistemas.
- A versão não contém credenciais, login do produto, Firebase, Drive, MP3 ou abertura direta de arquivos Encore e Finale.
