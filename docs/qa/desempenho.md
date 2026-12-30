# SM-58 · Tempo de resposta

## Repetição após corrigir o foco

Em 29 de dezembro de 2026, o [editor revisado](https://github.com/dellanio/solanomusic/commit/f8a6756a6072e5516f1a765fb9e1b7798ab4d8b5) completou 60 pares offline no Chromium 158.0.8127.0 em Linux. As duas larguras usaram o mesmo HTML. Cada linha reúne 30 observações válidas da obra média. Os tempos são p95 em ms.

| Largura | Acesso | Abertura | Inserção | Salvamento | Inserções acima do limite |
| --- | --- | ---: | ---: | ---: | ---: |
| [1440 px](medicoes/foco-f8a6756a/performance-1440.json) | Inicial | 1036,4 | 73,4 | 19,6 | 1/30 |
| [1440 px](medicoes/foco-f8a6756a/performance-1440.json) | Recarga | 923,7 | 78,6 | 25,0 | 1/30 |
| [360 px](medicoes/foco-f8a6756a/performance-360.json) | Inicial | 869,3 | 51,1 | 18,7 | 0/30 |
| [360 px](medicoes/foco-f8a6756a/performance-360.json) | Recarga | 804,1 | 68,5 | 22,1 | 0/30 |

Os quatro grupos cumpriram as metas de p95. Em 1440 px houve duas inserções acima de 100 ms, com máximos de 138,9 ms na abertura inicial e 221,8 ms na recarga. A janela de 360 px usa emulação de toque. Continuam pendentes os aparelhos de referência e a rede de homologação.

## Recarga em origem estável

[PR #72](https://github.com/dellanio/solanomusic/pull/72) · [Revisão da medição](https://github.com/dellanio/solanomusic/commit/123effbab61de16e1bfe379521d67b2ec600dc08) · [Regressões de recarga](../../tests/web/performance-open.browser.test.ts)

Uma [execução da revisão a6a6605](https://github.com/dellanio/solanomusic/actions/runs/52593819352/attempts/1) não encontrou a obra ao consultar o armazenamento após recarregar um documento `file:`. Não foi possível reproduzir a perda de forma consistente. A falha ocorreu no ensaio e permanece registrada independentemente de novas tentativas.

O [preparador](../../tools/qa/performance-open.ts) atende as duas navegações na mesma origem HTTPS reservada ao teste, com o navegador offline. O Playwright fornece os bytes do HTML compilado e bloqueia as demais requisições. O código que cria a obra é removido após a primeira navegação. O observador continua ativo. Os testes comparam a obra salva byte a byte, conferem a seleção, limpam o marcador de sessão e verificam, em outro cenário, que a remoção deliberada da obra não é revertida pelo preparador.

A abertura inclui a entrega do HTML pelo Playwright e desconta a preparação medida. A interceptação desativa o cache HTTP. A segunda leitura mede uma recarga no mesmo contexto. A série tem método diferente das anteriores em `file:` e não serve para calcular ganho percentual sobre elas.

### 29 de dezembro de 2026 · Chromium 158.0.8127.0 no executor Linux

Cada linha resume 30 tentativas com a obra de 12 pautas, 120 compassos e 10.000 eventos. O p95 é o 29º valor em ordem crescente. A coluna de excessos conta inserções acima de 150 ms em 360 px ou 100 ms em 1440 px.

| Janela e dados brutos | Etapa | Abrir p95 (ms) | Nota p95 (ms) | Gravar p95 (ms) | Excessos de nota | Meta local |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| [360 px](medicoes/recarga-123effba/performance-360.json) | Primeira abertura | 877,3 | 57,4 | 21,5 | 0/30 | atingiu |
| [360 px](medicoes/recarga-123effba/performance-360.json) | Recarga | 891,5 | 68,6 | 23,8 | 0/30 | atingiu |
| [1440 px](medicoes/recarga-123effba/performance-1440.json) | Primeira abertura | 965,4 | 66,5 | 19,3 | 0/30 | atingiu |
| [1440 px](medicoes/recarga-123effba/performance-1440.json) | Recarga | 1002,4 | 70,9 | 22,1 | 1/30 | atingiu |

As 120 inserções ficaram visíveis e persistidas. O maior tempo de inserção em 1440 px foi 135,5 ms na recarga. Os arquivos preservam todas as tentativas, a versão do navegador, o SHA-256 do HTML e as leituras de memória. Para repetir após compilar, execute `node --import tsx tools/qa/performance.ts` com Chrome disponível ou `CHROME_PATH` configurado. A homologação continua pendente no notebook e no telefone de referência.

## Obra média no Chrome do GitHub Actions

Contagens fixas de 12 pautas, 120 compassos e 10.000 eventos. Em cada largura há 30 contextos independentes com duas aberturas por par. A primeira recebe a obra antes do editor, a segunda reabre a edição que chegou ao armazenamento. Cada linha válida exige confirmação do glifo e da revisão no armazenamento. O p50 usa a posição 15 e o p95 a 29, em ordem crescente. Unidades em milissegundos, sem arredondamento para decidir o aceite.

A medição usa o HTML portátil offline e Chromium sem janela no Linux do servidor, sem imitar a CPU ou RAM de aparelhos físicos. O tempo de abertura desconta somente a injeção cronometrada do controle. Termina após dois quadros com fontes carregadas e o mesmo glifo visível. A confirmação da nota vai do Enter real até o segundo quadro estável. O salvamento vai desse Enter ao retorno da escrita local. A prova volta a ler a revisão antes da próxima rodada. A preparação do banco sonoro não precede a escrita.

| Alteração e largura | Cache | n | Abrir p50 / p95 | Nota p50 / p95 | Gravar p50 / p95 | Limite excedido |
|---|---|---:|---:|---:|---:|---|
| [Inicial · 360 px](medicoes/antes-52233250934/performance-360.json) | Frio | 30 | 13812,8 / 14673,3 | 447,3 / 468,9 | 65,4 / 73,8 | abertura, nota |
| [Inicial · 360 px](medicoes/antes-52233250934/performance-360.json) | Quente | 30 | 14764,9 / 15338,1 | 426,5 / 527,5 | 72,9 / 132,7 | abertura, nota |
| [Inicial · 1440 px](medicoes/antes-52233250934/performance-1440.json) | Frio | 5 | — | — | — | Ensaio incompleto |
| [Inicial · 1440 px](medicoes/antes-52233250934/performance-1440.json) | Quente | 5 | — | — | — | Ensaio incompleto |
| [Folhas visíveis · 360 px](medicoes/folhas-52235910549/performance-360.json) | Frio | 30 | 695,1 / 816,3 | 98,5 / 121,6 | 72,1 / 86,1 | Nenhum |
| [Folhas visíveis · 360 px](medicoes/folhas-52235910549/performance-360.json) | Quente | 30 | 627,9 / 676,7 | 95,8 / 114,2 | 65,4 / 77,2 | Nenhum |
| [Folhas visíveis · 1440 px](medicoes/folhas-52235910549/performance-1440.json) | Frio | 30 | 923,4 / 964,9 | 102,4 / 112,7 | 61,3 / 70,6 | nota |
| [Folhas visíveis · 1440 px](medicoes/folhas-52235910549/performance-1440.json) | Quente | 30 | 840,5 / 860,3 | 110,0 / 120,9 | 62,8 / 72,4 | nota |
| [Edição de voz · 360 px](medicoes/voz-52236690881/performance-360.json) | Frio | 30 | 738,7 / 771,7 | 51,4 / 63,2 | 22,8 / 27,9 | Nenhum |
| [Edição de voz · 360 px](medicoes/voz-52236690881/performance-360.json) | Quente | 30 | 658,7 / 690,2 | 54,9 / 59,6 | 20,4 / 24,5 | Nenhum |
| [Edição de voz · 1440 px](medicoes/voz-52236690881/performance-1440.json) | Frio | 30 | 763,8 / 803,0 | 50,8 / 55,0 | 16,1 / 17,2 | Nenhum |
| [Edição de voz · 1440 px](medicoes/voz-52236690881/performance-1440.json) | Quente | 30 | 705,7 / 726,9 | 55,4 / 61,5 | 16,4 / 19,9 | Nenhum |

A série inicial de 1440 px excedeu o prazo na sexta rodada. Os cinco pares preservados servem para diagnóstico e ficam fora do aceite. A série de 360 px comprovou o custo de desenhar a grade inteira. A montagem por visibilidade preserva os espaços das outras páginas, mantém a posição de teclado e desenha todas as folhas na prova de impressão. A revisão seguinte reduz a cópia do histórico à voz alterada e verifica a integridade das ligações entre compassos.

Cada arquivo JSON contém versão do navegador, identificação do HTML, amostras, nós DOM, memória JavaScript e erros. Há uma cópia CSV na mesma pasta. Para reproduzir, executar `npm run build` e `npx tsx tools/qa/performance.ts 1440`, repetir com 360. A versão do navegador e a carga do servidor podem variar entre execuções.

## Capacidade e recuperação de projetos

[Quatro séries de 30 leituras e gravações](medicoes/escala-52235261790/scale.json). O ensaio isolou a serialização e a persistência do desenho. A leitura em Chrome ocorreu em página diferente e contexto individual por revisão, sem rede. A verificação de integridade compara o projeto normalizado, vínculos, revisão e contagem após o cronômetro.

| Obra e caminho | n | Gravar p50 / p95 | Reabrir p50 / p95 |
|---|---:|---:|---:|
| Pequena · 2 pautas e 32 compassos · .solano no Node | 30 | 3,7 / 15,2 | 3,9 / 12,5 |
| Pequena · 2 pautas e 32 compassos · Chrome local | 30 | 2,0 / 2,8 | 17,2 / 24,2 |
| Grande · 32 pautas e 300 compassos · .solano no Node | 30 | 866,4 / 883,8 | 1831,1 / 1905,1 |
| Grande · 32 pautas e 300 compassos · Chrome local | 30 | 457,9 / 470,9 | 1403,5 / 1454,8 |

A obra de 60 mil eventos excedia a cota padrão. A edição agora conserva o formato 1 quando a obra cabe em 8 MiB, e usa o formato 2 com compressão limitada para a maior. O arquivo armazenado tem teto de 8 MiB e a expansão de 16 MiB. O cliente da conta compacta revisões grandes e o servidor só aceita gzip nessa rota. Registros locais menores continuam em JSON. Se não houver espaço, a revisão anterior permanece disponível.

Na linha de base, a gravação da obra grande ultrapassou 250 ms. Houve mais dois ensaios com a mesma obra sintética. O armazenamento do navegador agora separa os identificadores do conteúdo repetido e admite os registros anteriores. O arquivo de intercâmbio .solano mantém sua codificação própria.

| Registro da obra grande no navegador | Unidades UTF-16 | Gravar p95 (ms) | Reabrir p95 (ms) |
|---|---:|---:|---:|
| [Linha de base](medicoes/escala-52235261790/scale.json) | 4.064.125 | 470,9 | 1.454,8 |
| [Separação de identificadores](medicoes/escala-52240754863/scale.json) | 2.420.659 | 284,9 | 718,3 |
| [Gravação revisada](medicoes/escala-52241921836/scale.json) | 2.420.659 | 169,7 | 532,9 |

A [terceira execução](https://github.com/dellanio/solanomusic/actions/runs/52241921836/job/161553138831) conservou a revisão e a impressão digital de cada obra em 120 leituras. Das 30 gravações grandes em Chrome, a mais lenta levou 181 ms. As outras séries de 30 tiveram p95 de gravação e leitura, em ms, de 3,1 e 17,7 na pequena local, 9,7 e 9,8 na pequena em .solano e 770,3 e 1.382,3 na grande em .solano. A meta de 250 ms se aplica ao salvamento local. O ensaio de abertura mede a leitura, sem desenhar a página.

A prova de 60 mil eventos na API verificou identidade após reabertura e repetição idempotente. O tempo do teste inteiro inclui preparação, verificações e leitura e não mede o prazo de confirmação em rede.

## Conta autenticada com rede controlada

O [ensaio de confirmação](https://github.com/dellanio/solanomusic/actions/runs/52237502822/job/161539111804) executou Chrome 158.0.8127.88, Node 24.24.0 e emuladores de Auth e Firestore. A aplicação usou o armazenamento em IndexedDB, a fila de sincronização e a API do projeto. A regra de 10 Mbit/s nos dois sentidos e latência de 80 ms foi conferida em cada envio. Para cada modo foram feitas 30 edições na obra de 12 pautas, 120 compassos e 10.000 eventos, com 847.270 bytes antes de editar.

| Confirmação | n | Local p50 / p95 em ms | Conta p50 / p95 em ms |
| --- | ---: | ---: | ---: |
| Automática · primeiro envio | 30 | 208,7 / 231,1 | 1.639,5 / 1.742,1 |
| Automática · conexão aquecida | 30 | 172,3 / 180,5 | 1.577,5 / 1.685,9 |
| Manual · primeiro envio | 30 | 207,2 / 225,2 | 795,9 / 849,5 |
| Manual · conexão aquecida | 30 | 172,1 / 178,1 | 726,0 / 757,9 |

Os 120 casos confirmaram a revisão 2 com um único envio e leitura íntegra. A confirmação inclui a espera do salvamento automático, quando habilitado. Os quatro p95 ficaram abaixo de 250 ms para rascunho e 5 s para confirmação. Uma gravação local manual a frio levou 316,4 ms. O [registro bruto](medicoes/remoto-52237502822/remote.json) contém as definições de cada tempo. A medição é própria do executor e exclui a infraestrutura real do provedor.

## Pendências

Conferir notebook de 8 GB, telefone de 4 GB e versões estável e anterior dos navegadores previstos. Repetir a confirmação em rede estável no ambiente autorizado. A meta de 90 segundos até a primeira nota pertence ao piloto de uso. Nenhuma medição automatizada substitui a observação das pessoas.
