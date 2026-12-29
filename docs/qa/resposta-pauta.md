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
