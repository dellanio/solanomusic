# SolanoMusic · Grade, arquivos e ensaio integrado

**29 de dezembro de 2026 · 0.6.0-alpha.1 · Piloto fechado.**

A [execução integrada](https://github.com/dellanio/solanomusic/actions/runs/52550928058) corresponde à [revisão 6ad398ac](https://github.com/dellanio/solanomusic/commit/6ad398ac8929a03f05fcb8f515120f747bc3e065) do [PR #58](https://github.com/dellanio/solanomusic/pull/58). Os 14 trabalhos terminaram com sucesso. Os controles de procedência das bibliotecas são opcionais e ficaram fora dessa execução. A [auditoria separada do Fontkit](fontkit.md#resultado-da-nova-coleta) retornou código 2. A revisão seguinte do [PR #59](https://github.com/dellanio/solanomusic/pull/59) trata da leitura da grade, do agrupamento das medições do SVG e do leitor de referência dos testes. Esta página distingue os resultados de cada revisão.

## O que mudou na leitura

Na [grade legada](https://github.com/dellanio/solanomusic/commit/ad1218c5e53baf692368e1b486f7a1315616d810), a abreviação da tela usa o catálogo somente quando identificador, nome ou apelido correspondente e transposição coincidem. Fichas com versão, abreviações próprias e nomes personalizados mantêm seus dados. O nome acessível continua completo. A impressão conserva o nome do arquivo quando não há abreviação. A obra de controle mantém “Flauta de estudo” e “P. 2”. Confira as capturas em [360 px](telas/grade-legada-360.png) e [1440 px](telas/grade-legada-1440.png).

O [teste de desenho](../../tests/web/repintura.browser.test.ts) registrou a primeira medição de cada cabeça quando o SVG tinha uma, duas, três e quatro cabeças. Com a [leitura agrupada](https://github.com/dellanio/solanomusic/commit/5f718f255ada9288eacf12ac0cc417f333b95511), todas as medições aconteceram após o desenho dos quatro compassos. O caso de violão confere 12 cabeças, os IDs dos quatro acordes e a posição horizontal das casas na TAB. As capturas de primeiro acesso e recarga em duas larguras foram idênticas byte a byte antes e depois da mudança de medição, ainda sem o ajuste de rótulos.

A [referência OSMD](fase-1.md) falhou na coleta local com HTTP 503 e tempo esgotado. A [correção](https://github.com/dellanio/solanomusic/commit/51d009496877eb119e35b5ff7026b8f77d996b74) limita tentativas de rede e valida o SHA-256 em toda leitura. O primeiro acesso com transferência e a segunda execução com cópia local passaram. O pacote de teste fica fora do Git e do aplicativo.

## SM-58 · Obra de 10 mil eventos

Cada célula da tabela mostra o p95 em milissegundos em 30 tentativas. O primeiro número corresponde à primeira abertura e o segundo à recarga no mesmo contexto. O observador confere a nota salva e o glifo visível em dois quadros. A compilação medida está identificada pelo SHA-256 em cada arquivo local.

| Ambiente e versão | Largura | Abertura | Nota visível | Persistência local |
| --- | ---: | ---: | ---: | ---: |
| [Actions do PR #58](https://github.com/dellanio/solanomusic/actions/runs/52550928058/job/162592763670) | 360 | 806,9 / 725,9 | 52,7 / 58,6 | 20,0 / 19,7 |
| [Actions do PR #58](https://github.com/dellanio/solanomusic/actions/runs/52550928058/job/162592763393) | 1440 | 1043,4 / 963,2 | 69,7 / 76,3 | 24,3 / 23,7 |
| [Local antes](medicoes/grade-52550928058/antes-360.json) | 360 | 962,4 / 765,4 | 79,4 / 72,8 | 20,8 / 24,2 |
| [Local antes](medicoes/grade-52550928058/antes-1440.json) | 1440 | 1095,5 / 1000,3 | 80,2 / **107,8** | 20,2 / 26,3 |
| [Local com leitura agrupada](medicoes/grade-52550928058/medicao-360.json) | 360 | 685,7 / 626,0 | 56,9 / 69,8 | 17,5 / 18,9 |
| [Local com leitura agrupada](medicoes/grade-52550928058/medicao-1440.json) | 1440 | 1094,3 / 887,1 | **100,2** / 96,9 | 21,3 / 25,9 |

A meta de inserção em 1440 px é de 100 ms. A recarga local ficou abaixo do limite na segunda rodada e a primeira abertura ficou 0,2 ms acima. A carga do executor variou entre ensaios e os testes do leitor externo coincidiram com parte da série de 360 px. A prova comprova a ordem das leituras. As medições ainda não demonstram ganho consistente de velocidade. Falta testar nos aparelhos de referência.

A [gravação em conta](https://github.com/dellanio/solanomusic/actions/runs/52550928058/job/162592763298) usou os emuladores Auth e Firestore, API do projeto, rede de 10 Mbit/s e latência de 80 ms. Entre quatro condições de 30 tentativas, o maior p95 de [rascunho e confirmação](medicoes/grade-52550928058/conta.json) foi 153,1 ms para o rascunho e 1.511,7 ms para a conta. Esta prova não utiliza uma conta Google real.

## Perfis, intercâmbio e áudio do PR #58

- **SM-36** — A [prova de perfis](https://github.com/dellanio/solanomusic/actions/runs/52550928058/job/162592763773) gerou uma tabela idêntica byte a byte à [matriz com os 66 instrumentos](medicoes/perfis-52245769684/perfis-p0.tsv). Todos passaram em edição e reabertura, tela, PDF escrito, PDF real e MIDI. Todos seguem sem parecer de instrumentista.
- **SM-49** — A [prova de MusicXML e MXL](https://github.com/dellanio/solanomusic/actions/runs/52550928058/job/162592763705) analisou [12 controles e dois controles negativos](medicoes/grade-52550928058/intercambio.json). As diferenças de reprodução da TAB com capotraste ou transposição permanecem documentadas para o Verovio 6.5.0. Não extrapolar os resultados para .enc ou .musx.
- **SM-53** — O [MIDI de 960 pulsos por semínima](https://github.com/dellanio/solanomusic/actions/runs/52550928058/job/162592763243) manteve ataques, términos, fórmulas de compasso e andamentos no [LMMS e no Rosegarden](medicoes/grade-52550928058/estacoes.json). Os dois acrescentaram uma pista Piano e mudaram a ordem. O canal de origem segue inconclusivo no LMMS. A prova não atesta timbre.
- **SM-55** — Na [codificação isolada](https://github.com/dellanio/solanomusic/actions/runs/52550928058/job/162592763329), as [30 execuções](medicoes/grade-52550928058/audio.json) da obra de três minutos tiveram p95 de 11,678 s. A leitura independente confirmou MP3 estéreo, 44,1 kHz, 192 kbit/s e duração de 180,297 s com a cauda.
- **SM-59** — No [serviço sem rede](https://github.com/dellanio/solanomusic/actions/runs/52550928058/job/162592763526), com uma CPU e 2 GiB, as [30 execuções](medicoes/grade-52550928058/servico.json) tiveram p95 de 12,165 s na renderização e 12,183 s no serviço. O consumo por minuto musical foi de 3,897 segundos de CPU do processo. O campo de custo ficou nulo. Faltam tarifas do ambiente contratado e escuta por músicos.

## Decisão

Permanecem os [44 aceites técnicos, 15 tarefas em validação e quatro bloqueios](progresso.md). A [decisão de não liberar](decisao.md) inclui as condições para nova análise. Os controles são sintéticos. Não houve publicação de serviço, recrutamento ou uso de partituras privadas.
