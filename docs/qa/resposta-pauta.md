# SM-58 · Movimento da seleção e resposta da pauta

Na grade de flauta e clarinete, avançar um tempo na flauta e voltar criava **quatro alterações na pauta do clarinete** sem mudar nenhuma nota. O [ensaio inicial](https://github.com/dellanio/solanomusic/actions/runs/52307338898/job/161768936861) reproduziu o custo em 360 e 1440 px. O [mesmo percurso após a correção](https://github.com/dellanio/solanomusic/actions/runs/52308896977/job/161774186808) contou **zero** nas duas larguras. O contador observa mudanças no estilo e nos nós da camada de seleção, sem medir o trabalho interno da GPU.

O desenho associa a seleção local a cada elemento SVG por uma referência fraca. Ele considera somente a voz, o instante e as marcações daquele trecho. Se a camada foi substituída ou o músico mudou a seleção, o desenho é atualizado. O teste verifica também a troca de pauta por clique, a remoção do cursor anterior e a igualdade da partitura salva.

## Obra média

Doze pautas, 120 compassos e 10 mil eventos. Há 30 amostras de primeiro acesso e 30 de recarga por largura e execução completa. Os três valores são p95 em milissegundos. Abertura conta até o primeiro compasso visível com as fontes prontas, descontado o preparo do controle. A nota deve aparecer com o identificador salvo em dois quadros. Gravação local termina na volta da escrita no armazenamento do navegador, conferida depois da pintura.

| Revisão e ensaio | Largura | Condição | Abrir | Inserir | Salvar |
| --- | ---: | --- | ---: | ---: | ---: |
| b1285935 local | 1440 | Primeira | 1.124,5 | 80,3 | 18,3 |
| b1285935 local | 1440 | Recarga | 927,2 | **144,0** | 32,6 |
| [60dc168d](https://github.com/dellanio/solanomusic/actions/runs/52306294015/job/161765369234) | 1440 | Primeira | 725,1 | 48,4 | 14,6 |
| [60dc168d](https://github.com/dellanio/solanomusic/actions/runs/52306294015/job/161765369234) | 1440 | Recarga | 665,6 | 53,5 | 14,4 |
| [60dc168d](https://github.com/dellanio/solanomusic/actions/runs/52306294015/job/161765369235) | 360 | Primeira | 612,7 | 47,6 | 15,5 |
| [60dc168d](https://github.com/dellanio/solanomusic/actions/runs/52306294015/job/161765369235) | 360 | Recarga | 552,9 | 50,9 | 16,0 |
| [0f264a0e](https://github.com/dellanio/solanomusic/actions/runs/52308896977/job/161774186843) | 1440 | Primeira | 627,4 | 47,1 | 14,4 |
| [0f264a0e](https://github.com/dellanio/solanomusic/actions/runs/52308896977/job/161774186843) | 1440 | Recarga | 582,7 | 52,6 | 16,2 |
| [0f264a0e](https://github.com/dellanio/solanomusic/actions/runs/52308896977/job/161774186922) | 360 | Primeira | 874,5 | 59,4 | 25,1 |
| [0f264a0e](https://github.com/dellanio/solanomusic/actions/runs/52308896977/job/161774186922) | 360 | Recarga | 731,8 | 65,2 | 26,2 |

Na recarga local de 1440 px, três notas excederam 100 ms, com máximo de 311,8 ms. A série local em 360 px terminou com 24 pares por interrupção da máquina. Ela ficou de fora da decisão. As duas execuções completas de integração contínua ficaram dentro das metas de laboratório. As medidas variam com a carga e o equipamento. A redução reproduzida pelo controle do dueto diz respeito às alterações na outra pauta. Atribuir toda a diferença dos percentis a essa mudança exigiria executores equivalentes.

## Repetição

Com Node 24 e `CHROME_PATH` apontando para o navegador, execute `npm run build`, depois `npx vitest run tests/web/repintura.browser.test.ts`. Para a medição siga [o protocolo da obra média](../../tools/qa/performance.ts) em cada largura. Guarde o JSON de cada rodada antes de iniciar uma nova execução na mesma largura. Não misture séries interrompidas nem combine percentis de aparelhos distintos.

Ainda é preciso medir no notebook e no celular definidos na especificação e confirmar a primeira nota sem ajuda com participantes. Um navegador de computador em 360 px permite testar a largura, sem reproduzir as condições térmicas, a CPU e a memória do celular.

## SM-58 · Fechamento da prévia de altura em 29 de dezembro de 2026

A [integração do PR #41](https://github.com/dellanio/solanomusic/pull/41) passou na matriz de laboratório do GitHub. A repetição local encontrou uma cauda de atrasos na recarga da obra média. O teste de [entrada pelo teclado](../../tests/web/previa-teclado.browser.test.ts) reproduziu o fechamento do diálogo antes da remoção do nó, em 360 e 1440 px. Fechar a janela nesse momento pode levar o navegador a restaurar o foco no sistema que vai ser atualizado. A [correção](https://github.com/dellanio/solanomusic/commit/7c1d9c94658100d5752ea8053714eeeeccf5dde0) agenda a finalização após a remoção e respeita o foco já escolhido pelo editor. Demais diálogos mantêm a sequência anterior.

### Medições e diagnóstico

Chromium 158.0.8127.0 no executor local, sem rede, com a obra média de 10 mil eventos. Cada linha cobre 30 amostras e informa p50 e p95 em ms. Abertura termina com o glifo visível e as fontes prontas. A medição da nota exige que o mesmo identificador esteja visível em dois quadros. A confirmação local usa o retorno da escrita do projeto. O tempo de salvamento integra o tempo total, sem soma das colunas.

| Revisão e largura | Condição | Abertura p50 / p95 | Nota p50 / p95 | Salvar p50 / p95 |
| --- | --- | ---: | ---: | ---: |
| PR #41 em 1440 px | Inicial | 878,5 / 1169,0 | 59,6 / 71,9 | 13,6 / 21,6 |
| PR #41 em 1440 px | Recarga | 748,1 / 1226,1 | 70,0 / **159,0** | 15,4 / 26,5 |
| PR #41 em 360 px | Inicial | 557,8 / 768,0 | 46,7 / 57,2 | 13,3 / 18,9 |
| PR #41 em 360 px | Recarga | 534,1 / 730,6 | 52,4 / 82,5 | 13,8 / 20,3 |
| Correção em 1440 px | Inicial | 800,2 / 1215,0 | 59,4 / 76,7 | 13,4 / 19,6 |
| Correção em 1440 px | Recarga | 836,9 / 1166,7 | 69,2 / 83,0 | 14,8 / 30,0 |
| Correção em 360 px | Inicial | 573,6 / 793,9 | 48,3 / 94,1 | 13,8 / 20,2 |
| Correção em 360 px | Recarga | 550,8 / 792,4 | 54,3 / **255,9** | 14,4 / 25,6 |

Três das 30 recargas iniciais em 1440 px tiveram resposta acima de 100 ms. Em uma rodada adicional com observação de quadros longos, a inserção teve p50 de 71,2 e p95 de 147,0 ms na recarga. Nas duas amostras mais lentas a gravação ocorreu em 20,7 e 15,4 ms e o segundo quadro em 423,7 e 147,0 ms. Uma coleta de CPU apontou também atividade na coleta de memória, no armazenamento e no fechamento do diálogo. Os tempos instrumentados têm sobrecarga e permanecem separados.

Em uma cópia de laboratório, adiar a finalização deu p95 de 93,5 ms na recarga. Num segundo ensaio, o executor alternou qual das duas versões rodava primeiro, com 30 pares por versão. O p95 da inserção em 1440 px passou de 150,4 para 79,6 ms no primeiro acesso e de 142,5 para 81,6 ms na recarga. A variante experimental se aplicava a todos os diálogos. A versão integrada limita a mudança à prévia de altura. O volume de amostras e a variabilidade da máquina impedem garantir esse ganho em outro equipamento.

**Aceite em validação.** A compilação da correção ficou abaixo das metas de abertura e gravação nas quatro condições. Em 1440 px, o p95 após recarregar passou a 83 ms. A série de recarga em 360 px excedeu a meta de 150 ms. As tentativas 5 e 16 demoraram 285,7 e 255,9 ms. Seus salvamentos terminaram em 32,8 e 17,3 ms. A simples comparação de séries em momentos diferentes não permite atribuir a mudança ao código. Manter aberto o teste em equipamento de referência.

O teste de regressão verifica a ordem de fechamento sem limite arbitrário por interação. Também confere o foco, uma única revisão, cancelamento e os mesmos dados após desfazer e refazer. As capturas sintéticas em [360 px](telas/previa-confirmada-360.png) e [1440 px](telas/previa-confirmada-1440.png) também ficam no artefato `solanomusic-provas`. Repetir a medição pelo roteiro acima em notebook e telefone de referência, com pelo menos 30 tentativas em cada condição.
