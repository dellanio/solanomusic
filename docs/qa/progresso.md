# SolanoMusic · Progresso das 63 tarefas

[Plano aprovado](../solanomusic-plano.md) · [Especificação](../solanomusic-especificacao.pdf) · [Regressões](../solanomusic-plano.md#anexo--regressões-obrigatórias)

EM VALIDAÇÃO 54 · IMPLEMENTADA 1 · BLOQUEADA 4 · EM EXECUÇÃO 1 · CONCLUÍDA 3

Base auditada em 28/12/2026. Os PRs são encadeados. O commit indica a entrega ou prova representativa de cada tarefa. A execução vinculada pode verificar várias entregas em conjunto. Uma falha esperada no primeiro teste indica uma lacuna, sem aprovar a entrega. Resultados em emuladores ou janelas redimensionadas não certificam provedores ou dispositivos reais.

Antes de retomar, conferir a ponta do PR mais recente, o resultado do Actions e as pendências. Preservar alterações novas e seguir a primeira ação com dependências disponíveis. Sem integração na main ou implantação pública.

## 01 · Entrevistar os três perfis

**BLOQUEADA** · Dependências —

- **Aceite** — Comparar a última tarefa real de 4 pessoas por perfil. Guardar 12 relatos anonimizados. Só manter a hipótese docente com uso semanal em pelo menos 3 de 4.
- **Testes** — Roteiro de pesquisa
- **Resultado** — 0/12 entrevistas.
- **Evidências, commit e PR** — [Registro](../research/segmentos.md) · commit [d93ea4a2](https://github.com/dellanio/solanomusic/commit/d93ea4a2dd9d025a9faafdea7a91f5afbd0ae03b) · [PR #1](https://github.com/dellanio/solanomusic/pull/1)
- **Pendências** — Participantes com consentimento.
- **Próxima ação** — Recrutar 4 pessoas por recorte, obter consentimento e anonimizar.

## 02 · Somar durações exatas

**CONCLUÍDA** · Dependências —

- **Aceite** — Somar três valores 1/12 e rejeitar 1/0. Resultado reduzido a 1/4. Denominador zero produz erro antes da gravação.
- **Testes** — npm run check e tests/core
- **Resultado** — Base 0.3.0 aprovada em CI. Ver limites da evidência.
- **Evidências, commit e PR** — [Registro](fase-1.md) · [CI 52237802997](https://github.com/dellanio/solanomusic/actions/runs/52237802997) · commit [d93ea4a2](https://github.com/dellanio/solanomusic/commit/d93ea4a2dd9d025a9faafdea7a91f5afbd0ae03b) · [PR #1](https://github.com/dellanio/solanomusic/pull/1)
- **Pendências** — Nenhuma no contrato isolado. Conferir os fluxos completos na revisão integrada.
- **Próxima ação** — Manter no conjunto de regressões em cada revisão.

## 03 · Inserir no tempo 3

**CONCLUÍDA** · Dependências 02

- **Aceite** — Em 4/4 vazio, inserir 1/4 no início 1/2 da voz 2. Pausas 1/2 e 1/4 cercam a nota. A voz 1 permanece intacta. M01 e M03.
- **Testes** — npm run check e tests/core e M01 no Chromium com conferência do arquivo
- **Resultado** — Base 0.3.0 aprovada em CI. Ver limites da evidência. M01 passou na bateria de 11 percursos e 6 provas de arquivo.
- **Evidências, commit e PR** — [Registro](musicais.md) · [CI 52288968172](https://github.com/dellanio/solanomusic/actions/runs/52288968172) · commit [5b4870d3](https://github.com/dellanio/solanomusic/commit/5b4870d332f055d9b9e2aa3215d3e71313a87cd2) · [PR #19](https://github.com/dellanio/solanomusic/pull/19)
- **Pendências** — Nenhuma no contrato isolado. Conferir os fluxos completos na revisão integrada.
- **Próxima ação** — Manter no conjunto de regressões em cada revisão.

## 04 · Desfazer um comando

**CONCLUÍDA** · Dependências 03

- **Aceite** — Inserir um evento, desfazer e refazer. O estado inicial é recuperado. Refazer preserva ID e produz um único ataque.
- **Testes** — npm run check e tests/core
- **Resultado** — Base 0.3.0 aprovada em CI. Ver limites da evidência.
- **Evidências, commit e PR** — [Registro](fase-1.md) · [CI 52237802997](https://github.com/dellanio/solanomusic/actions/runs/52237802997) · commit [d93ea4a2](https://github.com/dellanio/solanomusic/commit/d93ea4a2dd9d025a9faafdea7a91f5afbd0ae03b) · [PR #1](https://github.com/dellanio/solanomusic/pull/1)
- **Pendências** — Nenhuma no contrato isolado. Conferir os fluxos completos na revisão integrada.
- **Próxima ação** — Manter no conjunto de regressões em cada revisão.

## 05 · Alternar a vista

**EM VALIDAÇÃO** · Dependências 03

- **Aceite** — Exibir Dó4 real no clarinete em Si bemol. Mostrar Ré4 escrito. Alternar duas vezes conserva MIDI 60 e a revisão. M08.
- **Testes** — M08, M10, transposição, região e operações de compasso no núcleo e Chromium. 73 casos dirigidos do núcleo e 24 no navegador.
- **Resultado** — Clarinete sozinho ou na grade alterna som real e altura escrita sem mudar os bytes da obra nem o MIDI 60. Conservadas as 5.544 combinações de transposição da prova anterior. A nova tonalidade respeita a origem de cada exercício e a grafia da cifra sobre baixo.
- **Evidências, commit e PR** — [Registro](regioes.md) · [CI 52301571745](https://github.com/dellanio/solanomusic/actions/runs/52301571745) · commit [c600f8f2](https://github.com/dellanio/solanomusic/commit/c600f8f2b607ab39d1f467888d8eca2ae7207d0c) · [PR #28](https://github.com/dellanio/solanomusic/pull/28)
- **Pendências** — Casos de controle em navegador. Falta conferir a leitura com músicos, inclusive exercícios com grafias enarmônicas menos frequentes.
- **Próxima ação** — Repetir com material autorizado e conferir leitura e desfazer em aula.

## 06 · Reabrir o projeto

**EM VALIDAÇÃO** · Dependências 04 05

- **Aceite** — Serializar vozes e vistas. Tentar manifesto de versão futura. Restaurar IDs, eventos e quebras. Versão desconhecida preserva bytes e oferece diagnóstico.
- **Testes** — tests/core/archive, tools/qa/scale e escala em duas páginas
- **Resultado** — Formatos 1 e 2 reabrem com integridade de arquivos, vozes e IDs. 120 ciclos por dois caminhos e dois portes aprovados.
- **Evidências, commit e PR** — [Registro](desempenho.md) · [CI 52235261790](https://github.com/dellanio/solanomusic/actions/runs/52235261790) · commit [721f88b0](https://github.com/dellanio/solanomusic/commit/721f88b0c58a05b0a11b895439dbf45aa314a309) · [PR #4](https://github.com/dellanio/solanomusic/pull/4)
- **Pendências** — A obra grande exige leitor de formato 2. Confirmação em outro aparelho físico.
- **Próxima ação** — Repetir com um projeto do piloto autorizado.

## 07 · Escolher o desenho

**EM VALIDAÇÃO** · Dependências 05

- **Aceite** — Desenhar piano, clarinete, letra e percussão no mesmo trecho. Registrar custo e divergências. Cada cabeça visível é localizada pelo evento certo nos dois níveis de zoom.
- **Testes** — test:layout, test:reference, editor.browser, cross-staff.browser e tools/qa/pdf.py
- **Resultado** — O evento correto responde a 100% e 200% na segunda voz. Na pauta dupla, a cabeça transferida retorna ao seu evento original. O PDF testa a distância física entre as linhas.
- **Evidências, commit e PR** — [Registro](aula.md) · [CI 52274312084](https://github.com/dellanio/solanomusic/actions/runs/52274312084) · commit [7740f763](https://github.com/dellanio/solanomusic/commit/7740f763886f0acbd7d105320505dca36e831b7d) · [PR #8](https://github.com/dellanio/solanomusic/pull/8)
- **Pendências** — Amostras controladas de VexFlow e OSMD, sem certificação para todos os agrupamentos.
- **Próxima ação** — Verificar as grades densas e os custos de abertura no equipamento alvo.

## 08 · Criar pela biblioteca

**EM VALIDAÇÃO** · Dependências 06

- **Aceite** — Usar Nova partitura com um instrumento e padrões. Gerar oito compassos em 4/4 a 96 bpm. Cursor no tempo 1. Criar a primeira nota em até 90 s no piloto.
- **Testes** — tests/web/new-score, new-score.browser e editor.browser
- **Resultado** — Oito compassos, primeira posição, busca por instrumento, conjuntos e modelos locais. A prévia também cobre 6/8 com anacruse e agrupamento de pulsação em quatro larguras.
- **Evidências, commit e PR** — [Registro](aula.md) · [CI 52274312084](https://github.com/dellanio/solanomusic/actions/runs/52274312084) · commit [45ab4e6b](https://github.com/dellanio/solanomusic/commit/45ab4e6b66cb0fd9201a381323b004c3d1714634) · [PR #8](https://github.com/dellanio/solanomusic/pull/8)
- **Pendências** — Nenhum participante real cronometrado. O teste de navegador não mede descoberta sem ajuda.
- **Próxima ação** — Cronometrar a primeira nota dos participantes do piloto.

## 09 · Selecionar por tempo

**EM VALIDAÇÃO** · Dependências 07 08

- **Aceite** — Clicar no tempo 3 a 100% e 200%, antes e depois de repaginar. As quatro tentativas retornam o mesmo compasso, voz e instante 1/2.
- **Testes** — tests/web/foco-musical, foco-piano e pulso-leitura no Chromium
- **Resultado** — Navegação por tempo fracionário, sistemas, páginas, Tab e pauta cruzada sem gravar notas com Enter em modo de leitura. A entrada explícita e o desfazer recuperam a pausa.
- **Evidências, commit e PR** — [Registro](foco-musical.md) · [CI 52310974946](https://github.com/dellanio/solanomusic/actions/runs/52310974946) · commit [82220378](https://github.com/dellanio/solanomusic/commit/82220378114b92efd6c1af9ef69d6bdfedcdb689) · [PR #29](https://github.com/dellanio/solanomusic/pull/29)
- **Pendências** — Ensaios por automação e inspeção, sem participantes ou leitor de tela físico.
- **Próxima ação** — Conferir a locução e a navegação com músicos usando teclado e toque.

## 10 · Pré-visualizar oitava

**EM VALIDAÇÃO** · Dependências 09

- **Aceite** — Digitar Mi4, subir uma oitava e cancelar. A prévia mostra Mi5. Cancelar mantém o original e não gera revisão. Confirmar insere uma nota.
- **Testes** — preview-placement.browser, drag-pitch.browser e writing-keys.browser
- **Resultado** — Prévia diatônica e oitava por teclado, cancelamento e arraste da altura selecionada. Edição por toque conserva a letra e a duração.
- **Evidências, commit e PR** — [Registro](gestos.md) · [CI 52292741343](https://github.com/dellanio/solanomusic/actions/runs/52292741343) · commit [53e99885](https://github.com/dellanio/solanomusic/commit/53e99885709766f1034dc30390250ef54c81f5be) · [PR #13](https://github.com/dellanio/solanomusic/pull/13)
- **Pendências** — Amostras sintéticas e teclado de teste.
- **Próxima ação** — Conferir teclados ABNT2 e navegação assistiva no piloto.

## 11 · Fixar a paleta

**EM VALIDAÇÃO** · Dependências 09

- **Aceite** — Arrastar a 24 px da borda e repetir usando só os botões. O encaixe é equivalente. Esc cancela o arraste, sem gravar comando musical.
- **Testes** — palette-viewport.browser, editor.browser e palette-dock
- **Resultado** — As duas paletas trocam de borda, preservam as abas e guardam a posição por largura. Clique, teclado e arraste exercitados. Mantidos os 160 comandos de origem.
- **Evidências, commit e PR** — [Registro](gestos.md) · [CI 52292741343](https://github.com/dellanio/solanomusic/actions/runs/52292741343) · commit [53e99885](https://github.com/dellanio/solanomusic/commit/53e99885709766f1034dc30390250ef54c81f5be) · [PR #13](https://github.com/dellanio/solanomusic/pull/13)
- **Pendências** — Confirmar toque e legibilidade em aparelhos físicos.
- **Próxima ação** — Repetir com teclado, toque e leitor de tela no piloto.

## 12 · Recuperar a bandeja

**EM VALIDAÇÃO** · Dependências 11

- **Aceite** — Reduzir a largura de 1024 para 360 px e restaurar. Bandeja acessível, foco preservado, seleção visível e alvos de 44 px. Posição fora do projeto.
- **Testes** — palette-viewport.browser, accessibility.browser e editor.browser
- **Resultado** — Oito abas e alvos de 44 px em retrato a 360 px. Redimensionar conserva foco, pesquisa, cursor e posição musical. A bandeja acima ou abaixo e a restauração preservam a colcheia pontuada.
- **Evidências, commit e PR** — [Registro](gestos.md) · [CI 52292741343](https://github.com/dellanio/solanomusic/actions/runs/52292741343) · commit [53e99885](https://github.com/dellanio/solanomusic/commit/53e99885709766f1034dc30390250ef54c81f5be) · [PR #13](https://github.com/dellanio/solanomusic/pull/13)
- **Pendências** — Amostra em Chrome, dispositivo físico e tela de leitor assistivo pendentes.
- **Próxima ação** — Repetir a troca de orientação com zoom e teclado virtual no aparelho alvo.

## 13 · Aplicar acento em lote

**EM VALIDAÇÃO** · Dependências 04 09

- **Aceite** — Marcar quatro notas por clique e por símbolo arrastado. As mesmas quatro recebem acentos. Soltar fora não altera nada. Um desfazer remove os quatro.
- **Testes** — M08, M10, transposição, região e operações de compasso no núcleo e Chromium. 73 casos dirigidos do núcleo e 24 no navegador.
- **Resultado** — Acento no trecho por clique ou arraste gera a mesma revisão, com um único desfazer. Soltar fora, cancelar ou arrastar de fora preserva as notas. Colagem seletiva sem deslocar saltos, programas ou golpes de bateria. A prévia diferencia a posição e o número impresso.
- **Evidências, commit e PR** — [Registro](regioes.md) · [CI 52301571745](https://github.com/dellanio/solanomusic/actions/runs/52301571745) · commit [c600f8f2](https://github.com/dellanio/solanomusic/commit/c600f8f2b607ab39d1f467888d8eca2ae7207d0c) · [PR #28](https://github.com/dellanio/solanomusic/pull/28)
- **Pendências** — Casos de controle em navegador. Falta conferir a leitura com músicos, inclusive exercícios com grafias enarmônicas menos frequentes.
- **Próxima ação** — Repetir com material autorizado e conferir leitura e desfazer em aula.

## 14 · Buscar um comando

**EM VALIDAÇÃO** · Dependências 08

- **Aceite** — Buscar “anacruze” e usar um atalho durante a escrita de letra. Busca oferece Anacruse. A digitação na letra não insere nota nem aciona atalho.
- **Testes** — shortcuts, shortcuts.browser, recent.browser e editor.browser
- **Resultado** — Busca de anacruze, seis recentes compartilhados, remapeamento, proteção de texto e desativação de atalhos de caractere exercitados.
- **Evidências, commit e PR** — [Registro](gestos.md) · [CI 52292741343](https://github.com/dellanio/solanomusic/actions/runs/52292741343) · commit [53e99885](https://github.com/dellanio/solanomusic/commit/53e99885709766f1034dc30390250ef54c81f5be) · [PR #13](https://github.com/dellanio/solanomusic/pull/13)
- **Pendências** — Aparelhos físicos e tecnologia assistiva pendentes.
- **Próxima ação** — Repetir em teclado ABNT2 com leitor de tela.

## 15 · Acrescentar anacruse

**IMPLEMENTADA** · Dependências 03 04

- **Aceite** — Adicionar 1/16 a uma obra já preenchida. O primeiro compasso parcial aceita só 1/16. Seguintes e fórmula 4/4 intactos. M02.
- **Testes** — npm run check e test:web e M02 no Chromium com conferência do arquivo
- **Resultado** — Base 0.3.0 aprovada em CI. Ver limites da evidência. M02 passou na bateria de 11 percursos e 6 provas de arquivo.
- **Evidências, commit e PR** — [Registro](musicais.md) · [CI 52288968172](https://github.com/dellanio/solanomusic/actions/runs/52288968172) · commit [5b4870d3](https://github.com/dellanio/solanomusic/commit/5b4870d332f055d9b9e2aa3215d3e71313a87cd2) · [PR #19](https://github.com/dellanio/solanomusic/pull/19)
- **Pendências** — Repetir no conjunto integrado.
- **Próxima ação** — Repetir o caso na versão candidata e anexar prova.

## 16 · Distinguir ligaduras

**EM VALIDAÇÃO** · Dependências 03 04

- **Aceite** — Ligar duas notas de mesma altura de dois modos. Prolongamento gera um ataque, expressão gera dois. Remover âncora sinaliza vínculo inválido. M04.
- **Testes** — tests/core/ties, overbar e tests/web/overbar.browser e M04 no Chromium com conferência do arquivo
- **Resultado** — Prolongamento e expressão distintos. Divisão de mínima no quarto tempo, cancelamento, confirmação, oitava voz e proteção de conflitos. M04 passou na bateria de 11 percursos e 6 provas de arquivo.
- **Evidências, commit e PR** — [Registro](musicais.md) · [CI 52288968172](https://github.com/dellanio/solanomusic/actions/runs/52288968172) · commit [5b4870d3](https://github.com/dellanio/solanomusic/commit/5b4870d332f055d9b9e2aa3215d3e71313a87cd2) · [PR #19](https://github.com/dellanio/solanomusic/pull/19)
- **Pendências** — Confirmar toque e legibilidade em aparelhos físicos.
- **Próxima ação** — Repetir com teclado, toque e leitor de tela no piloto.

## 17 · Copiar uma tercina

**EM VALIDAÇÃO** · Dependências 03 04

- **Aceite** — Copiar o segundo tempo numa voz diferente e repetir com grupo incompleto. Tercina inteira mantém 3 para 2 e duração total. Grupo cortado pede decisão. M05.
- **Testes** — tests/core/selection-region, polyphony e polyphony-expression, tests/web/region.browser e polyphony.browser e M05 no Chromium com conferência do arquivo
- **Resultado** — Prévia de região, recusa de grupo incompleto, preservação de ataques e efeitos entre compassos. A fusão recusa perda de sinais, letra ou digitação. M05 passou na bateria de 11 percursos e 6 provas de arquivo.
- **Evidências, commit e PR** — [Registro](musicais.md) · [CI 52288968172](https://github.com/dellanio/solanomusic/actions/runs/52288968172) · commit [5b4870d3](https://github.com/dellanio/solanomusic/commit/5b4870d332f055d9b9e2aa3215d3e71313a87cd2) · [PR #19](https://github.com/dellanio/solanomusic/pull/19)
- **Pendências** — Revisão de legibilidade e escuta por músico ainda não realizada.
- **Próxima ação** — Comparar a distribuição de hastes e a expressão antes e depois da fusão.

## 18 · Ancorar estrofes

**EM VALIDAÇÃO** · Dependências 09 16

- **Aceite** — Colar duas estrofes com hífen, melisma e pausas. Sílabas pulam pausas e permanecem no evento correspondente ao repaginar. M11.
- **Testes** — M11 e 19 casos dirigidos de letra, idiomas, referências, voz, exercício, quebra e comparação de arquivos.
- **Resultado** — Mantém posição das estrofes e os idiomas indicados. A prova externa confere elisão, melisma e sílabas. Extensões sem apoio geram aviso com número de estrofe. M11 passou na bateria de 11 percursos e 6 provas de arquivo. A atividade seguinte conservou texto e idioma. A parte de contralto exibe o soprano com a estrofe própria em outra linha. A referência não muda as notas nem os bytes MIDI. A prova mostra o prolongamento dos dois lados da quebra.
- **Evidências, commit e PR** — [Registro](coro.md) · [CI 52304449690](https://github.com/dellanio/solanomusic/actions/runs/52304449690) · commit [646c0b8d](https://github.com/dellanio/solanomusic/commit/646c0b8d83a51f4b3edf4307884d2df9cdc401ad) · [PR #32](https://github.com/dellanio/solanomusic/pull/32)
- **Pendências** — Trocar o idioma de uma mesma estrofe no meio do compasso requer revisão. Uma parte editável sem as pautas de origem perde as referências. Falta leitura em ensaio.
- **Próxima ação** — Validar legibilidade em SATB denso e em papel com músicos.

## 19 · Transpor cifras

**EM VALIDAÇÃO** · Dependências 05 09

- **Aceite** — Transpor Ré/Fá sustenido um tom acima e incluir texto livre. Mi/Sol sustenido no resultado. O texto livre fica intacto e marcado para revisão.
- **Testes** — tests/core/harmony, tests/workers/xml/chord-pitch e Verovio
- **Resultado** — Raiz e baixo seguem o instrumento na apresentação e no arquivo de intercâmbio. C/G corresponde a D/A no clarinete, A/E no sax alto e C/G na flauta. O texto livre continua identificável.
- **Evidências, commit e PR** — [Registro](musicxml.md) · [CI 52274312084](https://github.com/dellanio/solanomusic/actions/runs/52274312084) · commit [d4054c5b](https://github.com/dellanio/solanomusic/commit/d4054c5b85f44572d756b64e9bdfe3ab296b79f1) · [PR #8](https://github.com/dellanio/solanomusic/pull/8)
- **Pendências** — Símbolos fora da análise automática exigem revisão.
- **Próxima ação** — Rever grafia, extensões e diagramas em músicos convidados.

## 20 · Criar e ordenar blocos

**EM VALIDAÇÃO** · Dependências 04 08

- **Aceite** — Duplicar um trecho e mover o quarto para o início. IDs distintos, numeração de 1 a 4 e ordem correta. Desfazer preserva o conteúdo de todos.
- **Testes** — tests/core/exercise-sheet, tests/web/exercise-sheet.browser, tests/core/play/exercise-midi, tests/workers/audio/exercises
- **Resultado** — Mover o quarto bloco, desfazer, copiar de outra revisão, reabrir e exportar o trecho preservam as identidades esperadas. Duas leituras de MIDI verificaram a pausa de um segundo entre blocos.
- **Evidências, commit e PR** — [Registro](aula.md) · [CI 52274312084](https://github.com/dellanio/solanomusic/actions/runs/52274312084) · commit [3df85134](https://github.com/dellanio/solanomusic/commit/3df851347fa60caf6e1a3c541b328ee1fae07da5) · [PR #8](https://github.com/dellanio/solanomusic/pull/8)
- **Pendências** — Validar a fluência de preparação da aula com professores.
- **Próxima ação** — Medir o tempo de duplicar, reorganizar e imprimir sem ajuda.

## 21 · Provar a folha A4

**EM VALIDAÇÃO** · Dependências 07 20

- **Aceite** — Dispor quatro trechos de dois compassos. Acrescentar conteúdo que não caiba. Com margens de 15 mm e pauta de 7 mm, o caso curto cabe. No caso longo, avisar o primeiro excedente.
- **Testes** — exercise-sheet.browser, layout e leitura independente de PDF
- **Resultado** — Folha inicial de quatro exercícios em A4. Criar o quinto identifica o primeiro excedente. Desfazer recupera uma página.
- **Evidências, commit e PR** — [Registro](gestos.md) · [CI 52292741343](https://github.com/dellanio/solanomusic/actions/runs/52292741343) · commit [53e99885](https://github.com/dellanio/solanomusic/commit/53e99885709766f1034dc30390250ef54c81f5be) · [PR #13](https://github.com/dellanio/solanomusic/pull/13)
- **Pendências** — Confirmar tamanho e margens em papel físico.
- **Próxima ação** — Imprimir em tamanho real e medir pauta, margem e texto.

## 22 · Entrar com Google

**EM VALIDAÇÃO** · Dependências 06

- **Aceite** — Cancelar a primeira tentativa e concluir a segunda pelo Firebase. Uma sessão ativa, biblioteca do usuário certo, sem solicitar Drive. I01.
- **Testes** — I01 em tests/integration/continuity.browser e testes associados com Auth/Firestore locais e Drive em memória
- **Resultado** — A sessão via emulador criou e guardou a obra na conta com Drive recusado. O seletor Google foi simulado.
- **Evidências, commit e PR** — [Registro](continuidade-de-conta.md) · [CI 52291611980](https://github.com/dellanio/solanomusic/actions/runs/52291611980) · commit [439b1b0f](https://github.com/dellanio/solanomusic/commit/439b1b0f13f606256fc36daed3611ae067f90b10) · [PR #17](https://github.com/dellanio/solanomusic/pull/17)
- **Pendências** — Faltam contas Google do piloto, domínios e Drive autorizados e dispositivos reais.
- **Próxima ação** — Repetir I01 no ambiente de homologação, com dados de teste e consentimento.

## 23 · Isolar proprietários

**EM VALIDAÇÃO** · Dependências 22

- **Aceite** — Tentar ler obra de A com sessão B e com sessão vencida. B não vê título, revisão ou objeto. Sessão vencida pede autenticação. I05.
- **Testes** — I05 em tests/integration/continuity.browser e testes associados com Auth/Firestore locais e Drive em memória
- **Resultado** — Trocar de identidade e voltar no navegador não revelou título, revisão, rascunho, recibo ou acesso à entrega de A.
- **Evidências, commit e PR** — [Registro](continuidade-de-conta.md) · [CI 52291611980](https://github.com/dellanio/solanomusic/actions/runs/52291611980) · commit [439b1b0f](https://github.com/dellanio/solanomusic/commit/439b1b0f13f606256fc36daed3611ae067f90b10) · [PR #17](https://github.com/dellanio/solanomusic/pull/17)
- **Pendências** — Faltam contas Google do piloto, domínios e Drive autorizados e dispositivos reais.
- **Próxima ação** — Repetir I05 no ambiente de homologação, com dados de teste e consentimento.

## 24 · Gravar revisão

**EM VALIDAÇÃO** · Dependências 23

- **Aceite** — Enviar duas vezes a mesma operação e depois alterar a base. Só uma revisão para o mesmo pedido. Base antiga com operação nova devolve 409.
- **Testes** — I02, I03 em tests/integration/continuity.browser e testes associados com Auth/Firestore locais e Drive em memória e testes de recuperação no Chromium e nos emuladores da conta.
- **Resultado** — Repetição de operação com resposta perdida não gera revisão extra. Um pedido distinto sobre base antiga preserva a versão já confirmada. O resumo vincula cada revisão nova aos bytes recebidos. Leituras de duas cópias trocadas com título e ID iguais detectaram a inconsistência.
- **Evidências, commit e PR** — [Registro](recuperacao-e-historico.md) · [CI 52304193586](https://github.com/dellanio/solanomusic/actions/runs/52304193586) · commit [f73fcc65](https://github.com/dellanio/solanomusic/commit/f73fcc653252032aebfed5db1f91d25c2269cab0) · [PR #30](https://github.com/dellanio/solanomusic/pull/30)
- **Pendências** — Revisões antigas sem resumo podem deixar passar a troca entre dois arquivos válidos da mesma obra. Homologação e retenção reais pendentes.
- **Próxima ação** — Repetir I02, I03 no ambiente de homologação, com dados de teste e consentimento.

## 25 · Recuperar rascunho

**EM VALIDAÇÃO** · Dependências 06 24

- **Aceite** — Perder a rede após editar e fechar após confirmação local. No aparelho confiável, recuperar a última edição. Reconectar grava uma vez. I02.
- **Testes** — I02 em tests/integration/continuity.browser e testes associados com Auth/Firestore locais e Drive em memória e testes de recuperação no Chromium e nos emuladores da conta.
- **Resultado** — Nota e letra da segunda voz preservadas após fechar sem rede. Reconectar consolidou edições ainda não enviadas numa única revisão 2. Os marcos do visitante permitem recuperar a última cópia íntegra mesmo se outra falhar. Uma expiração repetida mantém o rascunho em memória restrito ao dono.
- **Evidências, commit e PR** — [Registro](recuperacao-e-historico.md) · [CI 52304193586](https://github.com/dellanio/solanomusic/actions/runs/52304193586) · commit [f73fcc65](https://github.com/dellanio/solanomusic/commit/f73fcc653252032aebfed5db1f91d25c2269cab0) · [PR #30](https://github.com/dellanio/solanomusic/pull/30)
- **Pendências** — Faltam contas Google do piloto, domínios e Drive autorizados e dispositivos reais.
- **Próxima ação** — Repetir I02 no ambiente de homologação, com dados de teste e consentimento.

## 26 · Resolver duas abas

**EM VALIDAÇÃO** · Dependências 24 25

- **Aceite** — Editar a mesma base em duas abas, salvar uma após a outra. Comparação mostra ambas. Criar cópia não substitui a primeira. I03.
- **Testes** — I03 em tests/integration/continuity.browser e testes associados com Auth/Firestore locais e Drive em memória e testes de recuperação no Chromium e nos emuladores da conta.
- **Resultado** — As duas abas alteraram o mesmo compasso. Comparação, cópia e histórico preservaram as duas alturas. A comparação identifica o editor, os horários, os autores musicais, o tamanho e as posições alteradas. Conservar ambas abre uma cópia.
- **Evidências, commit e PR** — [Registro](recuperacao-e-historico.md) · [CI 52304193586](https://github.com/dellanio/solanomusic/actions/runs/52304193586) · commit [f73fcc65](https://github.com/dellanio/solanomusic/commit/f73fcc653252032aebfed5db1f91d25c2269cab0) · [PR #30](https://github.com/dellanio/solanomusic/pull/30)
- **Pendências** — Faltam contas Google do piloto, domínios e Drive autorizados e dispositivos reais.
- **Próxima ação** — Repetir I03 no ambiente de homologação, com dados de teste e consentimento.

## 27 · Restaurar o histórico

**EM VALIDAÇÃO** · Dependências 24

- **Aceite** — Restaurar revisão 2 quando a última é 5. Cria a 6 com conteúdo da 2. A 5 permanece disponível. I11.
- **Testes** — I11 em tests/integration/continuity.browser e testes associados com Auth/Firestore locais e Drive em memória e testes de recuperação no Chromium e nos emuladores da conta.
- **Resultado** — Restaurar 2 criou a 6, a 5 continuou acessível e a sua restauração criou a 7. O diagnóstico de uma obra com r2 e r3 danificadas localizou a r1, permitiu baixar o arquivo íntegro e criou uma obra independente. A recuperação preservou o original. Marcos anteriores a mudanças de estrutura e importações.
- **Evidências, commit e PR** — [Registro](recuperacao-e-historico.md) · [CI 52304193586](https://github.com/dellanio/solanomusic/actions/runs/52304193586) · commit [f73fcc65](https://github.com/dellanio/solanomusic/commit/f73fcc653252032aebfed5db1f91d25c2269cab0) · [PR #30](https://github.com/dellanio/solanomusic/pull/30)
- **Pendências** — Revisões antigas sem resumo podem deixar passar a troca entre dois arquivos válidos da mesma obra. Homologação e retenção reais pendentes.
- **Próxima ação** — Repetir I11 no ambiente de homologação, com dados de teste e consentimento.

## 28 · Sair em aparelho comum

**EM VALIDAÇÃO** · Dependências 22 25

- **Aceite** — Sair de A, entrar como B e voltar pelo histórico do navegador. Não expor rascunho, miniatura ou nomes de A. Avisar sobre pendências antes de apagar. I05.
- **Testes** — I05 em tests/integration/continuity.browser e testes associados com Auth/Firestore locais e Drive em memória e testes de recuperação no Chromium e nos emuladores da conta.
- **Resultado** — Em aparelho comum, houve aviso e oferta de cópia em memória. Sair, voltar e recarregar não restauraram a sessão ou o rascunho para B. O encerramento inclui nova conferência de pendências após verificar a identidade. Rascunhos inválidos exigem escolha de descarte separada.
- **Evidências, commit e PR** — [Registro](recuperacao-e-historico.md) · [CI 52304193586](https://github.com/dellanio/solanomusic/actions/runs/52304193586) · commit [f73fcc65](https://github.com/dellanio/solanomusic/commit/f73fcc653252032aebfed5db1f91d25c2269cab0) · [PR #30](https://github.com/dellanio/solanomusic/pull/30)
- **Pendências** — Faltam contas Google do piloto, domínios e Drive autorizados e dispositivos reais.
- **Próxima ação** — Repetir I05 no ambiente de homologação, com dados de teste e consentimento.

## 29 · Pedir acesso ao Drive

**EM VALIDAÇÃO** · Dependências 22

- **Aceite** — Escolher Drive, negar o pedido, criar outra obra. Continuar salvando na conta e baixando localmente. Solicitar apenas drive.file ao reconectar. I01.
- **Testes** — I01 em tests/integration/continuity.browser e testes associados com Auth/Firestore locais e Drive em memória
- **Resultado** — Negar acesso preservou conta e download. O consentimento separado solicitou apenas drive.file no serviço de controle.
- **Evidências, commit e PR** — [Registro](continuidade-de-conta.md) · [CI 52291611980](https://github.com/dellanio/solanomusic/actions/runs/52291611980) · commit [439b1b0f](https://github.com/dellanio/solanomusic/commit/439b1b0f13f606256fc36daed3611ae067f90b10) · [PR #17](https://github.com/dellanio/solanomusic/pull/17)
- **Pendências** — Faltam contas Google do piloto, domínios e Drive autorizados e dispositivos reais.
- **Próxima ação** — Repetir I01 no ambiente de homologação, com dados de teste e consentimento.

## 30 · Preparar a cópia

**EM VALIDAÇÃO** · Dependências 06 29

- **Aceite** — Gerar a cópia da revisão 18 e inspecionar o manifesto. Projeto inclui perfis e partes. Nenhum token, acesso a conta ou link temporário no arquivo.
- **Testes** — Testes do cliente Drive, sincronização e biblioteca, test:web
- **Resultado** — Base 0.3.0 aprovada em CI. Ver limites da evidência.
- **Evidências, commit e PR** — [Registro](fase-3.md) · [CI 52217088102](https://github.com/dellanio/solanomusic/actions/runs/52217088102) · commit [10c77c67](https://github.com/dellanio/solanomusic/commit/10c77c67433cf9b3f927c360d1db5f4c8482361e) · [PR #3](https://github.com/dellanio/solanomusic/pull/3)
- **Pendências** — Contas, domínios e dispositivos de homologação.
- **Próxima ação** — Repetir o caso com dois usuários e verificar o isolamento.

## 31 · Criar arquivo editável

**EM VALIDAÇÃO** · Dependências 30

- **Aceite** — Enviar uma vez e baixar o item do Drive em outro aparelho. Abrir o .solano com mesmos IDs e partes. Um atalho não satisfaz o teste. I11.
- **Testes** — I11 em tests/integration/continuity.browser e testes associados com Auth/Firestore locais e Drive em memória
- **Resultado** — Nova abertura do projeto conferiu notas, vozes, TAB, ligaduras, perfis, partes e quebras em outro contexto do navegador.
- **Evidências, commit e PR** — [Registro](continuidade-de-conta.md) · [CI 52291611980](https://github.com/dellanio/solanomusic/actions/runs/52291611980) · commit [439b1b0f](https://github.com/dellanio/solanomusic/commit/439b1b0f13f606256fc36daed3611ae067f90b10) · [PR #17](https://github.com/dellanio/solanomusic/pull/17)
- **Pendências** — Faltam contas Google do piloto, domínios e Drive autorizados e dispositivos reais.
- **Próxima ação** — Repetir I11 no ambiente de homologação, com dados de teste e consentimento.

## 32 · Retomar envio

**EM VALIDAÇÃO** · Dependências 31

- **Aceite** — Expirar autorização depois do envio e antes da confirmação. Reautorizar por gesto, localizar o pedido anterior e evitar cópia duplicada. I04.
- **Testes** — I04 em tests/integration/continuity.browser e testes associados com Auth/Firestore locais e Drive em memória e testes de recuperação no Chromium e nos emuladores da conta.
- **Resultado** — Perda do recibo, reautorização por gesto e reenvio recuperaram a reserva sem arquivo duplicado. Conferência dos bytes antes de aceitar. O teste distingue quota, falta de escopo, limitação temporária e remoção da cópia. Não expõe a mensagem privada do provedor.
- **Evidências, commit e PR** — [Registro](recuperacao-e-historico.md) · [CI 52304193586](https://github.com/dellanio/solanomusic/actions/runs/52304193586) · commit [f73fcc65](https://github.com/dellanio/solanomusic/commit/f73fcc653252032aebfed5db1f91d25c2269cab0) · [PR #30](https://github.com/dellanio/solanomusic/pull/30)
- **Pendências** — Faltam contas Google do piloto, domínios e Drive autorizados e dispositivos reais.
- **Próxima ação** — Repetir I04 no ambiente de homologação, com dados de teste e consentimento.

## 33 · Proteger edição externa

**EM VALIDAÇÃO** · Dependências 31

- **Aceite** — Modificar a cópia fora do editor antes de novo envio. Oferecer nova cópia com outro nome. Preservar o arquivo modificado e a revisão da conta.
- **Testes** — I04 em tests/integration/continuity.browser e testes associados com Auth/Firestore locais e Drive em memória e testes de recuperação no Chromium e nos emuladores da conta.
- **Resultado** — Uma nova cópia da mesma revisão recebe outro nome. A reserva tem precedência ao repetir a solicitação, mesmo se a cópia anterior mudou e a busca não a mostra. A cópia externa alterada pode ser preservada em outra obra ou recuperada como revisão da mesma conta, com confirmação.
- **Evidências, commit e PR** — [Registro](recuperacao-e-historico.md) · [CI 52304193586](https://github.com/dellanio/solanomusic/actions/runs/52304193586) · commit [f73fcc65](https://github.com/dellanio/solanomusic/commit/f73fcc653252032aebfed5db1f91d25c2269cab0) · [PR #30](https://github.com/dellanio/solanomusic/pull/30)
- **Pendências** — Faltam contas Google do piloto, domínios e Drive autorizados e dispositivos reais.
- **Próxima ação** — Repetir I04 no ambiente de homologação, com dados de teste e consentimento.

## 34 · Separar os três estados

**EM VALIDAÇÃO** · Dependências 25 31

- **Aceite** — Combinar rascunho pendente, conta r18 e Drive r16. Mostrar “Neste aparelho”, “Na conta · 18” e “Drive · 16”. Atualizar apenas o destino confirmado.
- **Testes** — I02 e I04 em tests/integration/continuity.browser e testes associados com Auth/Firestore locais e Drive em memória
- **Resultado** — Edição local, revisão 2 da conta e cópia anterior no Drive preservaram confirmações independentes. O controle não usou especificamente as revisões 18 e 16.
- **Evidências, commit e PR** — [Registro](continuidade-de-conta.md) · [CI 52291611980](https://github.com/dellanio/solanomusic/actions/runs/52291611980) · commit [439b1b0f](https://github.com/dellanio/solanomusic/commit/439b1b0f13f606256fc36daed3611ae067f90b10) · [PR #17](https://github.com/dellanio/solanomusic/pull/17)
- **Pendências** — Faltam contas Google do piloto, domínios e Drive autorizados e dispositivos reais.
- **Próxima ação** — Repetir I02 e I04 no ambiente de homologação, com dados de teste e consentimento.

## 35 · Preparar para a aula

**EM VALIDAÇÃO** · Dependências 25 28

- **Aceite** — Interromper o cache no meio do preparo e testar sessão expirada. Só indicar disponível após completar recursos. Oferecer login para obra protegida e orientar sobre o PDF baixado.
- **Testes** — tests/web/lesson.browser.test.ts, sessão e transferência do pacote sem rede em 360 e 1440 px
- **Resultado** — O pacote ZIP contém editor, instruções, PDF e .solano da mesma revisão. Reabertura sem rede, cancelamento imediato com teclado, foco, identidade e resposta HTTP 200 incompleta conferidos.
- **Evidências, commit e PR** — [Registro](aula-offline.md) · [CI 52280449369](https://github.com/dellanio/solanomusic/actions/runs/52280449369) · commit [42361261](https://github.com/dellanio/solanomusic/commit/423612619888a170a3a20f6c2c1958637c42cc07) · [PR #11](https://github.com/dellanio/solanomusic/pull/11)
- **Pendências** — A sessão de teste é sintética. Falta a aula em aparelho físico sem conexão.
- **Próxima ação** — Verificar extração pelo professor, editor, PDF e revisão em outro equipamento sem internet.

## 36 · Validar um perfil

**EM VALIDAÇÃO** · Dependências 05 08

- **Aceite** — Cadastrar instrumento ausente e repetir sem amostra aprovada. Reabrir nome, clave, linhas, transposição e extensão. Indicar o substituto sonoro. Repetir por perfil P0.
- **Testes** — 66 perfis na prova técnica, conjunto de referência, troca, ordem e isolamento dos perfis em navegador e armazenamentos de teste
- **Resultado** — A grade se reordena sem separar as mãos do piano. Troca com prévia da escrita ou som, alerta de extensão, proteção de TAB, perfis por dono e limpeza com aviso de falha. 690 testes principais e 85 no navegador.
- **Evidências, commit e PR** — [Registro](troca-instrumentos.md) · [CI 52288128503](https://github.com/dellanio/solanomusic/actions/runs/52288128503) · commit [9a6f8168](https://github.com/dellanio/solanomusic/commit/9a6f8168a5744f0ceef3a5e3e828bc2e309a4344) · [PR #14](https://github.com/dellanio/solanomusic/pull/14)
- **Pendências** — 0/66 pareceres musicais humanos. Faltam aparelhos físicos, acessibilidade assistiva e parecer de músicos e professores.
- **Próxima ação** — Aplicar a ficha musical por instrumento e homologar a recuperação das contas no dispositivo da escola.

## 37 · Vincular a TAB

**EM VALIDAÇÃO** · Dependências 36

- **Aceite** — Trocar afinação mantendo ora a casa, ora a altura. Preservar a opção pedida, indicar posições impossíveis e emitir um só ataque. M07.
- **Testes** — tests/core/instruments/tab, tests/web/courses, tab.browser, courses.browser e Verovio e M07 no Chromium com conferência do arquivo
- **Resultado** — Pares de cordas, posições impossíveis, manutenção de som ou casa e uma emissão MIDI por ataque. Reabertura nativa verificada. M07 passou na bateria de 11 percursos e 6 provas de arquivo.
- **Evidências, commit e PR** — [Registro](musicais.md) · [CI 52288968172](https://github.com/dellanio/solanomusic/actions/runs/52288968172) · commit [5b4870d3](https://github.com/dellanio/solanomusic/commit/5b4870d332f055d9b9e2aa3215d3e71313a87cd2) · [PR #19](https://github.com/dellanio/solanomusic/pull/19)
- **Pendências** — O Verovio 6.5.0 pode ignorar o capotraste ou aplicar novamente a transposição de uma TAB. Há aviso localizado.
- **Próxima ação** — Repetir com violonista e outros leitores antes de certificar o intercâmbio.

## 38 · Mapear percussão

**EM VALIDAÇÃO** · Dependências 36

- **Aceite** — Tocar dois golpes na mesma linha com cabeças diferentes. Os dois sons são distintos. Pré-escuta não grava e o mapa é recuperado ao reabrir. M09.
- **Testes** — tests/core/instruments/kit, percussion, tests/web/percussion.browser e ensemble.browser e M09 no Chromium com conferência do arquivo
- **Resultado** — Mapas por instrumento, pré-escuta e edição de golpes sem alterar partes vizinhas. Cadastro de uma a cinco linhas e leitura de perfis anteriores. M09 passou na bateria de 11 percursos e 6 provas de arquivo.
- **Evidências, commit e PR** — [Registro](musicais.md) · [CI 52288968172](https://github.com/dellanio/solanomusic/actions/runs/52288968172) · commit [5b4870d3](https://github.com/dellanio/solanomusic/commit/5b4870d332f055d9b9e2aa3215d3e71313a87cd2) · [PR #19](https://github.com/dellanio/solanomusic/pull/19)
- **Pendências** — A técnica sonora usa aproximações. Revisão de kits físicos pendente.
- **Próxima ação** — Conferir com percussionista e controlador General MIDI.

## 39 · Receber MIDI por etapas

**EM VALIDAÇÃO** · Dependências 10 36

- **Aceite** — Entrar com nota 60, soltar a tecla e negar acesso na segunda execução. Uma nota com duração escolhida. Sem permissão, teclado virtual e digitação continuam disponíveis.
- **Testes** — tests/web/midi-input, midi-devices, midi-devices.browser e midi-keys.browser
- **Resultado** — Entrada por etapas, recusa, desconexão, continuação pela interface e teclado virtual até o MIDI 127. Foco conferido em 360, 720 e 1440 px.
- **Evidências, commit e PR** — [Registro](entrada-midi.md) · [CI 52274312084](https://github.com/dellanio/solanomusic/actions/runs/52274312084) · commit [f865230a](https://github.com/dellanio/solanomusic/commit/f865230ae625593d417ddabf37e1de4723521c85) · [PR #8](https://github.com/dellanio/solanomusic/pull/8)
- **Pendências** — Mensagens e portas simuladas. Nenhum cabo físico ou atraso de hardware medido.
- **Próxima ação** — Repetir permissão e reconexão com controladores reais.

## 40 · Ordenar repetições

**EM VALIDAÇÃO** · Dependências 16 17

- **Aceite** — Testar duas casas, Coda válida e Coda ausente. Sequência igual à referência. Destino ausente interrompe com localização e impede laço infinito. M10.
- **Testes** — M08, M10, transposição, região e operações de compasso no núcleo e Chromium. 73 casos dirigidos do núcleo e 24 no navegador.
- **Resultado** — Casas extensas, destinos de salto, Coda ausente, pulsação pontuada, variação gradual e reinício por exercício. MIDI, áudio e reprodução seguem a ordem comum. M10 passou na bateria de 11 percursos e 6 provas de arquivo. Dividir e unir preservou os ataques, nomes, ligaduras e o ponto de saída de Fine ou D.S. Saltos internos impedem união destrutiva.
- **Evidências, commit e PR** — [Registro](regioes.md) · [CI 52301571745](https://github.com/dellanio/solanomusic/actions/runs/52301571745) · commit [c600f8f2](https://github.com/dellanio/solanomusic/commit/c600f8f2b607ab39d1f467888d8eca2ae7207d0c) · [PR #28](https://github.com/dellanio/solanomusic/pull/28)
- **Pendências** — Outro leitor pode tocar uma rampa como degrau. Ver relatório de MusicXML.
- **Próxima ação** — Comparar fraseado em ensaio e estações de áudio.

## 41 · Ouvir com modo leve

**EM VALIDAÇÃO** · Dependências 36 40

- **Aceite** — Desativar o banco principal e desligar a rede durante o ensaio preparado. Reproduzir com amostra autorizada ou identificar o recurso em falta. Não alterar o perfil final. I10.
- **Testes** — tests/web/audio/study, tests/web/mixer.browser e tests/web/rehearsal.browser, ensaio de retorno A–B e prova de diagnóstico por trecho.
- **Resultado** — A reprodução retorna à posição após suspender a saída. Avançar respeita o laço de pausas. Testar isola uma parte com seu timbre, volume e panorama. Voltar ao início mantém o estado de pausa e retorna a A sem nova contagem.
- **Evidências, commit e PR** — [Registro](ensaio.md) · [CI 52299233900](https://github.com/dellanio/solanomusic/actions/runs/52299233900) · commit [f274b7bd](https://github.com/dellanio/solanomusic/commit/f274b7bdcc75ac2a5e823eedd8441eef115796e9) · [PR #24](https://github.com/dellanio/solanomusic/pull/24)
- **Pendências** — Falta ensaio com interrupção de dispositivo físico e escuta humana contínua.
- **Próxima ação** — Confirmar alternância de dispositivos e a prova de cinco minutos no piloto.

## 42 · Separar solo e mistura

**EM VALIDAÇÃO** · Dependências 41

- **Aceite** — Solar o sax no ensaio e pedir exportação completa. Mistura completa lista seis partes. A opção de mistura atual lista apenas o solo. I07.
- **Testes** — tests/web/mixer.browser, tests/workers/audio/ensemble e decodificação Web Audio
- **Resultado** — I07 passou com sinal nos seis intervalos da grade completa e apenas no segundo para o solo do sax. A prévia informa motivos de exclusão e substituições por faixa.
- **Evidências, commit e PR** — [Registro](ensaio.md) · [CI 52283291614](https://github.com/dellanio/solanomusic/actions/runs/52283291614) · commit [82d9cde7](https://github.com/dellanio/solanomusic/commit/82d9cde71deafe5ebc84e774179c7f0e784d0a08) · [PR #16](https://github.com/dellanio/solanomusic/pull/16)
- **Pendências** — Audição em equipamento físico e aprovação musical dos timbres pendentes.
- **Próxima ação** — Repetir em notebook e telefone de referência.

## 43 · Isolar a leitura

**EM VALIDAÇÃO** · Dependências 06

- **Aceite** — Testar arquivo válido, contêiner acima da cota e manifesto inválido. Válido chega ao leitor. Excesso devolve 413 e estrutura inválida 422, sem criar obra.
- **Testes** — tests/workers/import/limits e tests/web/import-integrity.browser
- **Resultado** — Limites de tamanho e expansão, estrutura e manifesto, cancelamento e resposta 413/422. Cinco controles de cota e o fluxo local no navegador passaram.
- **Evidências, commit e PR** — [Registro](integridade-importacao.md) · [CI 52280440855](https://github.com/dellanio/solanomusic/actions/runs/52280440855) · commit [f17bd304](https://github.com/dellanio/solanomusic/commit/f17bd30452b469ae3320b27f19b9c21e2e5404f0) · [PR #15](https://github.com/dellanio/solanomusic/pull/15)
- **Pendências** — Confirmar o isolamento na infraestrutura de destino e em dispositivos físicos.
- **Próxima ação** — Repetir as cotas no ambiente do piloto.

## 44 · Avaliar .enc

**BLOQUEADA** · Dependências 43

- **Aceite** — Comparar controles com letra, articulação e quiáltera aninhada. Documentar perdas e licenças. Sem referência ou com perda oculta, manter leitura direta desativada.
- **Testes** — tools/qa/legacy.test.ts e comparação das fontes dos conversores
- **Resultado** — O controle acusa letra e articulação ausentes mesmo com o mesmo número de notas. Estudo documentado. Leitura direta desativada.
- **Evidências, commit e PR** — [Registro](../research/enc.md) · [CI 52235054781](https://github.com/dellanio/solanomusic/actions/runs/52235054781) · commit [6125745b](https://github.com/dellanio/solanomusic/commit/6125745b55b1ab0fbd6f53f6474b12c0c84bb0ea) · [PR #4](https://github.com/dellanio/solanomusic/pull/4)
- **Pendências** — Sem originais autorizados nem referências independentes da mesma versão. 0/20 por versão.
- **Próxima ação** — Obter acervo autorizado em área privada, revisar os resultados sem anunciar suporte.

## 45 · Avaliar .musx

**BLOQUEADA** · Dependências 43

- **Aceite** — Comparar Denigma e referência com eventos em 200, 201 e no final. Registrar contagens e vozes por parte. Habilitar só combinações que cumprirem a prova de integridade.
- **Testes** — tools/qa/legacy.test.ts e comparação das fontes dos conversores
- **Resultado** — A comparação por pauta isolou os três erros de controle em 200, 201 e 207. Estudo documentado. Leitura direta desativada.
- **Evidências, commit e PR** — [Registro](../research/musx.md) · [CI 52235054781](https://github.com/dellanio/solanomusic/actions/runs/52235054781) · commit [607fa22e](https://github.com/dellanio/solanomusic/commit/607fa22e26627b72f5566a382365b653d9a82278) · [PR #4](https://github.com/dellanio/solanomusic/pull/4)
- **Pendências** — Sem originais autorizados nem referências independentes da mesma versão. 0/20 por versão.
- **Próxima ação** — Obter acervo autorizado em área privada, revisar os resultados sem anunciar suporte.

## 46 · Ler MusicXML e MXL

**EM VALIDAÇÃO** · Dependências 17 43

- **Aceite** — Abrir ornamento antes de tercina em XML e MXL equivalentes. Mesma sequência e próximo compasso intacto. Falha estrutural bloqueia criação normal. I09.
- **Testes** — I09, 211 testes focados de importação e MusicXML. XSD 3.1 e 4.0, partwise e timewise, empacotamento MXL.
- **Resultado** — Ornamento e tercina em arquivos equivalentes preservam a barra seguinte. Quando o vínculo gráfico é ambíguo, a prévia avisa e conserva o som. Golpe sem destino sonoro retorna 422. Atributos separados respeitam a transposição. Nove entradas adicionais e suas reexportações 4.0 passaram nos esquemas. Recuos e saltos usam o destino sonoro declarado.
- **Evidências, commit e PR** — [Registro](musicxml-integridade.md) · [CI 52299885045](https://github.com/dellanio/solanomusic/actions/runs/52299885045) · commit [0d582c2b](https://github.com/dellanio/solanomusic/commit/0d582c2bbb72f5777b11f3e4e24483775afd4bda) · [PR #27](https://github.com/dellanio/solanomusic/pull/27)
- **Pendências** — Esquemas complementares conferidos localmente. Arquivos legados de usuários ainda requerem conferência consentida.
- **Próxima ação** — Testar variantes de transposição, TAB e andamentos e conferir amostras autorizadas em outros leitores.

## 47 · Relatar ausências

**EM VALIDAÇÃO** · Dependências 18 19 46

- **Aceite** — Comparar XML sem cifras com e sem referência externa. Exibir contagem zero. Só declarar perda confirmada quando o dado anterior for verificável. Manter original.
- **Testes** — Comparação por compasso e parte, referência adicional, prévia de som, mapa, navegação em listas extensas e cancelamento no Chromium.
- **Resultado** — O relatório distingue a ausência de valor da perda demonstrável. Um evento depois de 128 avisos continua navegável. A audição do compasso para ao fechar e o foco retorna.
- **Evidências, commit e PR** — [Registro](integridade-importacao.md) · [CI 52297283231](https://github.com/dellanio/solanomusic/actions/runs/52297283231) · commit [9a312677](https://github.com/dellanio/solanomusic/commit/9a3126777b97a045012beb3edb590deb6c375285) · [PR #22](https://github.com/dellanio/solanomusic/pull/22)
- **Pendências** — Comparar automaticamente todos os recursos de outros editores permanece fora do alcance das verificações.
- **Próxima ação** — Conferir as contagens com originais autorizados e músico revisor.

## 48 · Importar MIDI

**EM VALIDAÇÃO** · Dependências 40 43

- **Aceite** — Importar tipos 0 e 1 com pulso regular e tercinas. Mostrar faixas, canais e alternativas de quantização. Cancelar não cria projeto.
- **Testes** — MIDI 0 e 1, cinco grades, divisão em mãos, mapa por golpe, escolha de canais e cancelamento.
- **Resultado** — Comparação das quantizações e das mãos antes de criar uma cópia, com acesso em 360 px. O cancelamento mantém a partitura.
- **Evidências, commit e PR** — [Registro](integridade-importacao.md) · [CI 52297283231](https://github.com/dellanio/solanomusic/actions/runs/52297283231) · commit [9a312677](https://github.com/dellanio/solanomusic/commit/9a3126777b97a045012beb3edb590deb6c375285) · [PR #22](https://github.com/dellanio/solanomusic/pull/22)
- **Pendências** — Um MIDI de execução não informa a paginação e a grafia original. Faltam arquivos reais do piloto.
- **Próxima ação** — Validar os atalhos e a escolha de grade com músicos do piloto.

## 49 · Gerar MusicXML

**EM VALIDAÇÃO** · Dependências 37 38 46

- **Aceite** — Reimportar arquivo com duas vozes, TAB e percussão. Comparar eventos e âncoras. Sinalizar recursos não portáveis. Folha gera um arquivo por bloco.
- **Testes** — 40 casos adicionais de leitura e retorno. 11 controles em XML e MXL com XSD, MEI e Verovio, nove reexportações no esquema.
- **Resultado** — Distingue a posição impressa e a de execução. Em vez de estender automaticamente a rampa de andamento, preserva o limite verificável. Avisa quando faltar a descrição original da TAB.
- **Evidências, commit e PR** — [Registro](musicxml-integridade.md) · [CI 52299885045](https://github.com/dellanio/solanomusic/actions/runs/52299885045) · commit [0d582c2b](https://github.com/dellanio/solanomusic/commit/0d582c2bbb72f5777b11f3e4e24483775afd4bda) · [PR #27](https://github.com/dellanio/solanomusic/pull/27)
- **Pendências** — Verovio 6.5.0 toca 48/52/55 em uma TAB cuja execução de referência é 62/66/69. Uma curva de 7,433 s dura 8,000 s no leitor. Os dois avisos são explícitos.
- **Próxima ação** — Conferir a volta em outros editores com o acervo autorizado. Manter os avisos de TAB e andamentos.

## 50 · Vincular parte e grade

**EM VALIDAÇÃO** · Dependências 06 07 36

- **Aceite** — Editar nota na parte e depois mover uma quebra de página. A nota muda na grade. A quebra fica só na parte. Restaurar layout preserva a correção. M06.
- **Testes** — 31 controles direcionados, testes de layout, grade de estudo e alertas no navegador, prova de PDF no Poppler.
- **Resultado** — Leitura contínua sem alterar o arquivo, grade de estudo por instrumento, pausas longas com duas mãos e quebras, alinhamento e exceções para posição, direção e visibilidade. A grade de estudo imprimiu piano e clarinete sem excluir a flauta da edição.
- **Evidências, commit e PR** — [Registro](diagramacao.md) · [CI 52301077319](https://github.com/dellanio/solanomusic/actions/runs/52301077319) · commit [c9ff1c94](https://github.com/dellanio/solanomusic/commit/c9ff1c94fcb67d27d36e96ea3f5711a18aaeacb9) · [PR #23](https://github.com/dellanio/solanomusic/pull/23)
- **Pendências** — As posições cobrem as indicações individuais suportadas. Formas de múltiplas notas exigem revisão visual.
- **Próxima ação** — Combinar com a prova de grade e partes I06 e revisar em papel.

## 51 · Fixar a revisão da fila

**EM VALIDAÇÃO** · Dependências 23 24

- **Aceite** — Solicitar r18, editar para r19 e cancelar outro pedido. Aceitar com 202. Entregar r18. Cancelamento bloqueia publicação tardia e acesso por outro UID. I05.
- **Testes** — Operação da fila, 20 rotas de API, duas instâncias e dois processos Node, emulador Firestore e cliente
- **Resultado** — A revisão fica fixa. Cancelamento entre processos, devolução de vaga, retomada limitada e nova autorização antes de entregar. 13 casos da operação passaram. Na coleta não sobraram documentos temporários das três escalas.
- **Evidências, commit e PR** — [Registro](fila-operacao.md) · [CI 52295282616](https://github.com/dellanio/solanomusic/actions/runs/52295282616) · commit [5ef4ea44](https://github.com/dellanio/solanomusic/commit/5ef4ea44b1e4c391ce4f6cab277ffbeef248404d) · [PR #20](https://github.com/dellanio/solanomusic/pull/20)
- **Pendências** — Os processos de teste usaram emuladores. A varredura exige CPU disponível e um processo ativo. O prazo da reserva e a parada física dos processos devem ser revistos no ambiente contratado.
- **Próxima ação** — Repetir desligamento, expiração e retomada no serviço de homologação.

## 52 · Gerar PDF

**EM VALIDAÇÃO** · Dependências 21 50 51

- **Aceite** — Abrir grade, folha e parte transposta em dois leitores. Contagem e quebras iguais à prova. Sem ferramentas impressas, fontes ausentes ou sobreposição de letra. I06.
- **Testes** — 31 controles direcionados, testes de layout, grade de estudo e alertas no navegador, prova de PDF no Poppler.
- **Resultado** — Grade A4, quatro exercícios em uma folha de flauta, clarinete em Carta paisagem e cópias do ZIP. Desvio vertical máximo reduziu de 64,3942 para 0,3051 pt. 48 cabeças, 96 palavras e 318 letras conferidas. O salto de U+1F9ED abriu o tempo 2 do compasso 5 do clarinete. Texto cortado é bloqueado também no download direto. A sobreposição automática de 6 px foi eliminada. O aviso de colisão manual manteve o número impresso. O PDF conserva a escala da sílaba. Consulte também impressao-i06.md.
- **Evidências, commit e PR** — [Registro](diagramacao.md) · [CI 52301077319](https://github.com/dellanio/solanomusic/actions/runs/52301077319) · commit [c9ff1c94](https://github.com/dellanio/solanomusic/commit/c9ff1c94fcb67d27d36e96ea3f5711a18aaeacb9) · [PR #23](https://github.com/dellanio/solanomusic/pull/23)
- **Pendências** — As verificações geométricas não abrangem todos os arcos, cruzamentos e efeitos do repertório profissional. Faltam interpretação e papel físicos.
- **Próxima ação** — Conferir as páginas de I06, as viradas e a legibilidade no papel.

## 53 · Gerar MIDI

**EM VALIDAÇÃO** · Dependências 38 40 51

- **Aceite** — Ler tipo 1 em Mido e em duas estações de áudio. 960 pulsos por semínima na base, canal 10 para percussão GM, alturas reais e nenhum ataque sem fim. I08.
- **Testes** — I08 nos projetos nativos do LMMS 1.2.2 e Rosegarden 22.12.1, Mido e Java Sound. I08, geração de MIDI, leitura Java Sound e transferência de ZIP com e sem autorização.
- **Resultado** — As duas vistas têm os mesmos bytes. 35/35 pares de ataque e fim, 5 andamentos e 2 fórmulas preservados nas estações. Canal 10 presente no MIDI e confirmado no Rosegarden. O arquivo tem 960 pulsos por semínima. No trecho com 15 vozes melódicas, 396 bytes idênticos à base. Com 16 vozes, dois arquivos sincronizados com 960 PPQ, 19.200 pulsos e cinco eventos de andamento. 83 pares completos e cinco golpes no canal 10.
- **Evidências, commit e PR** — [Registro](midi-grupos.md) · [CI 52303866123](https://github.com/dellanio/solanomusic/actions/runs/52303866123) · commit [13aa7e34](https://github.com/dellanio/solanomusic/commit/13aa7e341d4a423a8a5313bb47870d4caa3e4239) · [PR #31](https://github.com/dellanio/solanomusic/pull/31)
- **Pendências** — Ambos os leitores dividem o piano. LMMS usa o banco de bateria 128 sem comprovar canal de origem e mantém o último programa de clarinete. A troca de programa no Rosegarden exige prova. Os dois conjuntos precisam ser alinhados na estação, usando portas independentes. Drive simulado.
- **Próxima ação** — Validar a troca de instrumento na escuta e comunicar ao músico as limitações por versão. Conferir o pacote no ensaio com duas estações e o provedor autorizado.

## 54 · Sintetizar áudio

**EM VALIDAÇÃO** · Dependências 40 42 51

- **Aceite** — Gerar PCM com solo local e perfil de exportação completo. Ouvir as seis partes. Sinalizar amostra ausente antes da entrega. Respeitar cauda e fim do trecho. I07.
- **Testes** — tests/workers/audio/ensemble, tests/web/mixer.browser e SM_ENSAIO e diagnóstico de timbre por trecho.
- **Resultado** — I07 e I10 verificaram presença na saída PCM e MP3. A prévia bloqueia o coral sem timbre. Com substituição por cordas, o quinto intervalo alcançou 0,083088 e as pausas ficaram em zero. Um perfil sem timbre com pausas em todas as pautas selecionadas não bloqueia o MP3. O diagnóstico e o bloqueio voltam quando há nota.
- **Evidências, commit e PR** — [Registro](ensaio.md) · [CI 52299233900](https://github.com/dellanio/solanomusic/actions/runs/52299233900) · commit [f274b7bd](https://github.com/dellanio/solanomusic/commit/f274b7bdcc75ac2a5e823eedd8441eef115796e9) · [PR #24](https://github.com/dellanio/solanomusic/pull/24)
- **Pendências** — A síntese é aproximada. Picos confirmam sinal, sem medir a fidelidade do som aos instrumentos.
- **Próxima ação** — Coletar avaliação de escuta com o conjunto do piloto.

## 55 · Codificar MP3

**EM VALIDAÇÃO** · Dependências 54

- **Aceite** — Decodificar trecho de referência de três minutos. Estéreo a 44,1 kHz e 192 kbit/s. Sem corte ou saturação. Conferir duração com tolerância de 100 ms após compensação.
- **Testes** — tools/qa/mp3-clicks.ts, FFmpeg e testes de MP3 local, estimativa, fila e contratos.
- **Resultado** — A decodificação de quatro controles confirmou as escolhas independentes de metrônomo e contagem. Sem contagem 2,298776 s e com contagem 4,284082 s no exemplo. MP3 em estéreo a 44,1 kHz e 192 kbit/s. Para 30 ensaios de três minutos, consulte audio.md e SM-59.
- **Evidências, commit e PR** — [Registro](ensaio.md) · [CI 52299233900](https://github.com/dellanio/solanomusic/actions/runs/52299233900) · commit [f274b7bd](https://github.com/dellanio/solanomusic/commit/f274b7bdcc75ac2a5e823eedd8441eef115796e9) · [PR #24](https://github.com/dellanio/solanomusic/pull/24)
- **Pendências** — Faltam escuta física das gravações e custos de serviço gerenciado.
- **Próxima ação** — Confirmar os tempos e a qualidade percebida em aparelhos do piloto.

## 56 · Entregar por destino

**EM VALIDAÇÃO** · Dependências 31 49 52 53 55

- **Aceite** — Escolher PDF, MIDI ou MP3 e expirar o acesso ao Drive. Oferecer download da mesma revisão. Reautorizar sem renderizar de novo. Nome inclui escopo e revisão. I04.
- **Testes** — I04 em tests/integration/continuity.browser e testes associados com Auth/Firestore locais e Drive em memória
- **Resultado** — O MIDI baixado e a cópia reautorizada no Drive usaram os mesmos bytes da revisão 1 após a edição da 2. A repetição não criou outra tarefa.
- **Evidências, commit e PR** — [Registro](continuidade-de-conta.md) · [CI 52291611980](https://github.com/dellanio/solanomusic/actions/runs/52291611980) · commit [439b1b0f](https://github.com/dellanio/solanomusic/commit/439b1b0f13f606256fc36daed3611ae067f90b10) · [PR #17](https://github.com/dellanio/solanomusic/pull/17)
- **Pendências** — Faltam contas Google do piloto, domínios e Drive autorizados e dispositivos reais.
- **Próxima ação** — Repetir I04 no ambiente de homologação, com dados de teste e consentimento.

## 57 · Conferir interfaces

**EM VALIDAÇÃO** · Dependências 12 13 14 15 39 47 48 56

- **Aceite** — Usar leitor de tela, teclado e um único toque sem arrastar. Concluir os cinco fluxos com foco visível, rótulos em português e zoom de 200%. Registrar exceções.
- **Testes** — Teclado e toque em orientações distintas, 25 estados axe, folha, adaptação e MIDI a 200%. Foco musical, mãos do piano e pulso no Chromium.
- **Resultado** — Enter lê a voz de origem na pauta cruzada. O foco acompanha setas, rotação, abas da paleta e extremos do inspetor. Pausa, frações de tempo e nomes extensos continuam identificáveis. Passaram 126 testes no navegador.
- **Evidências, commit e PR** — [Registro](foco-musical.md) · [CI 52310974946](https://github.com/dellanio/solanomusic/actions/runs/52310974946) · commit [82220378](https://github.com/dellanio/solanomusic/commit/82220378114b92efd6c1af9ef69d6bdfedcdb689) · [PR #29](https://github.com/dellanio/solanomusic/pull/29)
- **Pendências** — Faltam leitores de tela, aparelhos físicos e a conferência manual do contraste. Fluxos de troca de parte e importação têm pendências de foco.
- **Próxima ação** — Verificar o percurso completo com NVDA, VoiceOver e TalkBack, inclusive foco após corrigir um alerta de impressão.

## 58 · Medir resposta

**EM VALIDAÇÃO** · Dependências 35 41 56

- **Aceite** — Repetir a obra média 30 vezes por configuração. p95 de abertura até 4 s no notebook e 7 s no telefone. Nota visível em até 100 e 150 ms.
- **Testes** — tests/web/repintura.browser.test.ts e tools/qa/performance.ts, 30 vezes por condição e largura em execuções completas
- **Resultado** — No dueto, passar ao tempo seguinte na flauta e voltar deixou de alterar quatro vezes o clarinete. Zero alterações alheias nas duas larguras. Na obra média no CI, máximos entre p95 de 874,5 ms para abrir, 65,2 ms para inserir e 26,2 ms para gravar. Um ensaio local anterior teve p95 de 144 ms na recarga a 1440 px.
- **Evidências, commit e PR** — [Registro](resposta-pauta.md) · [CI 52308896977](https://github.com/dellanio/solanomusic/actions/runs/52308896977) · commit [0f264a0e](https://github.com/dellanio/solanomusic/commit/0f264a0e780d0e6fd8f0c4ce142ce12717c5173e) · [PR #35](https://github.com/dellanio/solanomusic/pull/35)
- **Pendências** — As larguras em Chromium no executor não representam equipamentos físicos. A série local de 360 px com 24 pares foi excluída.
- **Próxima ação** — Repetir a matriz de 30 tentativas no notebook e telefone de referência com a versão integrada e rede controlada.

## 59 · Medir áudio e custo

**EM VALIDAÇÃO** · Dependências 55 58

- **Aceite** — Tocar por cinco minutos. Medir 30 renderizações de três minutos. Sem cortes audíveis no modo leve. MP3 em até 90 s no p95 fora da fila. Anotar custo por minuto.
- **Testes** — tools/qa/audio-service.sh, tests/workers/audio, FFmpeg, medição de processo e 13 controles no LibreOffice. Medição local de volume das três escalas e testes de controle, além da prova de áudio de audio.md
- **Resultado** — 30 MP3 de três minutos com 6 partes em Docker offline com 1 vCPU e 2 GiB. Serviço p50 de 11,611 s e p95 de 12,172 s. Fila local p95 de 0,163 ms. CPU de 3,843 s por minuto de música e máximo de 288,031 MiB de RSS. Planilha recalculável. A soma das duas revisões de cada controle foi 121.410, 1.696.012 e 5.383.429 bytes. Três repetições idênticas. Nenhuma cópia temporária permaneceu após expiração. Confira também fila-operacao.md, PR #20.
- **Evidências, commit e PR** — [Registro](audio.md) · [CI 52276892453](https://github.com/dellanio/solanomusic/actions/runs/52276892453) · commit [3a8a5d4d](https://github.com/dellanio/solanomusic/commit/3a8a5d4d1cdbe37663161f6817b9122a939cd41e) · [PR #12](https://github.com/dellanio/solanomusic/pull/12)
- **Pendências** — Tarifas e fatura do serviço gerenciado indisponíveis. A fila local usa dados de referência em memória. Não houve escuta humana em equipamento físico. Medição local. Tarifas não aplicadas, índices, tráfego e infraestrutura externos pendentes.
- **Próxima ação** — Aplicar tarifas verificadas do ambiente contratado, validar armazenamento e confirmar escuta contínua com músico.

## 60 · Auditar a recuperação

**EM VALIDAÇÃO** · Dependências 26 27 28 32 33 34 35

- **Aceite** — Aplicar I01 a I05 e I11 com rede instável e contas distintas. Os seis casos passam sem perda, exposição ou duplicação. Restaurar um backup em ambiente isolado.
- **Testes** — npm run test:emulators e tools/qa/recuperacao.mjs com dois pares de emuladores, tests/api/jobs/replica.test.ts e I01 a I05, I11
- **Resultado** — A origem e o destino conferiram duas contas com os mesmos números. r1, r3 e r4 vieram juntas, r2 permaneceu ausente e recuperar r3 criou r5 uma vez. Trocar os lotes íntegros ou interromper a gravação não publicou a seleção. As entregas corrompidas foram descartadas sem reativar cópias vencidas ou canceladas.
- **Evidências, commit e PR** — [Registro](recuperacao-operacional.md) · [CI 52308911733](https://github.com/dellanio/solanomusic/actions/runs/52308911733) · commit [3f2014e8](https://github.com/dellanio/solanomusic/commit/3f2014e845a4cbd0c72b72bbf1c3d94716e02b77) · [PR #34](https://github.com/dellanio/solanomusic/pull/34)
- **Pendências** — São contas sintéticas. Não há comprovação de retenção, perda máxima de dados ou prazo de restauração da infraestrutura. OAuth, Drive de homologação e aparelhos reais pendentes.
- **Próxima ação** — Repetir a recuperação com cópias autorizadas em homologação, fixar a referência por titular antes de transferir e medir perda de dados e prazo real.

## 61 · Verificar direitos

**EM VALIDAÇÃO** · Dependências 36 44 45 55

- **Aceite** — Associar código, fontes, timbres e conversores às respectivas licenças. Nenhum ativo sem autorização na distribuição. Remover leitor ou amostra pendente e testar o substituto.
- **Testes** — tools/qa/pdf-fonts.test, licenses.test, tests/web/licenses.browser, reconstrução de fontes, Docker e leituras de PDF
- **Resultado** — LAME recompilado byte a byte. O pacote de análise de fontes com manifesto divergente ficou restrito à compilação. O Docker de produção não o inclui. Os dois leitores mantiveram texto e imagem da página de controle em 144 dpi e os avisos abriram offline.
- **Evidências, commit e PR** — [Registro](fontkit.md) · [CI 52274236725](https://github.com/dellanio/solanomusic/actions/runs/52274236725) · commit [71b0fa17](https://github.com/dellanio/solanomusic/commit/71b0fa178f53984c08d64da05253c66815f75512) · [PR #9](https://github.com/dellanio/solanomusic/pull/9)
- **Pendências** — Revisão de distribuição e atribuição de terceiros pelos responsáveis. A ferramenta usada em desenvolvimento ainda tem divergência de metadados na publicação.
- **Próxima ação** — Repetir a auditoria dos HTMLs, vetores e imagem na compilação integrada e confirmar os termos antes de distribuir.

## 62 · Conduzir piloto docente

**BLOQUEADA** · Dependências 01 57 60

- **Aceite** — Comparar o processo anterior com a folha de aula e a entrega. Pelo menos 3 de 4 docentes reduzem o tempo. Pelo menos 10 de 12 músicos concluem criar, editar e exportar sem ajuda.
- **Testes** — Roteiro de tarefas pareadas e cálculo privado em tools/qa/piloto.ts
- **Resultado** — 0 de 12 participantes. Nenhuma entrevista ou medição de uso humano realizada.
- **Evidências, commit e PR** — [Registro](../research/piloto.md) · commit [bfce3c6f](https://github.com/dellanio/solanomusic/commit/bfce3c6f9001b01d70d0ebdddb2af91d2f88da67) · [PR #5](https://github.com/dellanio/solanomusic/pull/5)
- **Pendências** — Participantes voluntários e consentimento. SM-01 pendente, homologação de dispositivos e de conta em aberto.
- **Próxima ação** — Recrutar separadamente quatro iniciantes, quatro professores e quatro arranjadores após fechar condições de acesso.

## 63 · Revisar o lançamento

**EM EXECUÇÃO** · Dependências 57 58 59 60 61 62

- **Aceite** — Consolidar os 22 testes e as metas por plataforma. Registrar aprovação ou bloqueio por fluxo, responsável e nova prova. Toda pendência crítica impede o lançamento.
- **Testes** — tools/qa/progresso.test.ts e análise das evidências de CI
- **Resultado** — Piloto bloqueado. Registrados critérios de reabertura por fluxo e responsabilidades. Verificação automática cobre ordem, aceite e vínculos das 63 tarefas.
- **Evidências, commit e PR** — [Registro](decisao.md) · commit [4105602d](https://github.com/dellanio/solanomusic/commit/4105602dba0f8524a09b77eb2a937c7a266e9d40) · [PR #5](https://github.com/dellanio/solanomusic/pull/5)
- **Pendências** — Critérios externos e testes de integração ainda em aberto.
- **Próxima ação** — Consolidar M01–M11 e I01–I11 na revisão mais recente e rever impedimentos.
