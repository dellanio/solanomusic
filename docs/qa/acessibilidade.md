# SM-57 · Acessibilidade, toque e teclado

**Decisão parcial em 29 de dezembro de 2026.** Os cinco caminhos da página 22 da [especificação](../solanomusic-especificacao.pdf#page=22) têm controles automatizados em Chromium, Firefox e WebKit. Repetir em homologação com músicos que usem leitores de tela. A equipe de qualidade e acessibilidade responde pela repetição e pelo registro de cada exceção. A conformidade WCAG 2.2 AA e a abertura do piloto continuam pendentes.

## Busca e organização da biblioteca

Em 29 de dezembro de 2026, a orientação no campo “Buscar partituras” ocupava 298 px na fonte Inter de 17 px no Chromium local. A largura interna, já descontado o preenchimento, era de 224 px em uma janela de 320 px e de 262 px em 360 px. A orientação agora fica abaixo do campo, aceita quebra de linha e continua associada à busca por `aria-describedby` durante a digitação.

| Contraste com o fundo do campo | Antes | Depois | Mínimo do teste |
| --- | ---: | ---: | ---: |
| Texto de exemplo | 4,43:1 | 6,51:1 | 4,5:1 |
| Borda | 1,97:1 | 4,07:1 | 3:1 |

Os valores usam luminância relativa das cores RGB computadas no Chromium, com fundo `#f8fbfa`. A prova verifica também o contorno do foco e o ajuste do texto em 320, 360, 768, 1024 e 1440 px. As capturas mostram uma obra de demonstração no Chromium, com densidade 2 e larguras expressas em pixels CSS.

| Situação | Celular | Computador |
| --- | --- | --- |
| Filtrar por instrumento | [360 px](telas/biblioteca-busca-360.png) | [1440 px](telas/biblioteca-busca-1440.png) |
| Corrigir a pasta sem apagar as etiquetas | [360 px](telas/biblioteca-pasta-360.png) | [1440 px](telas/biblioteca-pasta-1440.png) |

### Retorno do foco

- Limpar os filtros permite escrever imediatamente outra consulta. No [ensaio inicial em WebKit](https://github.com/dellanio/solanomusic/actions/runs/52611354221/job/162802124400), o campo já tinha foco, mas o centro continuava encoberto em 320 × 480 px. A rolagem agora ocorre após a atualização da lista.
- Renomear e organizar começam no primeiro campo. Cancelar ou guardar devolve o foco à ficha da obra, inclusive quando o título de outra partitura muda de revisão. Se a ficha sair da pasta filtrada, o foco volta à busca. Ao retirar a última obra dos favoritos com o filtro ativo, o foco volta ao botão Favoritos.
- Uma pasta inválida ou uma etiqueta repetida recebe o foco e a descrição do erro. O teste de armazenamento interrompe uma gravação da ficha com `QuotaExceededError` num contexto descartável. O alerta recebe o foco e uma nova tentativa preserva o texto. Essa injeção de falha não mede a capacidade física do aparelho.

A [repetição em Firefox e WebKit](https://github.com/dellanio/solanomusic/actions/runs/52611993915/job/162804327584) passou nos cinco percursos e nos doze controles da biblioteca em cada motor. Os [testes da biblioteca](../../tests/web/library-focus.browser.test.ts) exercitam a edição de visitante. A comprovação do uso com serviços remotos, leitores de tela e pessoas do piloto continua pendente.

## Foco inicial da biblioteca

Em 29 de dezembro de 2026, o [ensaio anterior](https://github.com/dellanio/solanomusic/actions/runs/52606435669/job/162785242360) mostrou que o foco inicial em “Buscar partituras” deixava a importação para trás. No Firefox, depois do último botão, Tab voltava ao campo de busca. A abertura de “Minhas partituras” agora deixa o foco em “Biblioteca”. A sequência passa por Importar antes da busca. Escape devolve o foco ao controle de origem.

[Captura em 360 px](telas/biblioteca-foco-360.png) · [Captura em 1440 px](telas/biblioteca-foco-1440.png) · [Teste de entrada e retorno](../../tests/web/library-focus.browser.test.ts)

### Cinco percursos por motor

A [execução após a correção](https://github.com/dellanio/solanomusic/actions/runs/52607236879/job/162788034817) usou Playwright no Linux e o [editor da branch](https://github.com/dellanio/solanomusic/commit/be7d5df4e4624ff1ce4433abb08aeb8933cd3d08). Tanto o Firefox 162.0.1 quanto o WebKit 27.2 completaram os cinco percursos. Os números abaixo contam regras aprovadas pelo axe em cada estado. Nenhum dos dez estados teve violação automática. O contraste ainda precisa de revisão manual em oito.

| Percurso | Firefox | WebKit | Revisão de contraste nos dois motores |
| --- | ---: | ---: | --- |
| Criar dueto e inserir Ré4 escrito no clarinete | 25 | 25 | Sim |
| Aplicar e desfazer acento por toque | 23 | 23 | Sim |
| Isolar o clarinete e retornar da mixagem | 18 | 18 | Sim |
| Importar MIDI pelo teclado e alterar a quantização | 25 | 25 | Não indicada pelo axe |
| Baixar MIDI pelo teclado | 21 | 21 | Sim |

Os testes usam janela de 720 × 540 px com densidade 2 para teclado e 360 × 800 px com toque e zoom da partitura em 200%. A medida de alvo usa as dimensões do DOM sem arredondamento, com mínimo de 44 px nos dois eixos. A medição anterior pelo protocolo do Firefox retornou 43,999996 px para Desfazer. O HTML é servido por interceptação local no Firefox e no WebKit. O teste bloqueia requisições HTTP externas e permite arquivos locais em `blob:`. O Chromium conserva a abertura por arquivo com o contexto desconectado.

Para repetir, inserir `[navegadores]` no assunto do commit. O trabalho “Outros navegadores” mantém os relatórios separados por motor em `build/qa/`. Na primeira coleta, o campo de revisão indicou o merge de teste do GitHub, embora o checkout usasse a ponta da branch. A identificação passou a usar `git rev-parse HEAD` no trabalho de navegadores. A nova rodada inclui também o foco e o retorno em 360 e 1440 px nos dois motores. WebKit no Linux não certifica Safari no iOS. Permanecem pendentes as verificações em aparelhos físicos e com leitores de tela.

## Busca e favoritos

A [verificação da busca](busca-legivel.md) repete o percurso com uma nota selecionada, avalia a leitura dos 171 resultados e confere o foco na bandeja curta. Os avisos de contraste que exigem análise manual permanecem no relatório do axe.

### Favoritos e posição das paletas

Os [seis testes de teclado](../../tests/web/paleta-teclado.browser.test.ts) abrem uma obra sintética com um Fá selecionado no primeiro compasso. Em 360 e 1440 px, antes da correção, ↓ no primeiro favorito mudou a altura MIDI de 65 para 64 e a revisão de 0 para 1. Ao estreitar a janela com uma opção de posição em foco, Delete substituiu a nota por pausa. As provas comparam o projeto salvo por inteiro e conferem se o elemento focado tem contorno visível e centro desobstruído.

| Percurso | Resultado verificado em Chromium local |
| --- | --- |
| Favoritos em [360 px](telas/favoritos-teclado-360.png) e [1440 px](telas/favoritos-teclado-1440.png) | Setas percorrem itens e estrelas. Espaço e Alt + Enter removem itens mantendo a coluna. Enter no comando aplica o acento. Ctrl + Z restaura a obra. Backspace ainda edita a busca e Delete volta a funcionar após sair dela. |
| Duas paletas em 1024 px | A remoção aparece nas duas listas. O foco permanece na segunda paleta até a lista esvaziar e volta à aba dela. |
| Posição em 1440 px | Tab alcança a primeira posição, ↓ passa à seguinte e Esc retorna ao alfinete. Shift + A e Delete no menu preservam a obra. Tab cancela o movimento sem confirmação. |
| 1440 → 360 → 1440 px e segunda paleta em 1440 → 768 → 1440 px | Ao trocar o conjunto de opções, o menu fecha e o alfinete visível recebe o foco. A seleção sobrevive a Delete. Ao ocultar o pegador da primeira paleta, Backspace também preserva a nota. |

As capturas usam janelas do Chromium com densidade 2 e escala CSS. O recorte no alto da folha em 360 px decorre da rolagem até a seleção. A validação com leitores de tela e dispositivos físicos continua pendente.

## Foco da figura selecionada com mouse e teclado

**29 de dezembro de 2026 · [PR #67](https://github.com/dellanio/solanomusic/pull/67)** · [Reprodução](https://github.com/dellanio/solanomusic/commit/da4425d75e23f1418f46035db985c7f57cd1c34e) · [Correção](https://github.com/dellanio/solanomusic/commit/8ddc488088ea80ff85bb36228b704bf3cd0bf201)

Na paleta **Notas**, vá com Tab até a semínima ativa. Deixe o ponteiro sobre a figura, avance com Tab e volte com Shift+Tab. O contorno branco de 2 px ficava sobre o fundo claro de passagem do mouse. A regra de seleção agora mantém o verde da figura ativa mesmo com o ponteiro parado. O símbolo continua branco.

| Estado com foco de teclado | Fundo | Contraste do contorno branco |
| --- | --- | ---: |
| Sem o ponteiro | `#00695E` | 6,60 para 1 |
| Com o ponteiro antes da correção | `#EEF7F4` | 1,09 para 1 |
| Com o ponteiro após a correção | `#00695E` | 6,60 para 1 |

O [teste de rotação e acesso](../../tests/web/acesso-rotacao.browser.test.ts) reproduziu a falha nas cinco larguras de 360, 720, 768, 1024 e 1440 px. Os cinco casos passaram após a correção. O cálculo usa as cores computadas no Chromium. O teste também verifica foco visível, centro descoberto, ponteiro sobre o botão, espessura do foco e contraste do símbolo.

[Captura em 360 px](telas/foco-ponteiro-360.png) · [Captura em 1440 px](telas/foco-ponteiro-1440.png) · [Foco após a correção do título](foco-impressao.md)

As capturas mostram uma obra de demonstração. As áreas de navegador estreitas usam ponteiro e teclado para este ensaio. A conferência com tecnologia assistiva e aparelhos físicos permanece pendente.

## Rodada local de teclado e toque

Base `9271e67`, revisão testada `707990d`. A rodada usou Chromium 158.0.8127.0 com interface em português do Brasil e axe-core 4.10.3. As obras de teste foram criadas para essa conferência. A importação usa um único ataque MIDI sintético. O navegador trabalhou sem acesso à rede após abrir o editor local, sem credenciais ou arquivos de contas.

A compilação e a conferência de tipos passaram. Foram aprovados 665 testes sem navegador, 104 de interface e os dois de comparação de layout. Três testes dependentes de emuladores ficaram fora dessa rodada. Das 104 provas de interface, 19 pertencem aos três arquivos de acessibilidade indicados abaixo.

O teste usa uma janela de **512 × 384 ou 384 × 512 pixels CSS** e razão de pixels 2 para representar o espaço de um tablet de 1024 × 768 a 200% nas duas orientações. Em computador, 720 × 540 representa o espaço de 1440 × 1080 a 200%. A ampliação nativa do navegador exige teste à parte. O zoom de 200% da própria partitura tem um controle separado em 360 × 800.

| Caminho | Etapas conferidas | O que falta confirmar |
|---|---|---|
| A · Preparar aula | Teclado até Nova partitura, escolher dueto, marcar Folha de exercícios, conferir os números 1 a 4 na prova e baixar um PDF A4 com uma página e o título escolhido. | Exercícios longos, aviso da segunda página e leitura em voz alta da prova. |
| B · Recuperar acervo | Abrir o seletor, importar MIDI, mudar a quantização para 12, ler a prévia e verificar a duração de 1/12 na cópia. | Seletor do sistema, diagnóstico de formatos antigos e comparação com o documento de origem. |
| C · Escrever | Em 512 × 384 escolher Colcheia, inserir altura com D, aplicar Acento pelas abas, reproduzir, pausar, parar e desfazer até o estado anterior ao acento. | Inteligibilidade da fala durante o som e seleção de várias notas com uma só mão. |
| D · Adaptar | Isolar clarinete, alternar altura escrita e som real sem alteração da obra, buscar Transpor com Ctrl+K, conferir a cifra de C/G para D/A e transpor somente a parte. Conferir uma nova revisão, abrir a prova e cancelar. | Julgamento da grafia e leitura musical por quem usa tecnologia assistiva. |
| E · Entregar | Chegar a Exportar com Tab, escolher o escopo, usar Enter para baixar PDF ou MIDI no aparelho. Validar dimensões do PDF e assinatura do MIDI. Esc ou o fim do download devolve o foco ao botão. | Retentativas da conta e do Drive em dispositivo autorizado. |

Os caminhos A, B, D e E usaram teclado nas duas orientações do tablet ampliado. Em C, o teste também aplicou e desfez o acento na vertical. O anúncio do dueto inclui instrumento, Ré4 escrita, Dó4 real, compasso e voz. Na mixagem, a barra de espaço muda Solo 2 e o foco volta ao botão ao confirmar. Em 800 × 360, Esc fechou a mixagem e a exportação. Nesta última, o foco estava em Baixar MIDI.

Para os alvos de teclado indicados, o teste usa Tab, setas, Enter, Espaço e Escape. Ele verifica o elemento ativo, o estado de foco visível, o contorno ou a sombra e se o centro está descoberto. O texto de uma região de estado na árvore acessível permite detectar anúncios ausentes. A pronúncia, a ordem da fala e as interrupções precisam de avaliação com leitor de tela.

Para toque emulado em 360 × 800, 800 × 360, 768 × 1024 e 1024 × 768, o roteiro passa por acento e desfazer, dueto, seleção do clarinete, solo, importação e download MIDI. Em 1024 px, Nova partitura fica em Minhas partituras. Cada alvo acionado por toque mede pelo menos 44 × 44 px, incluindo o rótulo de Solo 2. A ferramenta de automação pode rolar o painel antes do toque. Ela preenche o título, escolhe opções e fornece o arquivo ao seletor. O teste não simula o teclado virtual do sistema nem mede esforço manual.

## Falhas reproduzidas e correções

- A primeira abertura ou rotação podia deixar o cursor atrás da bandeja. O editor aguarda as fontes, observa a área disponível e reposiciona a seleção sem tirar o foco de um controle da página. Em 360 px também se verifica a área clicável de Altura escrita.
- Em paisagem, o transporte e a posição podiam desaparecer. A barra mantém os comandos e reserva espaço para compasso, tempo e voz. O ajuste para telas baixas devolveu à pauta 105 px em 512 × 384 e 66 px em 480 × 320. Antes desse ajuste sobravam 1 px e 0 px. Com a reprodução pausada, a conta ainda ultrapassava a borda em 16 px na largura de 480 px. A redução de espaços entre botões corrigiu o corte.
- Em 1024 px, botões de duração tinham 43,2 px de largura. Em 1440 px, o comando de posição tinha 42 px de altura. O espaçamento da grade e a altura mínima foram corrigidos. O nome da parte também recebeu largura mínima de 44 px.
- Na Semínima ativa, o foco azul sobre o verde tinha contraste calculado de 1,10 para 1. O contorno interno branco de 2 px e o texto branco sobre o verde têm contraste de 6,60 para 1. A verificação usa as cores calculadas pelo navegador e exige pelo menos 3 para 1 no contorno e 4,5 para 1 no texto. Ela cobre apenas esse par de cores.

[Medidas de rotação](medicoes/acesso-rotacao/geometria.tsv) registram os 11 tamanhos. O cursor ficou dentro da área vertical da pauta, com centro descoberto, sem excesso horizontal na raiz. A coluna de menor lado cobre Desfazer, Voltar ao início, Ir para compasso e tempo, Semínima, Colcheia e Semifusa. Painéis e partitura podem exigir rolagem interna. Em 480 × 320, 66 px livres permitem ver o cursor e uma faixa da pauta. A legibilidade da frase musical inteira merece avaliação em aparelho.

[Resultados por estado](medicoes/acesso-rotacao/regras.tsv) registram 25 análises com idioma `pt-BR`, sem violações automáticas. Em 15, o axe deixou a regra de contraste para revisão manual. A quantidade de regras inconclusivas pode variar com o conteúdo visível durante a coleta. A prova impressa é uma representação visual com conteúdo interno marcado como `inert`. O teste confere acesso à região, números e saída PDF, sem demonstrar leitura dos pentagramas pelo leitor de tela.

## Reprodução

Executar `npm run build`, `npm run check` e `npm run test:web`. Quando o Chrome local estiver em outro caminho, definir `CHROME_PATH` para o executável. Para repetir só a rodada de acessibilidade após compilar, usar

```sh
npx --no-install vitest run --maxWorkers=2 --hookTimeout=35000 \
  tests/web/accessibility.browser.test.ts \
  tests/web/acesso-rotacao.browser.test.ts \
  tests/web/acesso-aula.browser.test.ts
```

Os arquivos `build/qa/acesso-*.json` guardam a lista de regras por estado. As capturas `build/qa/acesso-rotacao-*.png` mostram a seleção e o foco em Baixar MIDI. Para conferir os TSV, comparar cada cena com o JSON do mesmo nome depois do prefixo `acesso-` e as medidas com `acesso-rotacao-geometria.json`.

## Rodada anterior de referência

**Resultado parcial.** [Execução em Chrome](https://github.com/dellanio/solanomusic/actions/runs/52236446823) com os cinco fluxos de [accessibility.browser.test.ts](../../tests/web/accessibility.browser.test.ts) aprovados. O job principal ainda continha testes de outras frentes em desenvolvimento. A meta WCAG 2.2 AA e a operação com leitor de tela continuam em avaliação.

| Cenário | Controle verificado | Regras aprovadas pelo axe | Verificação em aberto |
|---|---|---:|---|
| Criar dueto | Teclado até o clarinete, nota, altura escrita e som real | 25 | Contraste e leitura humana |
| Paleta | Um toque, sem arraste, aplicar e desfazer acento com a partitura em 200% | 23 | Contraste e leitura humana |
| Mixagem | Solo do clarinete, aceitar, cancelar e devolver foco | 18 | Leitura humana |
| Importar | Teclado, arquivo MIDI, grade de quantização e foco na revisão | 23 | Contraste e leitura humana |
| Exportar | Teclado até o download de MIDI | 21 | Contraste e leitura humana |

A análise com axe-core 4.10.3 reportou zero violações automáticas nesses cinco estados. Quatro retornaram a regra de contraste para conferência manual. A medição de luminância relativa de três pares da identidade sobre branco resulta em 13,22 para texto #123536, 6,60 para verde #00695E e 5,98 para azul de foco #005FCC. Esses cálculos cobrem apenas as cores sólidas indicadas. Verificar fundos mistos, símbolos, bordas, foco e estados de seleção em uso.

O roteiro de teclado usa Tab e Enter reais no navegador, com área de 720 × 540 e razão de pixels 2, equivalente ao espaço útil de 1440 × 1080 ampliado. O roteiro de toque usa 360 × 800 com entrada tátil emulada, separada dos controles de zoom da partitura. Confirmar também a ampliação nativa do navegador com o equipamento do piloto.

### Evidências de tela

[Dueto em 360 px](telas/dueto-360.jpg) · [Bandeja expandida](telas/dueto-360-aberto.jpg) · [768 px](telas/dueto-768.jpg) · [1024 px](telas/dueto-1024.jpg) · [1440 px](telas/dueto-1440.jpg) · [TAB e acorde](telas/tab-acorde.jpg) · [Exportar](telas/exportar.jpg). As imagens são de controles sintéticos executados no navegador.

### Navegadores e limites

[Firefox 153 e WebKit 26.5](https://github.com/dellanio/solanomusic/actions/runs/52233789040) concluíram a prova local, sem tráfego externo, com áudio ativo em 48.000 e 44.100 Hz respectivamente. Ambos geraram MIDI de 145 bytes e .solano de 13.469 bytes. [Dados dos leitores](medicoes/navegadores-ci-52233789040.json). Essa execução não comprova funcionamento no Safari de um aparelho Apple.

Repetir os cinco percursos em Chrome, Edge, Firefox e Safari, estável e anterior, Chrome Android e Safari iOS. Abrir com NVDA, VoiceOver e TalkBack com a participação de músicos que usam essas tecnologias. Para cada percurso registrar navegador, versão, leitor, dispositivo, foco inicial, anúncio de compasso/tempo/voz/altura, aviso de alteração, foco no cancelamento e possibilidade de concluir sem arraste. Incluir as duas paletas, busca, favoritos, alteração de parte, mudança de zoom, recuperação de erro e fila. Bloquear qualquer fluxo com controle indispensável inacessível, armadilha de foco ou perda de conteúdo.

Para reproduzir os controles, executar `npm run build` e `npm run test:web`. A pasta `build/qa` recebe os relatórios completos de verificações aprovadas, inconclusivas e reprovadas.

## Retorno à pauta após importar

Em 29 de dezembro de 2026, no Chromium 158.0.8127.0 em Linux, a prova anterior à correção mostrou o primeiro compasso descoberto, mas sem foco ativo nem contorno visível após abrir a cópia MIDI. O botão que iniciou a importação desaparece quando a biblioteca fecha. O editor agora aguarda o fechamento da revisão e usa a seleção musical como destino.

O [teste de acessibilidade](../../tests/web/accessibility.browser.test.ts) cria um dueto e abre a revisão pelo teclado. Depois de mudar a quantização, testa separadamente a abertura da cópia e o cancelamento por Esc. A cópia deve conter a duração revista e o cancelamento deve conservar a obra inteira. Nos dois casos a pauta selecionada deve receber foco visível e ter o centro desobstruído. O download MIDI também precisa devolver o foco a Exportar.

Nos cinco estados, o axe registrou zero violações automáticas. Dueto, paleta, mixagem e exportação ainda exigem revisão de contraste. A verificação adicional exige relação mínima de 4,5 para 1 entre as cores CSS do texto e do fundo sólido em Acento selecionado, no rótulo Solo 2 e no resumo de partes audíveis. Ela não avalia a pintura de glifos, camadas sobrepostas ou a fala de leitores de tela.

Para reproduzir após a compilação, configure CHROME_PATH e execute o comando abaixo.

```sh
npx vitest run --maxWorkers=2 tests/web/{accessibility,import*,foco-musical,acesso-aula}.browser.test.ts tools/qa/progresso.test.ts
```

Os sete arquivos passaram nos 40 casos. A homologação com músicos e tecnologia assistiva permanece aberta.

## Texto visível no nome dos botões

O axe-core 4.14.1 passou a verificar por padrão se o nome lido pelo leitor de tela contém o texto que aparece no botão (WCAG 2.5.3). A versão 4.10.3 não cobrava isso, e vários comandos tinham só o nome da ação. O botão com 96 bpm, por exemplo, era anunciado apenas como Andamento, e um comando de voz com o texto visto na tela não o encontrava.

Os nomes agora trazem a ação e, depois dela, o texto visível: Andamento, 96 bpm; Minhas partituras, SolanoMusic; Baixar PDF, 3 páginas; Selecionar Clarinete em Si♭, Cl. Si♭. Na busca de símbolos, o próprio texto da linha forma o nome, com a categoria e os sinônimos. O texto e o desenho dos botões não mudaram, exceto as dicas que repetem o nome. O [auxiliar](../../src/web/accessibleName.ts) acrescenta o texto somente quando falta, e o [teste](../../tests/web/accessible-name.test.ts) cobre os dois casos.

A regra fica ligada nas verificações de acesso. A escuta com leitores de tela e o uso por comando de voz continuam pendentes na homologação.
