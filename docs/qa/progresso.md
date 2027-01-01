# SolanoMusic · Progresso das 64 tarefas

[Plano aprovado](../solanomusic-plano.md) · [Especificação](../solanomusic-especificacao.pdf) · [Regressões](../solanomusic-plano.md#anexo--regressões-obrigatórias)

BLOQUEADA 4 · CONCLUÍDA 44 · EM VALIDAÇÃO 16

[Plano de fechamento das 20 tarefas em aberto](fechamento.md) · [Decisão vigente](decisao.md)

**31 de dezembro de 2026 · Prévia 0.6.0-alpha.1** · [Integração no PR #41](https://github.com/dellanio/solanomusic/pull/41) · [22 regressões e medições](integracao-p0.md) · [Decisão do piloto](decisao.md) · [Intercâmbio e acessibilidade no PR #53](https://github.com/dellanio/solanomusic/pull/53) · [Retomada no PR #54](https://github.com/dellanio/solanomusic/pull/54) · [Remontagem no PR #55](https://github.com/dellanio/solanomusic/pull/55) · [Bandeja no PR #56](https://github.com/dellanio/solanomusic/pull/56) · [Grade e ensaio integrado](grade-integrada.md)

CONCLUÍDA indica que o caso descrito no aceite técnico tem evidência reproduzível ou, em SM-63, que a decisão foi registrada. EM VALIDAÇÃO reserva o aceite que exige nova prova. BLOQUEADA depende de participantes ou acervo autorizado. As pendências indicam também limites para aplicação em ambiente real. Os ensaios de navegador, Drive de controle e emuladores não certificam dispositivos ou serviços externos.

Cada linha preserva a entrega de origem e aponta verificações complementares quando disponíveis. Para retomar, confira a ponta da main e o Actions correspondente. Reabra a tarefa se o teste regredir. A integração do código mantém a distribuição e o piloto suspensos.

**1 de janeiro de 2027 · Studio 2 em validação técnica** — [Guia de transcrição](../../studio/README.md) · [Medições em três estudos](../../studio/ESTUDO.md). A integração acrescenta o layout de painéis, a transcrição no navegador e a revisão no editor. A separação via Demucs exige servidor local. A avaliação com pessoas continua adiada. Esta frente adicional preserva a contagem das 64 tarefas de origem.

[Fontes, MP3 e persistência](verificacao-84.md) · [Rodada anterior](evidencias-finais.md) · [Matriz das dez fases](execucao-autonoma.md) · [Pendências externas](pendencias-externas.md) · [Guia da prévia](../entrega.md)

A SM-64 amplia a especificação 2.0. Entrevistas, piloto e ensaios com pessoas ficam adiados por decisão de produto. As tarefas SM-01 e SM-62 continuam bloqueadas e não foram contabilizadas como aprovadas.

## 01 · Entrevistar os três perfis

**BLOQUEADA** · Dependências —

- **Aceite** — Comparar a última tarefa real de 4 pessoas por perfil. Guardar 12 relatos anonimizados. Só manter a hipótese docente com uso semanal em pelo menos 3 de 4.
- **Testes** — Roteiro de pesquisa
- **Resultado** — 0/12 entrevistas. Exigir quatro pessoas de cada perfil e uso semanal por pelo menos três dos quatro docentes.
- **Evidências, commit e PR** — [Registro](../research/segmentos.md) · commit [d93ea4a2](https://github.com/dellanio/solanomusic/commit/d93ea4a2dd9d025a9faafdea7a91f5afbd0ae03b) · [PR #1](https://github.com/dellanio/solanomusic/pull/1)
- **Pendências** — Participantes com consentimento.
- **Próxima ação** — Em rodada futura, recrutar 4 pessoas por recorte, obter consentimento e anonimizar.

## 02 · Somar durações exatas

**CONCLUÍDA** · Dependências —

- **Aceite** — Somar três valores 1/12 e rejeitar 1/0. Resultado reduzido a 1/4. Denominador zero produz erro antes da gravação.
- **Testes** — npm run check e tests/core
- **Resultado** — Três parcelas de 1/12 somam 1/4 no núcleo. O denominador zero é recusado antes da gravação.
- **Evidências, commit e PR** — [Registro](fase-1.md) · [CI 52237802997](https://github.com/dellanio/solanomusic/actions/runs/52237802997) · commit [d93ea4a2](https://github.com/dellanio/solanomusic/commit/d93ea4a2dd9d025a9faafdea7a91f5afbd0ae03b) · [PR #1](https://github.com/dellanio/solanomusic/pull/1)
- **Pendências** — Nenhuma no caso automatizado. Manter o teste a cada mudança do núcleo.
- **Próxima ação** — Manter no conjunto de regressões em cada revisão.

## 03 · Inserir no tempo 3

**CONCLUÍDA** · Dependências 02

- **Aceite** — Em 4/4 vazio, inserir 1/4 no início 1/2 da voz 2. Pausas 1/2 e 1/4 cercam a nota. A voz 1 permanece intacta. M01 e M03.
- **Testes** — npm run check e tests/core e M01 no Chromium com conferência do arquivo
- **Resultado** — M01 e M03 mantiveram a voz 1 e a duração de 4/4. A nota da voz 2 começou em 1/2 entre pausas de 1/2 e 1/4.
- **Evidências, commit e PR** — [Registro](musicais.md) · [CI 52288968172](https://github.com/dellanio/solanomusic/actions/runs/52288968172) · commit [5b4870d3](https://github.com/dellanio/solanomusic/commit/5b4870d332f055d9b9e2aa3215d3e71313a87cd2) · [PR #19](https://github.com/dellanio/solanomusic/pull/19)
- **Pendências** — Nenhuma no caso automatizado. Manter o teste a cada mudança do núcleo.
- **Próxima ação** — Manter no conjunto de regressões em cada revisão.

## 04 · Desfazer um comando

**CONCLUÍDA** · Dependências 03

- **Aceite** — Inserir um evento, desfazer e refazer. O estado inicial é recuperado. Refazer preserva ID e produz um único ataque.
- **Testes** — npm run check e tests/core
- **Resultado** — Desfazer restaura o estado anterior e refazer recupera o identificador original sem duplicar o ataque.
- **Evidências, commit e PR** — [Registro](fase-1.md) · [CI 52237802997](https://github.com/dellanio/solanomusic/actions/runs/52237802997) · commit [d93ea4a2](https://github.com/dellanio/solanomusic/commit/d93ea4a2dd9d025a9faafdea7a91f5afbd0ae03b) · [PR #1](https://github.com/dellanio/solanomusic/pull/1)
- **Pendências** — Nenhuma no caso automatizado. Manter o teste a cada mudança do núcleo.
- **Próxima ação** — Manter no conjunto de regressões em cada revisão.

## 05 · Alternar a vista

**CONCLUÍDA** · Dependências 03

- **Aceite** — Exibir Dó4 real no clarinete em Si bemol. Mostrar Ré4 escrito. Alternar duas vezes conserva MIDI 60 e a revisão. M08.
- **Testes** — M08, M10, transposição, região e operações de compasso no núcleo e Chromium. 73 casos dirigidos do núcleo e 24 no navegador.
- **Resultado** — M08 confirmou Ré4 escrito e Dó4 real no clarinete em Si bemol. Duas alternâncias preservaram MIDI 60 e a revisão.
- **Evidências, commit e PR** — [Registro](regioes.md) · [CI 52301571745](https://github.com/dellanio/solanomusic/actions/runs/52301571745) · commit [c600f8f2](https://github.com/dellanio/solanomusic/commit/c600f8f2b607ab39d1f467888d8eca2ae7207d0c) · [PR #28](https://github.com/dellanio/solanomusic/pull/28)
- **Pendências** — Casos de controle em navegador. Falta conferir a leitura com músicos, inclusive exercícios com grafias enarmônicas menos frequentes.
- **Próxima ação** — Repetir com material autorizado e conferir leitura e desfazer em aula.

## 06 · Reabrir o projeto

**CONCLUÍDA** · Dependências 04 05

- **Aceite** — Serializar vozes e vistas. Tentar manifesto de versão futura. Restaurar IDs, eventos e quebras. Versão desconhecida preserva bytes e oferece diagnóstico.
- **Testes** — tests/core/archive, tools/qa/scale e escala em duas páginas
- **Resultado** — A reabertura mantém identificadores, vozes e quebras. Manifesto futuro preserva os bytes e gera diagnóstico. A prova de escala inclui formatos 1 e 2.
- **Evidências, commit e PR** — [Registro](desempenho.md) · [CI 52235261790](https://github.com/dellanio/solanomusic/actions/runs/52235261790) · commit [721f88b0](https://github.com/dellanio/solanomusic/commit/721f88b0c58a05b0a11b895439dbf45aa314a309) · [PR #4](https://github.com/dellanio/solanomusic/pull/4)
- **Pendências** — A obra grande exige leitor de formato 2. Confirmação em outro aparelho físico.
- **Próxima ação** — Repetir com um projeto do piloto autorizado.

## 07 · Escolher o desenho

**CONCLUÍDA** · Dependências 05

- **Aceite** — Desenhar piano, clarinete, letra e percussão no mesmo trecho. Registrar custo e divergências. Cada cabeça visível é localizada pelo evento certo nos dois níveis de zoom.
- **Testes** — test:layout, test:reference, editor.browser, cross-staff.browser e tools/qa/pdf.py · reference-bundle.test e reference.browser em duas execuções consecutivas
- **Resultado** — O controle F02 mede VexFlow e OSMD em duas larguras e dois níveis de zoom, com os seis alvos identificados. A equivalência se restringe à amostra. A referência OSMD teve recuperação de falha transitória e leitura local com SHA-256 conferido.
- **Evidências, commit e PR** — [Registro](aula.md) · [CI 52274312084](https://github.com/dellanio/solanomusic/actions/runs/52274312084) · commit [7740f763](https://github.com/dellanio/solanomusic/commit/7740f763886f0acbd7d105320505dca36e831b7d) · [PR #8](https://github.com/dellanio/solanomusic/pull/8) · [Grade e ensaio integrado](grade-integrada.md) · [51d00949](https://github.com/dellanio/solanomusic/commit/51d009496877eb119e35b5ff7026b8f77d996b74) · [PR #59](https://github.com/dellanio/solanomusic/pull/59)
- **Pendências** — Amostras controladas de VexFlow e OSMD, sem certificação para todos os agrupamentos.
- **Próxima ação** — Verificar as grades densas e os custos de abertura no equipamento alvo.

## 08 · Criar pela biblioteca

**EM VALIDAÇÃO** · Dependências 06

- **Aceite** — Usar Nova partitura com um instrumento e padrões. Gerar oito compassos em 4/4 a 96 bpm. Cursor no tempo 1. Criar a primeira nota em até 90 s no piloto.
- **Testes** — tests/web/new-score, new-score.browser e editor.browser
- **Resultado** — O editor cria oito compassos em 4/4 a 96 bpm e seleciona o primeiro tempo. Falta medir a primeira nota em até 90 segundos sem ajuda no piloto.
- **Evidências, commit e PR** — [Registro](aula.md) · [CI 52274312084](https://github.com/dellanio/solanomusic/actions/runs/52274312084) · commit [45ab4e6b](https://github.com/dellanio/solanomusic/commit/45ab4e6b66cb0fd9201a381323b004c3d1714634) · [PR #8](https://github.com/dellanio/solanomusic/pull/8)
- **Pendências** — Nenhum participante real cronometrado. O teste de navegador não mede descoberta sem ajuda.
- **Próxima ação** — Cronometrar a primeira nota dos participantes do piloto.

## 09 · Selecionar por tempo

**CONCLUÍDA** · Dependências 07 08

- **Aceite** — Clicar no tempo 3 a 100% e 200%, antes e depois de repaginar. As quatro tentativas retornam o mesmo compasso, voz e instante 1/2.
- **Testes** — tests/web/foco-musical, foco-piano e pulso-leitura no Chromium
- **Resultado** — O teste da voz 2 conferiu o terceiro tempo em 100% e 200%, antes e depois da redistribuição. As quatro seleções mantiveram o instante 1/2.
- **Evidências, commit e PR** — [Registro](foco-musical.md) · [CI 52310974946](https://github.com/dellanio/solanomusic/actions/runs/52310974946) · commit [82220378](https://github.com/dellanio/solanomusic/commit/82220378114b92efd6c1af9ef69d6bdfedcdb689) · [PR #29](https://github.com/dellanio/solanomusic/pull/29) · [foco-musical](foco-musical.md) · [d413a56e](https://github.com/dellanio/solanomusic/commit/d413a56e1fa4d7fab072d22160f0589135bce046) · [PR #41](https://github.com/dellanio/solanomusic/pull/41)
- **Pendências** — Ensaios por automação e inspeção, sem participantes ou leitor de tela físico.
- **Próxima ação** — Conferir a locução e a navegação com músicos usando teclado e toque.

## 10 · Pré-visualizar oitava

**CONCLUÍDA** · Dependências 09

- **Aceite** — Digitar Mi4, subir uma oitava e cancelar. A prévia mostra Mi5. Cancelar mantém o original e não gera revisão. Confirmar insere uma nota.
- **Testes** — preview-placement.browser, drag-pitch.browser e writing-keys.browser
- **Resultado** — Mi4 passa para Mi5 na prévia. Cancelar preserva a revisão e confirmar insere uma única nota.
- **Evidências, commit e PR** — [Registro](gestos.md) · [CI 52292741343](https://github.com/dellanio/solanomusic/actions/runs/52292741343) · commit [53e99885](https://github.com/dellanio/solanomusic/commit/53e99885709766f1034dc30390250ef54c81f5be) · [PR #13](https://github.com/dellanio/solanomusic/pull/13)
- **Pendências** — Amostras sintéticas e teclado de teste.
- **Próxima ação** — Conferir teclados ABNT2 e navegação assistiva no piloto.

## 11 · Fixar a paleta

**CONCLUÍDA** · Dependências 09

- **Aceite** — Arrastar a 24 px da borda e repetir usando só os botões. O encaixe é equivalente. Esc cancela o arraste, sem gravar comando musical.
- **Testes** — palette-viewport.browser, editor.browser e palette-dock Movimento por teclado, cancelamento ao sair e mudança de largura com foco nos controles de posição das duas paletas.
- **Resultado** — O encaixe a 24 px e os botões têm o mesmo destino. Esc cancela o arraste sem alterar a obra. As duas paletas conservam as oito abas. O menu fecha ao trocar a paleta pela bandeja e o foco vai ao alfinete. Delete e Backspace nesses controles preservam a nota.
- **Evidências, commit e PR** — [Registro](gestos.md) · [CI 52292741343](https://github.com/dellanio/solanomusic/actions/runs/52292741343) · commit [53e99885](https://github.com/dellanio/solanomusic/commit/53e99885709766f1034dc30390250ef54c81f5be) · [PR #13](https://github.com/dellanio/solanomusic/pull/13) · [Favoritos e posição](acessibilidade.md#favoritos-e-posição-das-paletas) · [919dca89](https://github.com/dellanio/solanomusic/commit/919dca897aca1953aa5d14aef75867feb3fbf262) · [PR #69](https://github.com/dellanio/solanomusic/pull/69)
- **Pendências** — Confirmar toque e legibilidade em aparelhos físicos.
- **Próxima ação** — Repetir com teclado, toque e leitor de tela no piloto.

## 12 · Recuperar a bandeja

**CONCLUÍDA** · Dependências 11

- **Aceite** — Reduzir a largura de 1024 para 360 px e restaurar. Bandeja acessível, foco preservado, seleção visível e alvos de 44 px. Posição fora do projeto.
- **Testes** — palette-viewport.browser, accessibility.browser e editor.browser · palette-viewport.browser com nove casos e acesso-rotacao.browser
- **Resultado** — A ida e volta da bandeja entre 1024 e 360 px preservou foco, seleção e posições externas à obra. Os alvos de 44 px foram medidos em retrato no Chromium. No dueto em 360 × 800 px, as nove figuras ficaram inteiras na abertura. A opção de ampliar a pauta liberou 40 px. A bandeja em paisagem acomoda as nove figuras em linha a partir de 568 px até 920 px com altura de até 600 px.
- **Evidências, commit e PR** — [Registro](gestos.md) · [CI 52292741343](https://github.com/dellanio/solanomusic/actions/runs/52292741343) · commit [53e99885](https://github.com/dellanio/solanomusic/commit/53e99885709766f1034dc30390250ef54c81f5be) · [PR #13](https://github.com/dellanio/solanomusic/pull/13) · [Bandeja e medições](bandeja-conjunto.md) · [9c798775](https://github.com/dellanio/solanomusic/commit/9c798775ec88f8c60434c8719c3644aff77671d0) · [PR #56](https://github.com/dellanio/solanomusic/pull/56) · [Rotação da bandeja](bandeja-conjunto.md#escrita-em-paisagem) · [212f8ecc](https://github.com/dellanio/solanomusic/commit/212f8ecc32a1e53bf840de4b734c12d5ff797302) · [PR #58](https://github.com/dellanio/solanomusic/pull/58)
- **Pendências** — Amostra em Chrome, dispositivo físico e tela de leitor assistivo pendentes.
- **Próxima ação** — Repetir a troca de orientação com zoom e teclado virtual no aparelho alvo.

## 13 · Aplicar acento em lote

**CONCLUÍDA** · Dependências 04 09

- **Aceite** — Marcar quatro notas por clique e por símbolo arrastado. As mesmas quatro recebem acentos. Soltar fora não altera nada. Um desfazer remove os quatro.
- **Testes** — M08, M10, transposição, região e operações de compasso no núcleo e Chromium. 73 casos dirigidos do núcleo e 24 no navegador.
- **Resultado** — Clique e arraste acentuaram as mesmas quatro notas. Soltar fora preservou a obra e um desfazer retirou os quatro acentos.
- **Evidências, commit e PR** — [Registro](regioes.md) · [CI 52301571745](https://github.com/dellanio/solanomusic/actions/runs/52301571745) · commit [c600f8f2](https://github.com/dellanio/solanomusic/commit/c600f8f2b607ab39d1f467888d8eca2ae7207d0c) · [PR #28](https://github.com/dellanio/solanomusic/pull/28)
- **Pendências** — Casos de controle em navegador. Falta conferir a leitura com músicos, inclusive exercícios com grafias enarmônicas menos frequentes.
- **Próxima ação** — Repetir com material autorizado e conferir leitura e desfazer em aula.

## 14 · Buscar um comando

**CONCLUÍDA** · Dependências 08

- **Aceite** — Buscar “anacruze” e usar um atalho durante a escrita de letra. Busca oferece Anacruse. A digitação na letra não insere nota nem aciona atalho.
- **Testes** — shortcuts, shortcuts.browser, recent.browser e editor.browser Busca com uma nota selecionada, Delete, Backspace e retorno à pauta em busca-legivel.browser.test.
- **Resultado** — A busca por “anacruze” oferece Anacruse. A escrita de letra continua protegida contra os atalhos de entrada. Delete e Backspace em resultados devolvem o foco à consulta sem trocar a nota por pausa. Retomar a digitação mantém a nota e a revisão. Esc preserva a exclusão intencional na pauta.
- **Evidências, commit e PR** — [Registro](gestos.md) · [CI 52292741343](https://github.com/dellanio/solanomusic/actions/runs/52292741343) · commit [53e99885](https://github.com/dellanio/solanomusic/commit/53e99885709766f1034dc30390250ef54c81f5be) · [PR #13](https://github.com/dellanio/solanomusic/pull/13) · [Teclado e busca](busca-legivel.md) · [77b575dd](https://github.com/dellanio/solanomusic/commit/77b575dd00d52598e0eb8dd450f53021a54bd9aa) · [546f91c3](https://github.com/dellanio/solanomusic/commit/546f91c325921236650efac21185c59f8fe67b3a) · [PR #68](https://github.com/dellanio/solanomusic/pull/68)
- **Pendências** — Aparelhos físicos e tecnologia assistiva pendentes.
- **Próxima ação** — Repetir em teclado ABNT2 com leitor de tela.

## 15 · Acrescentar anacruse

**CONCLUÍDA** · Dependências 03 04

- **Aceite** — Adicionar 1/16 a uma obra já preenchida. O primeiro compasso parcial aceita só 1/16. Seguintes e fórmula 4/4 intactos. M02.
- **Testes** — npm run check e test:web e M02 no Chromium com conferência do arquivo
- **Resultado** — M02 mostrou a anacruse de 1/16 com a fórmula impressa 4/4 e preservou as posições dos ataques dentro dos dois compassos preenchidos.
- **Evidências, commit e PR** — [Registro](musicais.md) · [CI 52288968172](https://github.com/dellanio/solanomusic/actions/runs/52288968172) · commit [5b4870d3](https://github.com/dellanio/solanomusic/commit/5b4870d332f055d9b9e2aa3215d3e71313a87cd2) · [PR #19](https://github.com/dellanio/solanomusic/pull/19)
- **Pendências** — Revisão da legibilidade em papel físico com músico.
- **Próxima ação** — Repetir o caso na versão candidata e anexar prova.

## 16 · Distinguir ligaduras

**CONCLUÍDA** · Dependências 03 04

- **Aceite** — Ligar duas notas de mesma altura de dois modos. Prolongamento gera um ataque, expressão gera dois. Remover âncora sinaliza vínculo inválido. M04.
- **Testes** — tests/core/ties, overbar e tests/web/overbar.browser e M04 no Chromium com conferência do arquivo
- **Resultado** — Em M04 o prolongamento manteve um ataque e a expressão produziu dois. A validação marca vínculos sem âncora.
- **Evidências, commit e PR** — [Registro](musicais.md) · [CI 52288968172](https://github.com/dellanio/solanomusic/actions/runs/52288968172) · commit [5b4870d3](https://github.com/dellanio/solanomusic/commit/5b4870d332f055d9b9e2aa3215d3e71313a87cd2) · [PR #19](https://github.com/dellanio/solanomusic/pull/19)
- **Pendências** — Confirmar toque e legibilidade em aparelhos físicos.
- **Próxima ação** — Repetir com teclado, toque e leitor de tela no piloto.

## 17 · Copiar uma tercina

**CONCLUÍDA** · Dependências 03 04

- **Aceite** — Copiar o segundo tempo numa voz diferente e repetir com grupo incompleto. Tercina inteira mantém 3 para 2 e duração total. Grupo cortado pede decisão. M05.
- **Testes** — tests/core/selection-region, polyphony e polyphony-expression, tests/web/region.browser e polyphony.browser e M05 no Chromium com conferência do arquivo
- **Resultado** — M05 preservou duração, altura e razão 3 para 2 no segundo tempo. O grupo parcial exigiu escolha antes da cópia.
- **Evidências, commit e PR** — [Registro](musicais.md) · [CI 52288968172](https://github.com/dellanio/solanomusic/actions/runs/52288968172) · commit [5b4870d3](https://github.com/dellanio/solanomusic/commit/5b4870d332f055d9b9e2aa3215d3e71313a87cd2) · [PR #19](https://github.com/dellanio/solanomusic/pull/19)
- **Pendências** — Revisão de legibilidade e escuta por músico ainda não realizada.
- **Próxima ação** — Comparar a distribuição de hastes e a expressão antes e depois da fusão.

## 18 · Ancorar estrofes

**CONCLUÍDA** · Dependências 09 16

- **Aceite** — Colar duas estrofes com hífen, melisma e pausas. Sílabas pulam pausas e permanecem no evento correspondente ao repaginar. M11.
- **Testes** — M11 e 19 casos dirigidos de letra, idiomas, referências, voz, exercício, quebra e comparação de arquivos.
- **Resultado** — M11 manteve duas estrofes na voz correta após repaginar, com hífens e melismas ancorados nas notas e pausas ignoradas.
- **Evidências, commit e PR** — [Registro](coro.md) · [CI 52304449690](https://github.com/dellanio/solanomusic/actions/runs/52304449690) · commit [646c0b8d](https://github.com/dellanio/solanomusic/commit/646c0b8d83a51f4b3edf4307884d2df9cdc401ad) · [PR #32](https://github.com/dellanio/solanomusic/pull/32)
- **Pendências** — Trocar o idioma de uma mesma estrofe no meio do compasso requer revisão. Uma parte editável sem as pautas de origem perde as referências. Falta leitura em ensaio.
- **Próxima ação** — Validar legibilidade em SATB denso e em papel com músicos.

## 19 · Transpor cifras

**CONCLUÍDA** · Dependências 05 09

- **Aceite** — Transpor Ré/Fá sustenido um tom acima e incluir texto livre. Mi/Sol sustenido no resultado. O texto livre fica intacto e marcado para revisão.
- **Testes** — tests/core/harmony, tests/workers/xml/chord-pitch e Verovio
- **Resultado** — Ré/Fá sustenido transposto um tom vira Mi/Sol sustenido. Texto livre permanece intacto e marcado para revisão.
- **Evidências, commit e PR** — [Registro](musicxml.md) · [CI 52274312084](https://github.com/dellanio/solanomusic/actions/runs/52274312084) · commit [d4054c5b](https://github.com/dellanio/solanomusic/commit/d4054c5b85f44572d756b64e9bdfe3ab296b79f1) · [PR #8](https://github.com/dellanio/solanomusic/pull/8) · [cordas](cordas.md) · [b9955eaa](https://github.com/dellanio/solanomusic/commit/b9955eaace847dd2ae8074f031ca151191dbbfff) · [PR #33](https://github.com/dellanio/solanomusic/pull/33) · [CI 52311234776](https://github.com/dellanio/solanomusic/actions/runs/52311234776)
- **Pendências** — Símbolos fora da análise automática exigem revisão.
- **Próxima ação** — Rever grafia, extensões e diagramas em músicos convidados.

## 20 · Criar e ordenar blocos

**CONCLUÍDA** · Dependências 04 08

- **Aceite** — Duplicar um trecho e mover o quarto para o início. IDs distintos, numeração de 1 a 4 e ordem correta. Desfazer preserva o conteúdo de todos.
- **Testes** — tests/core/exercise-sheet, tests/web/exercise-sheet.browser, tests/core/play/exercise-midi, tests/workers/audio/exercises
- **Resultado** — Duplicação e mudança do quarto bloco preservaram identificadores independentes, sequência de 1 a 4 e restauração por desfazer.
- **Evidências, commit e PR** — [Registro](aula.md) · [CI 52274312084](https://github.com/dellanio/solanomusic/actions/runs/52274312084) · commit [3df85134](https://github.com/dellanio/solanomusic/commit/3df851347fa60caf6e1a3c541b328ee1fae07da5) · [PR #8](https://github.com/dellanio/solanomusic/pull/8)
- **Pendências** — Validar a fluência de preparação da aula com professores.
- **Próxima ação** — Medir o tempo de duplicar, reorganizar e imprimir sem ajuda.

## 21 · Provar a folha A4

**CONCLUÍDA** · Dependências 07 20

- **Aceite** — Dispor quatro trechos de dois compassos. Acrescentar conteúdo que não caiba. Com margens de 15 mm e pauta de 7 mm, o caso curto cabe. No caso longo, avisar o primeiro excedente.
- **Testes** — exercise-sheet.browser, layout e leitura independente de PDF
- **Resultado** — Quatro exercícios de dois compassos cabem na folha A4 com margens de 15 mm e pauta de 7 mm. O aviso identifica o primeiro excedente.
- **Evidências, commit e PR** — [Registro](gestos.md) · [CI 52292741343](https://github.com/dellanio/solanomusic/actions/runs/52292741343) · commit [53e99885](https://github.com/dellanio/solanomusic/commit/53e99885709766f1034dc30390250ef54c81f5be) · [PR #13](https://github.com/dellanio/solanomusic/pull/13)
- **Pendências** — Confirmar tamanho e margens em papel físico.
- **Próxima ação** — Imprimir em tamanho real e medir pauta, margem e texto.

## 22 · Entrar com Google

**EM VALIDAÇÃO** · Dependências 06

- **Aceite** — Cancelar a primeira tentativa e concluir a segunda pelo Firebase. Uma sessão ativa, biblioteca do usuário certo, sem solicitar Drive. I01.
- **Testes** — I01, retorno em memória e cancelamento em tests/web/retorno-google.browser.test.ts
- **Resultado** — I01 confirmou a sessão única e a independência do Drive com Firebase local. Faltam cancelamento e nova entrada pelo seletor real do Google em domínio autorizado. O retorno simulado após cancelamento manteve a obra local nas quatro larguras.
- **Evidências, commit e PR** — [Registro](continuidade-de-conta.md) · [CI 52291611980](https://github.com/dellanio/solanomusic/actions/runs/52291611980) · commit [439b1b0f](https://github.com/dellanio/solanomusic/commit/439b1b0f13f606256fc36daed3611ae067f90b10) · [PR #17](https://github.com/dellanio/solanomusic/pull/17) · [retorno-google](retorno-google.md) · [e1c1427a](https://github.com/dellanio/solanomusic/commit/e1c1427a7aa91c16fab51008b989bb765f90e403) · [PR #41](https://github.com/dellanio/solanomusic/pull/41)
- **Pendências** — Faltam contas Google do piloto, domínios e Drive autorizados e dispositivos reais.
- **Próxima ação** — Repetir I01 no ambiente de homologação, com dados de teste e consentimento.

## 23 · Isolar proprietários

**CONCLUÍDA** · Dependências 22

- **Aceite** — Tentar ler obra de A com sessão B e com sessão vencida. B não vê título, revisão ou objeto. Sessão vencida pede autenticação. I05.
- **Testes** — I05 em tests/integration/continuity.browser e testes associados com Auth/Firestore locais e Drive em memória
- **Resultado** — No controle I05, a identidade B não obteve metadados, revisões nem arquivos de A e credenciais vencidas exigiram autenticação. Homologação externa permanece em SM-60.
- **Evidências, commit e PR** — [Registro](continuidade-de-conta.md) · [CI 52291611980](https://github.com/dellanio/solanomusic/actions/runs/52291611980) · commit [439b1b0f](https://github.com/dellanio/solanomusic/commit/439b1b0f13f606256fc36daed3611ae067f90b10) · [PR #17](https://github.com/dellanio/solanomusic/pull/17)
- **Pendências** — Faltam contas Google do piloto, domínios e Drive autorizados e dispositivos reais.
- **Próxima ação** — Repetir I05 no ambiente de homologação, com dados de teste e consentimento.

## 24 · Gravar revisão

**CONCLUÍDA** · Dependências 23

- **Aceite** — Enviar duas vezes a mesma operação e depois alterar a base. Só uma revisão para o mesmo pedido. Base antiga com operação nova devolve 409.
- **Testes** — I02, I03 em tests/integration/continuity.browser e testes associados com Auth/Firestore locais e Drive em memória e testes de recuperação no Chromium e nos emuladores da conta. Estado de gravação ao abrir o exemplo no Chromium. 17 controles de recibo, conteúdo, isolamento entre contas e alteração do índice durante a leitura. Quatro casos de recibo órfão ou divergente no reenvio.
- **Resultado** — A mesma operação gera só uma revisão. Uma nova operação em base antiga recebe 409. As revisões legadas sem resumo requerem cuidados na recuperação. O exemplo novo não herda a confirmação de outra obra. No modo visitante, consultar uma obra conserva o conteúdo e a data. A recarga retoma a seleção. A conferência do recibo detectou a troca de duas gravações válidas com o mesmo ID e título. A revisão íntegra anterior permaneceu acessível. O servidor confere a revisão de destino antes de confirmar a gravação repetida.
- **Evidências, commit e PR** — [Registro](recuperacao-e-historico.md) · [CI 52304193586](https://github.com/dellanio/solanomusic/actions/runs/52304193586) · commit [f73fcc65](https://github.com/dellanio/solanomusic/commit/f73fcc653252032aebfed5db1f91d25c2269cab0) · [PR #30](https://github.com/dellanio/solanomusic/pull/30) · [Edição local e impressão](edicao-pendente.md) · [42daffe0](https://github.com/dellanio/solanomusic/commit/42daffe01744b4fee5b9f71b579b3c386195641c) · [PR #60](https://github.com/dellanio/solanomusic/pull/60) · [Consulta da biblioteca](consulta-local.md) · [e2830f4d](https://github.com/dellanio/solanomusic/commit/e2830f4d3fe4b003184e6826e4c2ac32bec73747) · [PR #63](https://github.com/dellanio/solanomusic/pull/63) · [Recibos antigos](recuperacao-e-historico.md#conferência-de-recibos-antigos) · [de870ada](https://github.com/dellanio/solanomusic/commit/de870ada00441c185f5ddb36615fc53e0d330632) · [PR #65](https://github.com/dellanio/solanomusic/pull/65) · [Reenvio](recuperacao-e-historico.md#quando-a-confirmação-se-perde) · [46d2de3f](https://github.com/dellanio/solanomusic/commit/46d2de3f8d020975ceef96f835df3eb926a39319) · [PR #77](https://github.com/dellanio/solanomusic/pull/77)
- **Pendências** — Restaurações antigas sem resumo do arquivo e revisões sem referência do conteúdo ainda admitem trocas de arquivos válidos. Homologação e retenção reais pendentes.
- **Próxima ação** — Repetir I02, I03 no ambiente de homologação, com dados de teste e consentimento.
- **Verificação do cliente** — Gravação e renomeação exigem a próxima revisão. O cliente recusou cinco respostas incompatíveis no teste de conta. [Prova](continuidade-de-conta.md#como-distinguir-uma-nova-revisão-de-um-reenvio) · [c8695034](https://github.com/dellanio/solanomusic/commit/c869503497fbbd3781031715ace75e7f956ba2fc) · [PR #78](https://github.com/dellanio/solanomusic/pull/78)

## 25 · Recuperar rascunho

**CONCLUÍDA** · Dependências 06 24

- **Aceite** — Perder a rede após editar e fechar após confirmação local. No aparelho confiável, recuperar a última edição. Reconectar grava uma vez. I02.
- **Testes** — I02 em tests/integration/continuity.browser e testes associados com Auth/Firestore locais e Drive em memória e testes de recuperação no Chromium e nos emuladores da conta.
- **Resultado** — I02 recuperou nota e letra da voz 2 depois de fechar sem rede em perfil confiável. A reconexão confirmou uma revisão sem duplicação nos emuladores.
- **Evidências, commit e PR** — [Registro](recuperacao-e-historico.md) · [CI 52304193586](https://github.com/dellanio/solanomusic/actions/runs/52304193586) · commit [f73fcc65](https://github.com/dellanio/solanomusic/commit/f73fcc653252032aebfed5db1f91d25c2269cab0) · [PR #30](https://github.com/dellanio/solanomusic/pull/30)
- **Pendências** — Faltam contas Google do piloto, domínios e Drive autorizados e dispositivos reais.
- **Próxima ação** — Repetir I02 no ambiente de homologação, com dados de teste e consentimento.
- **Verificação do cliente** — Duas edições sem rede conservaram pedidos distintos na prova de armazenamento, com e sem perda do recibo da segunda aba. [Prova](continuidade-de-conta.md#limpeza-na-presença-de-outra-aba) · [0e6f2241](https://github.com/dellanio/solanomusic/commit/0e6f2241fee5e7d40f94692ac56fd513dac3c24d) · [PR #78](https://github.com/dellanio/solanomusic/pull/78)

## 26 · Resolver duas abas

**CONCLUÍDA** · Dependências 24 25

- **Aceite** — Editar a mesma base em duas abas, salvar uma após a outra. Comparação mostra ambas. Criar cópia não substitui a primeira. I03.
- **Testes** — I03 em tests/integration/continuity.browser e testes associados com Auth/Firestore locais e Drive em memória e testes de recuperação no Chromium e nos emuladores da conta. Duas abas de visitante, lixeira, título no limite, falta de espaço e importação nativa. Gravação antes do aviso, exclusão, título concorrente com o mesmo horário e revisão, compactação sob cota e duas abas na biblioteca. Com o [aviso controlado](https://github.com/dellanio/solanomusic/commit/cc12fd0a4d0ac995101951ec08b8f2ec3551526f), os mesmos quatro casos falharam no #61 e passaram no #62.
- **Resultado** — I03 conservou as duas edições concorrentes. A comparação mostrou as diferenças e a opção de manter ambas criou outra obra sem sobrescrever a primeira. A troca de obra aguarda a gravação da edição pendente e a biblioteca permite baixar a cópia em memória. A primeira prova reproduziu substituição e recriação indevidas. A correção compara os bytes antes da escrita e separa a edição que perdeu a base. O [histórico da cópia](https://github.com/dellanio/solanomusic/commit/e2c1c0855035b269630a180e58133a1e1ed7a57e) preserva o primeiro desfazer e refazer. Seis ações com fichas antigas foram recusadas mesmo com título, horário e revisão idênticos.
- **Evidências, commit e PR** — [Registro](recuperacao-e-historico.md) · [CI 52304193586](https://github.com/dellanio/solanomusic/actions/runs/52304193586) · commit [f73fcc65](https://github.com/dellanio/solanomusic/commit/f73fcc653252032aebfed5db1f91d25c2269cab0) · [PR #30](https://github.com/dellanio/solanomusic/pull/30) · [Edição local e impressão](edicao-pendente.md) · [f126655e](https://github.com/dellanio/solanomusic/commit/f126655ee1a7cdde32f1449c9bf435afb5883f45) · [PR #60](https://github.com/dellanio/solanomusic/pull/60) · [Gravação antes do aviso](revisao-local.md) · [841b850d](https://github.com/dellanio/solanomusic/commit/841b850d088ec4390aa7aa6bc1970140bb4cca08) · [PR #62](https://github.com/dellanio/solanomusic/pull/62) · [Consulta da biblioteca](consulta-local.md) · [7e8f6293](https://github.com/dellanio/solanomusic/commit/7e8f629342c72c253060ee20b76d57e3d5ad6fb4) · [PR #63](https://github.com/dellanio/solanomusic/pull/63)
- **Pendências** — Faltam contas Google do piloto, domínios e Drive autorizados e dispositivos reais.
- **Próxima ação** — Repetir I03 no ambiente de homologação, com dados de teste e consentimento.
- **Verificação do cliente** — A limpeza deixou de incorporar a edição pendente de outra aba. I03 inclui fechamento e reabertura sem rede na suíte de emuladores. [Prova](continuidade-de-conta.md#limpeza-na-presença-de-outra-aba) · [0d7205c5](https://github.com/dellanio/solanomusic/commit/0d7205c56a78d82f402e6c5cef98c2cd5c908bb2) · [PR #78](https://github.com/dellanio/solanomusic/pull/78)

## 27 · Restaurar o histórico

**CONCLUÍDA** · Dependências 24

- **Aceite** — Restaurar revisão 2 quando a última é 5. Cria a 6 com conteúdo da 2. A 5 permanece disponível. I11.
- **Testes** — I11 em tests/integration/continuity.browser e testes associados com Auth/Firestore locais e Drive em memória e testes de recuperação no Chromium e nos emuladores da conta. Restauração bloqueada com dez marcos de visitante. Aba desatualizada após consulta ao catálogo com dez marcos. 17 controles de recibo, conteúdo, isolamento entre contas e alteração do índice durante a leitura. Sete casos de reenvio da restauração, incluindo pedidos simultâneos no limite de 30 dias.
- **Resultado** — I11 restaurou a revisão 2 como 6 e a 5 como 7, conservando o histórico e permitindo recuperar a versão mais recente. A tentativa recusada não altera os dez marcos locais. Antes de escrever um marco, a edição precisa corresponder à base local da obra. A conferência do recibo detectou a troca de duas gravações válidas com o mesmo ID e título. A revisão íntegra anterior permaneceu acessível. Repetir a operação após remover a origem recuperou a mesma confirmação enquanto o destino permaneceu disponível.
- **Evidências, commit e PR** — [Registro](recuperacao-e-historico.md) · [CI 52304193586](https://github.com/dellanio/solanomusic/actions/runs/52304193586) · commit [f73fcc65](https://github.com/dellanio/solanomusic/commit/f73fcc653252032aebfed5db1f91d25c2269cab0) · [PR #30](https://github.com/dellanio/solanomusic/pull/30) · [Edição local e impressão](edicao-pendente.md) · [42daffe0](https://github.com/dellanio/solanomusic/commit/42daffe01744b4fee5b9f71b579b3c386195641c) · [PR #60](https://github.com/dellanio/solanomusic/pull/60) · [Gravação antes do aviso](revisao-local.md) · [841b850d](https://github.com/dellanio/solanomusic/commit/841b850d088ec4390aa7aa6bc1970140bb4cca08) · [PR #62](https://github.com/dellanio/solanomusic/pull/62) · [Recibos antigos](recuperacao-e-historico.md#conferência-de-recibos-antigos) · [de870ada](https://github.com/dellanio/solanomusic/commit/de870ada00441c185f5ddb36615fc53e0d330632) · [PR #65](https://github.com/dellanio/solanomusic/pull/65) · [Reenvio](recuperacao-e-historico.md#quando-a-confirmação-se-perde) · [0800f670](https://github.com/dellanio/solanomusic/commit/0800f6708772b434aa91e53892eb7c01c95202b5) · [PR #77](https://github.com/dellanio/solanomusic/pull/77)
- **Pendências** — Restaurações antigas sem resumo do arquivo e revisões sem referência do conteúdo ainda admitem trocas de arquivos válidos. Homologação e retenção reais pendentes.
- **Próxima ação** — Repetir I11 no ambiente de homologação, com dados de teste e consentimento.
- **Verificação do cliente** — O cliente rejeitou cinco recibos incompatíveis e aceitou a origem pedida e a resposta legada sem origem. [Prova](continuidade-de-conta.md#como-distinguir-uma-nova-revisão-de-um-reenvio) · [c8695034](https://github.com/dellanio/solanomusic/commit/c869503497fbbd3781031715ace75e7f956ba2fc) · [PR #78](https://github.com/dellanio/solanomusic/pull/78)

## 28 · Sair em aparelho comum

**CONCLUÍDA** · Dependências 22 25

- **Aceite** — Sair de A, entrar como B e voltar pelo histórico do navegador. Não expor rascunho, miniatura ou nomes de A. Avisar sobre pendências antes de apagar. I05.
- **Testes** — I05 em tests/integration/continuity.browser e testes associados com Auth/Firestore locais e Drive em memória e testes de recuperação no Chromium e nos emuladores da conta.
- **Resultado** — Em I05 houve aviso de pendências na saída. A conta B, inclusive ao voltar e recarregar, não recuperou nomes, miniaturas ou rascunhos de A no cenário controlado.
- **Evidências, commit e PR** — [Registro](recuperacao-e-historico.md) · [CI 52304193586](https://github.com/dellanio/solanomusic/actions/runs/52304193586) · commit [f73fcc65](https://github.com/dellanio/solanomusic/commit/f73fcc653252032aebfed5db1f91d25c2269cab0) · [PR #30](https://github.com/dellanio/solanomusic/pull/30) · [retorno-google](retorno-google.md) · [e1c1427a](https://github.com/dellanio/solanomusic/commit/e1c1427a7aa91c16fab51008b989bb765f90e403) · [PR #41](https://github.com/dellanio/solanomusic/pull/41)
- **Pendências** — Faltam contas Google do piloto, domínios e Drive autorizados e dispositivos reais.
- **Próxima ação** — Repetir I05 no ambiente de homologação, com dados de teste e consentimento.

## 29 · Pedir acesso ao Drive

**EM VALIDAÇÃO** · Dependências 22

- **Aceite** — Escolher Drive, negar o pedido, criar outra obra. Continuar salvando na conta e baixando localmente. Solicitar apenas drive.file ao reconectar. I01.
- **Testes** — I01 em tests/integration/continuity.browser e testes associados com Auth/Firestore locais e Drive em memória. Prazo do consentimento e da identidade em consent.test.ts, retorno à edição no Chromium. Revisão das capturas em 360 e 1440 px.
- **Resultado** — O serviço de controle pediu apenas drive.file e recusar manteve conta e download. Falta confirmar consentimento e reconexão no Google real. O controle isolado libera nova tentativa após o prazo e descarta respostas tardias. O aviso e a ação para conectar ficaram legíveis nas duas janelas.
- **Evidências, commit e PR** — [Registro](continuidade-de-conta.md) · [CI 52291611980](https://github.com/dellanio/solanomusic/actions/runs/52291611980) · commit [439b1b0f](https://github.com/dellanio/solanomusic/commit/439b1b0f13f606256fc36daed3611ae067f90b10) · [PR #17](https://github.com/dellanio/solanomusic/pull/17) · [destino-drive](destino-drive.md) · [91d89bf2](https://github.com/dellanio/solanomusic/commit/91d89bf263feeafd62145b5e39295add0f3e18c2) · [PR #36](https://github.com/dellanio/solanomusic/pull/36) · [CI 52503844051](https://github.com/dellanio/solanomusic/actions/runs/52503844051) · [Retomada](drive-retomada.md) · [69f5f634](https://github.com/dellanio/solanomusic/commit/69f5f634b97370fcd9c206b42a26cca86b209d37) · [PR #54](https://github.com/dellanio/solanomusic/pull/54) · [Capturas e medições](drive-retomada.md) · [bbaa73c4](https://github.com/dellanio/solanomusic/commit/bbaa73c4e78ed7c04d4ace5464b8fc1ffb947586) · [CI 52540624204](https://github.com/dellanio/solanomusic/actions/runs/52540624204) · [PR #55](https://github.com/dellanio/solanomusic/pull/55)
- **Pendências** — Faltam contas Google do piloto, domínios e Drive autorizados e dispositivos reais.
- **Próxima ação** — Repetir I01 no ambiente de homologação, com dados de teste e consentimento.

## 30 · Preparar a cópia

**CONCLUÍDA** · Dependências 06 29

- **Aceite** — Gerar a cópia da revisão 18 e inspecionar o manifesto. Projeto inclui perfis e partes. Nenhum token, acesso a conta ou link temporário no arquivo.
- **Testes** — Testes do cliente Drive, sincronização e biblioteca, test:web
- **Resultado** — O cliente gravou a r18 como arquivo editável, conferiu ausência de credenciais de controle e reabriu o projeto completo em outro cliente.
- **Evidências, commit e PR** — [Registro](fase-3.md) · [CI 52217088102](https://github.com/dellanio/solanomusic/actions/runs/52217088102) · commit [10c77c67](https://github.com/dellanio/solanomusic/commit/10c77c67433cf9b3f927c360d1db5f4c8482361e) · [PR #3](https://github.com/dellanio/solanomusic/pull/3) · [destino-drive](destino-drive.md) · [91d89bf2](https://github.com/dellanio/solanomusic/commit/91d89bf263feeafd62145b5e39295add0f3e18c2) · [PR #36](https://github.com/dellanio/solanomusic/pull/36) · [CI 52503844051](https://github.com/dellanio/solanomusic/actions/runs/52503844051)
- **Pendências** — Contas, domínios e dispositivos de homologação.
- **Próxima ação** — Repetir o caso com dois usuários e verificar o isolamento.

## 31 · Criar arquivo editável

**EM VALIDAÇÃO** · Dependências 30

- **Aceite** — Enviar uma vez e baixar o item do Drive em outro aparelho. Abrir o .solano com mesmos IDs e partes. Um atalho não satisfaz o teste. I11.
- **Testes** — I11 em tests/integration/continuity.browser e testes associados com Auth/Firestore locais e Drive em memória. Leitura de mídia em drive compartilhado e troca de versão sem resumo.
- **Resultado** — O segundo contexto do navegador reabriu o arquivo com partes, vozes e identificadores originais. Falta a transferência pelo Drive real entre dois aparelhos. A conferência exige versão estável na ausência de resumo, inclusive ao verificar uma entrega.
- **Evidências, commit e PR** — [Registro](continuidade-de-conta.md) · [CI 52291611980](https://github.com/dellanio/solanomusic/actions/runs/52291611980) · commit [439b1b0f](https://github.com/dellanio/solanomusic/commit/439b1b0f13f606256fc36daed3611ae067f90b10) · [PR #17](https://github.com/dellanio/solanomusic/pull/17) · [destino-drive](destino-drive.md) · [91d89bf2](https://github.com/dellanio/solanomusic/commit/91d89bf263feeafd62145b5e39295add0f3e18c2) · [PR #36](https://github.com/dellanio/solanomusic/pull/36) · [CI 52503844051](https://github.com/dellanio/solanomusic/actions/runs/52503844051) · [Retomada](drive-retomada.md) · [9766804b](https://github.com/dellanio/solanomusic/commit/9766804b0a9a08173f1476b563b3403211e2a40d) · [PR #54](https://github.com/dellanio/solanomusic/pull/54)
- **Pendências** — Faltam contas Google do piloto, domínios e Drive autorizados e dispositivos reais.
- **Próxima ação** — Repetir I11 no ambiente de homologação, com dados de teste e consentimento.

## 32 · Retomar envio

**EM VALIDAÇÃO** · Dependências 31

- **Aceite** — Expirar autorização depois do envio e antes da confirmação. Reautorizar por gesto, localizar o pedido anterior e evitar cópia duplicada. I04.
- **Testes** — I04 em tests/integration/continuity.browser e testes associados com Auth/Firestore locais e Drive em memória e testes de recuperação no Chromium e nos emuladores da conta. Retomada após 401, conflito 409, indexação tardia e transferência pendente.
- **Resultado** — I04 confirmou recuperação do envio após perda do recibo e reautorização sem duplicação no Drive de controle. Falta expiração real do acesso. Duas buscas vazias após 409 mantêm o pedido pendente. A retomada usa o ID original.
- **Evidências, commit e PR** — [Registro](recuperacao-e-historico.md) · [CI 52304193586](https://github.com/dellanio/solanomusic/actions/runs/52304193586) · commit [f73fcc65](https://github.com/dellanio/solanomusic/commit/f73fcc653252032aebfed5db1f91d25c2269cab0) · [PR #30](https://github.com/dellanio/solanomusic/pull/30) · [destino-drive](destino-drive.md) · [91d89bf2](https://github.com/dellanio/solanomusic/commit/91d89bf263feeafd62145b5e39295add0f3e18c2) · [PR #36](https://github.com/dellanio/solanomusic/pull/36) · [CI 52503844051](https://github.com/dellanio/solanomusic/actions/runs/52503844051) · [Retomada](drive-retomada.md) · [caa9add3](https://github.com/dellanio/solanomusic/commit/caa9add3dad535a74add6c06ce307dc65261db76) · [PR #54](https://github.com/dellanio/solanomusic/pull/54)
- **Pendências** — Faltam contas Google do piloto, domínios e Drive autorizados e dispositivos reais.
- **Próxima ação** — Repetir I04 no ambiente de homologação, com dados de teste e consentimento.

## 33 · Proteger edição externa

**EM VALIDAÇÃO** · Dependências 31

- **Aceite** — Modificar a cópia fora do editor antes de novo envio. Oferecer nova cópia com outro nome. Preservar o arquivo modificado e a revisão da conta.
- **Testes** — I04 em tests/integration/continuity.browser e testes associados com Auth/Firestore locais e Drive em memória e testes de recuperação no Chromium e nos emuladores da conta. Mudança de Meu Drive para outra pasta entre o envio e a conferência, com e sem atraso da busca global.
- **Resultado** — A alteração externa permaneceu intacta e uma nova cópia ganhou outro nome no serviço de controle. Conferir conflito e mudança de pasta no Drive autorizado. O recibo recuperado exige prova do destino. Uma divergência não dispara outro envio.
- **Evidências, commit e PR** — [Registro](recuperacao-e-historico.md) · [CI 52304193586](https://github.com/dellanio/solanomusic/actions/runs/52304193586) · commit [f73fcc65](https://github.com/dellanio/solanomusic/commit/f73fcc653252032aebfed5db1f91d25c2269cab0) · [PR #30](https://github.com/dellanio/solanomusic/pull/30) · [destino-drive](destino-drive.md) · [91d89bf2](https://github.com/dellanio/solanomusic/commit/91d89bf263feeafd62145b5e39295add0f3e18c2) · [PR #36](https://github.com/dellanio/solanomusic/pull/36) · [CI 52503844051](https://github.com/dellanio/solanomusic/actions/runs/52503844051) · [Retomada](drive-retomada.md) · [1b2693bd](https://github.com/dellanio/solanomusic/commit/1b2693bda54106f26db73d6d4086c70ce8dc5a77) · [PR #54](https://github.com/dellanio/solanomusic/pull/54)
- **Pendências** — Faltam contas Google do piloto, domínios e Drive autorizados e dispositivos reais.
- **Próxima ação** — Repetir I04 no ambiente de homologação, com dados de teste e consentimento.
- **Verificação do cliente** — O cliente recusou cinco respostas incompatíveis na restauração a partir do Drive. A prova usou respostas sintéticas. [Prova](continuidade-de-conta.md#como-distinguir-uma-nova-revisão-de-um-reenvio) · [c8695034](https://github.com/dellanio/solanomusic/commit/c869503497fbbd3781031715ace75e7f956ba2fc) · [PR #78](https://github.com/dellanio/solanomusic/pull/78)

## 34 · Separar os três estados

**CONCLUÍDA** · Dependências 25 31

- **Aceite** — Combinar rascunho pendente, conta r18 e Drive r16. Mostrar “Neste aparelho”, “Na conta · 18” e “Drive · 16”. Atualizar apenas o destino confirmado.
- **Testes** — Estados de salvamento em tests/integration/continuity.browser.test.ts e controles da sessão, com Firebase local e Drive de teste
- **Resultado** — O rascunho pendente, a conta r18 e o Drive r16 foram distinguidos na tela. Após reconectar, a conta avançou para a r19 e o Drive permaneceu na r16.
- **Evidências, commit e PR** — [Registro](continuidade-de-conta.md) · [CI 52291611980](https://github.com/dellanio/solanomusic/actions/runs/52291611980) · commit [439b1b0f](https://github.com/dellanio/solanomusic/commit/439b1b0f13f606256fc36daed3611ae067f90b10) · [PR #17](https://github.com/dellanio/solanomusic/pull/17) · [destino-drive](destino-drive.md) · [91d89bf2](https://github.com/dellanio/solanomusic/commit/91d89bf263feeafd62145b5e39295add0f3e18c2) · [PR #36](https://github.com/dellanio/solanomusic/pull/36) · [CI 52503844051](https://github.com/dellanio/solanomusic/actions/runs/52503844051)
- **Pendências** — Faltam contas Google do piloto, domínios e Drive autorizados e dispositivos reais.
- **Próxima ação** — Repetir I02 e I04 no ambiente de homologação, com dados de teste e consentimento.

## 35 · Preparar para a aula

**CONCLUÍDA** · Dependências 25 28

- **Aceite** — Interromper o cache no meio do preparo e testar sessão expirada. Só indicar disponível após completar recursos. Oferecer login para obra protegida e orientar sobre o PDF baixado.
- **Testes** — tests/web/lesson.browser.test.ts, sessão e transferência do pacote sem rede em 360 e 1440 px
- **Resultado** — O preparo interrompido não anuncia disponibilidade. Sessão expirada exige autenticação. A cópia de aula inclui PDF, editor e projeto verificáveis sem rede.
- **Evidências, commit e PR** — [Registro](aula-offline.md) · [CI 52280449369](https://github.com/dellanio/solanomusic/actions/runs/52280449369) · commit [42361261](https://github.com/dellanio/solanomusic/commit/423612619888a170a3a20f6c2c1958637c42cc07) · [PR #11](https://github.com/dellanio/solanomusic/pull/11)
- **Pendências** — A sessão de teste é sintética. Falta a aula em aparelho físico sem conexão.
- **Próxima ação** — Verificar extração pelo professor, editor, PDF e revisão em outro equipamento sem internet.

## 36 · Validar um perfil

**EM VALIDAÇÃO** · Dependências 05 08

- **Aceite** — Cadastrar instrumento ausente e repetir sem amostra aprovada. Reabrir nome, clave, linhas, transposição e extensão. Indicar o substituto sonoro. Repetir por perfil P0.
- **Testes** — 66 perfis na edição, arquivo, prova, PDF e MIDI. Nova conferência das 66 fichas em MusicXML e MXL por pauta e voz. · legacy-labels.browser em 360 e 1440 px. Cadastro por digitação, correção manual e reabertura em 360 e 1440 px.
- **Resultado** — 66/66 casos técnicos de intercâmbio passaram. Nos três sintetizadores, a prova verifica a recusa de Dó−1 sem mudar o projeto e repete com Dó0 em uma cópia. Há 0/66 pareceres de músicos. Os 128 candidatos adicionais seguem fora do P0. O PR #58 repetiu os 66 controles. A grade legada preserva nomes personalizados e abrevia perfis compatíveis em tela. A busca completa o nome do instrumento ausente até a edição manual. A gravação conserva a clave, linhas, transposição, extensão e opção sem áudio.
- **Evidências, commit e PR** — [Registro](troca-instrumentos.md) · [CI 52288128503](https://github.com/dellanio/solanomusic/actions/runs/52288128503) · commit [9a6f8168](https://github.com/dellanio/solanomusic/commit/9a6f8168a5744f0ceef3a5e3e828bc2e309a4344) · [PR #14](https://github.com/dellanio/solanomusic/pull/14) · [integracao-p0](integracao-p0.md) · [7edac2f7](https://github.com/dellanio/solanomusic/commit/7edac2f776be41fd00e102e577bda4ccd5f38b81) · [PR #41](https://github.com/dellanio/solanomusic/pull/41) · [Ensaio complementar](perfis.md) · [c84cd547](https://github.com/dellanio/solanomusic/commit/c84cd54720fce9f4c64f28fa4e8e0f594aadbb1e) · [PR #53](https://github.com/dellanio/solanomusic/pull/53) · [Grade e ensaio integrado](grade-integrada.md) · [ad1218c5](https://github.com/dellanio/solanomusic/commit/ad1218c5e53baf692368e1b486f7a1315616d810) · [PR #59](https://github.com/dellanio/solanomusic/pull/59) · [Cadastro](troca-instrumentos.md#cadastrar-um-instrumento-ausente) · [ac0fc6e8](https://github.com/dellanio/solanomusic/commit/ac0fc6e81daa9799bebbc712392c8160d109817c) · [b0b5b082](https://github.com/dellanio/solanomusic/commit/b0b5b0829a85915fb10e309302a89033d11c4b4b) · [PR #64](https://github.com/dellanio/solanomusic/pull/64)
- **Pendências** — 0/66 pareceres musicais humanos. Faltam aparelhos físicos, acessibilidade assistiva e parecer de músicos e professores.
- **Próxima ação** — Aplicar a ficha musical por instrumento e homologar a recuperação das contas no dispositivo da escola.

## 37 · Vincular a TAB

**CONCLUÍDA** · Dependências 36

- **Aceite** — Trocar afinação mantendo ora a casa, ora a altura. Preservar a opção pedida, indicar posições impossíveis e emitir um só ataque. M07.
- **Testes** — tests/core/instruments/tab, tests/web/courses, tab.browser, courses.browser e Verovio e M07 no Chromium com conferência do arquivo
- **Resultado** — M07 verificou manutenção de altura ou de casa, indicação de digitação impossível e ataque único na TAB vinculada. A interpretação externa do capotraste permanece em SM-49.
- **Evidências, commit e PR** — [Registro](musicais.md) · [CI 52288968172](https://github.com/dellanio/solanomusic/actions/runs/52288968172) · commit [5b4870d3](https://github.com/dellanio/solanomusic/commit/5b4870d332f055d9b9e2aa3215d3e71313a87cd2) · [PR #19](https://github.com/dellanio/solanomusic/pull/19) · [cordas](cordas.md) · [b9955eaa](https://github.com/dellanio/solanomusic/commit/b9955eaace847dd2ae8074f031ca151191dbbfff) · [PR #33](https://github.com/dellanio/solanomusic/pull/33) · [CI 52311234776](https://github.com/dellanio/solanomusic/actions/runs/52311234776)
- **Pendências** — O Verovio 6.5.0 pode ignorar o capotraste ou aplicar novamente a transposição de uma TAB. Há aviso localizado.
- **Próxima ação** — Repetir com violonista e outros leitores antes de certificar o intercâmbio.

## 38 · Mapear percussão

**CONCLUÍDA** · Dependências 36

- **Aceite** — Tocar dois golpes na mesma linha com cabeças diferentes. Os dois sons são distintos. Pré-escuta não grava e o mapa é recuperado ao reabrir. M09.
- **Testes** — tests/core/instruments/kit, percussion, tests/web/percussion.browser e ensemble.browser e M09 no Chromium com conferência do arquivo
- **Resultado** — M09 distinguiu dois golpes na mesma linha e preservou o mapa após reabrir. A pré-escuta não criou revisão. A avaliação musical dos timbres permanece pendente.
- **Evidências, commit e PR** — [Registro](musicais.md) · [CI 52288968172](https://github.com/dellanio/solanomusic/actions/runs/52288968172) · commit [5b4870d3](https://github.com/dellanio/solanomusic/commit/5b4870d332f055d9b9e2aa3215d3e71313a87cd2) · [PR #19](https://github.com/dellanio/solanomusic/pull/19) · [percussao](percussao.md) · [b5739987](https://github.com/dellanio/solanomusic/commit/b573998704db05b62197a22b17ba58fac0a28866) · [PR #40](https://github.com/dellanio/solanomusic/pull/40) · [CI 52503077081](https://github.com/dellanio/solanomusic/actions/runs/52503077081)
- **Pendências** — A técnica sonora usa aproximações. Revisão de kits físicos pendente.
- **Próxima ação** — Conferir com percussionista e controlador General MIDI.

## 39 · Receber MIDI por etapas

**EM VALIDAÇÃO** · Dependências 10 36

- **Aceite** — Entrar com nota 60, soltar a tecla e negar acesso na segunda execução. Uma nota com duração escolhida. Sem permissão, teclado virtual e digitação continuam disponíveis.
- **Testes** — 16 casos nas quatro suítes de entrada. Portas simuladas, 128 alturas, autorização antes de conectar, troca de porta e teclado virtual em 360 e 1440 px.
- **Resultado** — O editor aguarda a primeira entrada autorizada e troca a porta sem duplicar notas. Ignora a soltura e mensagens após desconexão. A recusa preserva teclado virtual e digitação.
- **Evidências, commit e PR** — [Registro](entrada-midi.md) · [CI 52274312084](https://github.com/dellanio/solanomusic/actions/runs/52274312084) · commit [f865230a](https://github.com/dellanio/solanomusic/commit/f865230ae625593d417ddabf37e1de4723521c85) · [PR #8](https://github.com/dellanio/solanomusic/pull/8) · [Ensaio complementar](reconexao-midi.md) · [2d7d333a](https://github.com/dellanio/solanomusic/commit/2d7d333a808bd831f5f47332c35e24dce80881ba) · [PR #53](https://github.com/dellanio/solanomusic/pull/53)
- **Pendências** — Mensagens e portas simuladas. Nenhum cabo físico ou atraso de hardware medido.
- **Próxima ação** — Repetir permissão e reconexão com controladores reais.

## 40 · Ordenar repetições

**CONCLUÍDA** · Dependências 16 17

- **Aceite** — Testar duas casas, Coda válida e Coda ausente. Sequência igual à referência. Destino ausente interrompe com localização e impede laço infinito. M10.
- **Testes** — M08, M10, transposição, região e operações de compasso no núcleo e Chromium. 73 casos dirigidos do núcleo e 24 no navegador.
- **Resultado** — M10 comprovou a sequência das duas casas, D.S. e Coda no painel, no MIDI e no áudio. A Coda ausente gerou alerta localizado e impediu a execução.
- **Evidências, commit e PR** — [Registro](regioes.md) · [CI 52301571745](https://github.com/dellanio/solanomusic/actions/runs/52301571745) · commit [c600f8f2](https://github.com/dellanio/solanomusic/commit/c600f8f2b607ab39d1f467888d8eca2ae7207d0c) · [PR #28](https://github.com/dellanio/solanomusic/pull/28) · [contexto-de-saltos](contexto-de-saltos.md) · [5f635f25](https://github.com/dellanio/solanomusic/commit/5f635f25a8926a386cc19ee679133508b13de2e2) · [PR #38](https://github.com/dellanio/solanomusic/pull/38) · [CI 52503614438](https://github.com/dellanio/solanomusic/actions/runs/52503614438)
- **Pendências** — Outro leitor pode tocar uma rampa como degrau. Ver relatório de MusicXML.
- **Próxima ação** — Comparar fraseado em ensaio e estações de áudio.

## 41 · Ouvir com modo leve

**CONCLUÍDA** · Dependências 36 40

- **Aceite** — Desativar o banco principal e desligar a rede durante o ensaio preparado. Reproduzir com amostra autorizada ou identificar o recurso em falta. Não alterar o perfil final. I10.
- **Testes** — tests/web/audio/study, tests/web/mixer.browser e tests/web/rehearsal.browser, ensaio de retorno A–B e prova de diagnóstico por trecho.
- **Resultado** — I10 informou a ausência do timbre e manteve o ensaio leve sem rede e sem trocar o perfil de exportação. A escuta humana contínua permanece em SM-59.
- **Evidências, commit e PR** — [Registro](ensaio.md) · [CI 52299233900](https://github.com/dellanio/solanomusic/actions/runs/52299233900) · commit [f274b7bd](https://github.com/dellanio/solanomusic/commit/f274b7bdcc75ac2a5e823eedd8441eef115796e9) · [PR #24](https://github.com/dellanio/solanomusic/pull/24)
- **Pendências** — Falta ensaio com interrupção de dispositivo físico e escuta humana contínua.
- **Próxima ação** — Confirmar alternância de dispositivos e a prova de cinco minutos no piloto.

## 42 · Separar solo e mistura

**CONCLUÍDA** · Dependências 41

- **Aceite** — Solar o sax no ensaio e pedir exportação completa. Mistura completa lista seis partes. A opção de mistura atual lista apenas o solo. I07.
- **Testes** — tests/web/mixer.browser, tests/workers/audio/ensemble e decodificação Web Audio
- **Resultado** — I07 separou o ensaio em solo do sax da exportação completa com seis partes e da opção de mistura atual com uma só parte.
- **Evidências, commit e PR** — [Registro](ensaio.md) · [CI 52283291614](https://github.com/dellanio/solanomusic/actions/runs/52283291614) · commit [82d9cde7](https://github.com/dellanio/solanomusic/commit/82d9cde71deafe5ebc84e774179c7f0e784d0a08) · [PR #16](https://github.com/dellanio/solanomusic/pull/16)
- **Pendências** — Audição em equipamento físico e aprovação musical dos timbres pendentes.
- **Próxima ação** — Repetir em notebook e telefone de referência.

## 43 · Isolar a leitura

**CONCLUÍDA** · Dependências 06

- **Aceite** — Testar arquivo válido, contêiner acima da cota e manifesto inválido. Válido chega ao leitor. Excesso devolve 413 e estrutura inválida 422, sem criar obra.
- **Testes** — tests/workers/import/limits e tests/web/import-integrity.browser
- **Resultado** — As entradas válidas chegaram ao leitor isolado. Quotas excedidas deram 413 e manifestos inválidos 422, sem criar obra. Validar a infraestrutura antes da operação.
- **Evidências, commit e PR** — [Registro](integridade-importacao.md) · [CI 52280440855](https://github.com/dellanio/solanomusic/actions/runs/52280440855) · commit [f17bd304](https://github.com/dellanio/solanomusic/commit/f17bd30452b469ae3320b27f19b9c21e2e5404f0) · [PR #15](https://github.com/dellanio/solanomusic/pull/15)
- **Pendências** — Confirmar o isolamento na infraestrutura de destino e em dispositivos físicos.
- **Próxima ação** — Repetir as cotas no ambiente do piloto.

## 44 · Avaliar .enc

**BLOQUEADA** · Dependências 43

- **Aceite** — Comparar controles com letra, articulação e quiáltera aninhada. Documentar perdas e licenças. Sem referência ou com perda oculta, manter leitura direta desativada.
- **Testes** — tools/qa/legacy.test.ts e comparação das fontes dos conversores
- **Resultado** — O resumo privado de acervo normaliza os códigos antes de contar casos distintos. As fichas de controle sintéticas não entram na amostra real. Nenhum dos 20 controles por versão do Encore tem original e referência autorizados. A leitura direta de .enc permanece desativada.
- **Evidências, commit e PR** — [Registro](../research/enc.md) · [CI 52235054781](https://github.com/dellanio/solanomusic/actions/runs/52235054781) · commit [6125745b](https://github.com/dellanio/solanomusic/commit/6125745b55b1ab0fbd6f53f6474b12c0c84bb0ea) · [PR #4](https://github.com/dellanio/solanomusic/pull/4)
- **Pendências** — Sem originais autorizados nem referências independentes da mesma versão. 0/20 por versão.
- **Próxima ação** — Obter acervo autorizado em área privada, revisar os resultados sem anunciar suporte.

## 45 · Avaliar .musx

**BLOQUEADA** · Dependências 43

- **Aceite** — Comparar Denigma e referência com eventos em 200, 201 e no final. Registrar contagens e vozes por parte. Habilitar só combinações que cumprirem a prova de integridade.
- **Testes** — tools/qa/legacy.test.ts e comparação das fontes dos conversores
- **Resultado** — O resumo por versão agora exige cobertura de letra além das posições 200, 201 e final. Nenhum leitor foi habilitado. Faltam os 20 controles autorizados por versão do Finale. A prova sintética nos compassos 200, 201 e final não comprova fidelidade de .musx. Leitura direta desativada.
- **Evidências, commit e PR** — [Registro](../research/musx.md) · [CI 52235054781](https://github.com/dellanio/solanomusic/actions/runs/52235054781) · commit [607fa22e](https://github.com/dellanio/solanomusic/commit/607fa22e26627b72f5566a382365b653d9a82278) · [PR #4](https://github.com/dellanio/solanomusic/pull/4)
- **Pendências** — Sem originais autorizados nem referências independentes da mesma versão. 0/20 por versão.
- **Próxima ação** — Obter acervo autorizado em área privada, revisar os resultados sem anunciar suporte.

## 46 · Ler MusicXML e MXL

**CONCLUÍDA** · Dependências 17 43

- **Aceite** — Abrir ornamento antes de tercina em XML e MXL equivalentes. Mesma sequência e próximo compasso intacto. Falha estrutural bloqueia criação normal. I09.
- **Testes** — I09, 211 testes focados de importação e MusicXML. XSD 3.1 e 4.0, partwise e timewise, empacotamento MXL.
- **Resultado** — I09 conferiu ornamento e tercina em MusicXML e MXL com o compasso seguinte íntegro. Falhas estruturais interromperam a criação da cópia.
- **Evidências, commit e PR** — [Registro](musicxml-integridade.md) · [CI 52299885045](https://github.com/dellanio/solanomusic/actions/runs/52299885045) · commit [0d582c2b](https://github.com/dellanio/solanomusic/commit/0d582c2bbb72f5777b11f3e4e24483775afd4bda) · [PR #27](https://github.com/dellanio/solanomusic/pull/27)
- **Pendências** — Esquemas complementares conferidos localmente. Arquivos legados de usuários ainda requerem conferência consentida.
- **Próxima ação** — Testar variantes de transposição, TAB e andamentos e conferir amostras autorizadas em outros leitores.

## 47 · Relatar ausências

**CONCLUÍDA** · Dependências 18 19 46

- **Aceite** — Comparar XML sem cifras com e sem referência externa. Exibir contagem zero. Só declarar perda confirmada quando o dado anterior for verificável. Manter original.
- **Testes** — Comparação por compasso e parte, referência adicional, prévia de som, mapa, navegação em listas extensas e cancelamento no Chromium.
- **Resultado** — O relatório distingue contagem zero e perda comprovada por referência independente. A prévia preserva os bytes do original e permite cancelar.
- **Evidências, commit e PR** — [Registro](integridade-importacao.md) · [CI 52297283231](https://github.com/dellanio/solanomusic/actions/runs/52297283231) · commit [9a312677](https://github.com/dellanio/solanomusic/commit/9a3126777b97a045012beb3edb590deb6c375285) · [PR #22](https://github.com/dellanio/solanomusic/pull/22)
- **Pendências** — Comparar automaticamente todos os recursos de outros editores permanece fora do alcance das verificações.
- **Próxima ação** — Conferir as contagens com originais autorizados e músico revisor.

## 48 · Importar MIDI

**CONCLUÍDA** · Dependências 40 43

- **Aceite** — Importar tipos 0 e 1 com pulso regular e tercinas. Mostrar faixas, canais e alternativas de quantização. Cancelar não cria projeto.
- **Testes** — MIDI 0 e 1, cinco grades, divisão em mãos, mapa por golpe, escolha de canais e cancelamento.
- **Resultado** — MIDI 0 e 1 com pulsos regulares e tercinas mostraram faixas, canais e alternativas de quantização. Cancelar não gravou projeto.
- **Evidências, commit e PR** — [Registro](integridade-importacao.md) · [CI 52297283231](https://github.com/dellanio/solanomusic/actions/runs/52297283231) · commit [9a312677](https://github.com/dellanio/solanomusic/commit/9a3126777b97a045012beb3edb590deb6c375285) · [PR #22](https://github.com/dellanio/solanomusic/pull/22)
- **Pendências** — Um MIDI de execução não informa a paginação e a grafia original. Faltam arquivos reais do piloto.
- **Próxima ação** — Validar os atalhos e a escolha de grade com músicos do piloto.

## 49 · Gerar MusicXML

**CONCLUÍDA** · Dependências 37 38 46

- **Aceite** — Reimportar arquivo com duas vozes, TAB e percussão. Comparar eventos e âncoras. Sinalizar recursos não portáveis. Folha gera um arquivo por bloco.
- **Testes** — 253 testes de intercâmbio, inclusive duas vozes com TAB e percussão. 12 controles em XML e MXL com XSD, MEI e Verovio. Segunda leitura do piano, do violão e do andamento com music21.
- **Resultado** — Eventos, âncoras e arquivos por exercício conferidos. Oito vozes por pauta, quatro cruzamentos de mão e 16 ligaduras preservados. Cada aviso da folha identifica o exercício. Conferido o download .solano íntegro após falha no MXL e no XML, em 360 e 1440 px. Aceite técnico atendido. Na repetição de 12 controles, o Verovio ainda alterou a altura de reprodução em TAB com transposição ou capotraste.
- **Evidências, commit e PR** — [Registro](musicxml-integridade.md) · [CI 52299885045](https://github.com/dellanio/solanomusic/actions/runs/52299885045) · commit [0d582c2b](https://github.com/dellanio/solanomusic/commit/0d582c2bbb72f5777b11f3e4e24483775afd4bda) · [PR #27](https://github.com/dellanio/solanomusic/pull/27) · [integracao-p0](integracao-p0.md) · [7edac2f7](https://github.com/dellanio/solanomusic/commit/7edac2f776be41fd00e102e577bda4ccd5f38b81) · [PR #41](https://github.com/dellanio/solanomusic/pull/41) · [Ensaio complementar](musicxml.md) · [69f4382a](https://github.com/dellanio/solanomusic/commit/69f4382a7373304c578882fe51b725dc8cd13187) · [c57fd915](https://github.com/dellanio/solanomusic/commit/c57fd9152059f21fd202bacd5e760b07734040cc) · [PR #53](https://github.com/dellanio/solanomusic/pull/53) · [Grade e ensaio integrado](grade-integrada.md) · [6ad398ac](https://github.com/dellanio/solanomusic/commit/6ad398ac8929a03f05fcb8f515120f747bc3e065) · [PR #58](https://github.com/dellanio/solanomusic/pull/58)
- **Pendências** — Verovio 6.5.0 toca 48/52/55 na TAB onde music21 9.7.1 e a referência dão 62/66/69. A curva de 7,433 s dura 8,000 s e 7,000 s nos dois leitores, respectivamente.
- **Próxima ação** — Manter os avisos e repetir a comparação nas versões dos editores usadas pelo piloto, com material autorizado.

## 50 · Vincular parte e grade

**CONCLUÍDA** · Dependências 06 07 36

- **Aceite** — Editar nota na parte e depois mover uma quebra de página. A nota muda na grade. A quebra fica só na parte. Restaurar layout preserva a correção. M06.
- **Testes** — 31 controles direcionados, testes de layout, grade de estudo e alertas no navegador, prova de PDF no Poppler.
- **Resultado** — M06 propagou a alteração da nota da parte à grade e conservou a quebra exclusiva da parte. Restaurar a diagramação preservou a música.
- **Evidências, commit e PR** — [Registro](diagramacao.md) · [CI 52301077319](https://github.com/dellanio/solanomusic/actions/runs/52301077319) · commit [c9ff1c94](https://github.com/dellanio/solanomusic/commit/c9ff1c94fcb67d27d36e96ea3f5711a18aaeacb9) · [PR #23](https://github.com/dellanio/solanomusic/pull/23)
- **Pendências** — As posições cobrem as indicações individuais suportadas. Formas de múltiplas notas exigem revisão visual.
- **Próxima ação** — Combinar com a prova de grade e partes I06 e revisar em papel.

## 51 · Fixar a revisão da fila

**CONCLUÍDA** · Dependências 23 24

- **Aceite** — Solicitar r18, editar para r19 e cancelar outro pedido. Aceitar com 202. Entregar r18. Cancelamento bloqueia publicação tardia e acesso por outro UID. I05.
- **Testes** — Operação da fila, 20 rotas de API, duas instâncias e dois processos Node, emulador Firestore e cliente
- **Resultado** — O contrato recusa com 422 a chave reservada de mixagem antes da normalização pelo Zod 4. O teste preserva canais válidos e opções padrão. A fila confirmou o pedido com 202 e entregou a r18 após a edição da r19. Cancelamento e verificação de titular impediram publicação tardia e acesso de outra conta.
- **Evidências, commit e PR** — [Registro](fila-operacao.md) · [CI 52295282616](https://github.com/dellanio/solanomusic/actions/runs/52295282616) · commit [5ef4ea44](https://github.com/dellanio/solanomusic/commit/5ef4ea44b1e4c391ce4f6cab277ffbeef248404d) · [PR #20](https://github.com/dellanio/solanomusic/pull/20)
- **Pendências** — Os processos de teste usaram emuladores. A varredura exige CPU disponível e um processo ativo. O prazo da reserva e a parada física dos processos devem ser revistos no ambiente contratado.
- **Próxima ação** — Repetir desligamento, expiração e retomada no serviço de homologação.

## 52 · Gerar PDF

**CONCLUÍDA** · Dependências 21 50 51

- **Aceite** — Abrir grade, folha e parte transposta em dois leitores. Contagem e quebras iguais à prova. Sem ferramentas impressas, fontes ausentes ou sobreposição de letra. I06.
- **Testes** — 31 controles direcionados, testes de layout, grade de estudo e alertas no navegador, prova de PDF no Poppler.
- **Resultado** — I06 confrontou dez páginas no MuPDF e Poppler, incluindo o ZIP. Páginas, quebras e letras coincidiram com a prova e não havia controles do editor no PDF.
- **Evidências, commit e PR** — [Registro](diagramacao.md) · [CI 52301077319](https://github.com/dellanio/solanomusic/actions/runs/52301077319) · commit [c9ff1c94](https://github.com/dellanio/solanomusic/commit/c9ff1c94fcb67d27d36e96ea3f5711a18aaeacb9) · [PR #23](https://github.com/dellanio/solanomusic/pull/23) · [impressao-i06](impressao-i06.md) · [4fbacead](https://github.com/dellanio/solanomusic/commit/4fbaceadb74967d8d472c7009aeabcc15fabe413) · [PR #41](https://github.com/dellanio/solanomusic/pull/41)
- **Pendências** — As verificações geométricas não abrangem todos os arcos, cruzamentos e efeitos do repertório profissional. Faltam interpretação e papel físicos.
- **Próxima ação** — Conferir as páginas de I06, as viradas e a legibilidade no papel.

## 53 · Gerar MIDI

**CONCLUÍDA** · Dependências 38 40 51

- **Aceite** — Ler tipo 1 em Mido e em duas estações de áudio. 960 pulsos por semínima na base, canal 10 para percussão GM, alturas reais e nenhum ataque sem fim. I08.
- **Testes** — I08 nos projetos nativos do LMMS 1.2.2 e Rosegarden 22.12.1, Mido e Java Sound. I08, geração de MIDI, leitura Java Sound e transferência de ZIP com e sem autorização.
- **Resultado** — I08 conferiu MIDI tipo 1 a 960 pulsos por semínima e bateria no canal 10. Mido, LMMS e Rosegarden preservaram os 35 pares de ataque e fim. O LMMS adotou o último programa do clarinete e não informa o canal original da bateria. Na repetição as estações também acrescentaram uma faixa Piano e alteraram a ordem.
- **Evidências, commit e PR** — [Registro](midi-grupos.md) · [CI 52303866123](https://github.com/dellanio/solanomusic/actions/runs/52303866123) · commit [13aa7e34](https://github.com/dellanio/solanomusic/commit/13aa7e341d4a423a8a5313bb47870d4caa3e4239) · [PR #31](https://github.com/dellanio/solanomusic/pull/31) · [integracao-p0](integracao-p0.md) · [7edac2f7](https://github.com/dellanio/solanomusic/commit/7edac2f776be41fd00e102e577bda4ccd5f38b81) · [PR #41](https://github.com/dellanio/solanomusic/pull/41) · [Grade e ensaio integrado](grade-integrada.md) · [6ad398ac](https://github.com/dellanio/solanomusic/commit/6ad398ac8929a03f05fcb8f515120f747bc3e065) · [PR #58](https://github.com/dellanio/solanomusic/pull/58)
- **Pendências** — Ambos os leitores dividem o piano. LMMS usa o banco de bateria 128 sem comprovar canal de origem e mantém o último programa de clarinete. A troca de programa no Rosegarden exige prova. Os dois conjuntos precisam ser alinhados na estação, usando portas independentes. Drive simulado.
- **Próxima ação** — Validar a troca de instrumento na escuta e comunicar ao músico as limitações por versão. Conferir o pacote no ensaio com duas estações e o provedor autorizado.

## 54 · Sintetizar áudio

**EM VALIDAÇÃO** · Dependências 40 42 51

- **Aceite** — Gerar PCM com solo local e perfil de exportação completo. Ouvir as seis partes. Sinalizar amostra ausente antes da entrega. Respeitar cauda e fim do trecho. I07.
- **Testes** — tests/workers/audio/ensemble, tests/web/mixer.browser e SM_ENSAIO e diagnóstico de timbre por trecho.
- **Resultado** — I07 e I10 comprovaram sinal em seis intervalos, avisos de timbre ausente, cauda e recorte. Falta verificar por escuta a distinção musical das seis partes.
- **Evidências, commit e PR** — [Registro](ensaio.md) · [CI 52299233900](https://github.com/dellanio/solanomusic/actions/runs/52299233900) · commit [f274b7bd](https://github.com/dellanio/solanomusic/commit/f274b7bdcc75ac2a5e823eedd8441eef115796e9) · [PR #24](https://github.com/dellanio/solanomusic/pull/24)
- **Pendências** — A síntese é aproximada. Picos confirmam sinal, sem medir a fidelidade do som aos instrumentos.
- **Próxima ação** — Coletar avaliação de escuta com o conjunto do piloto.

## 55 · Codificar MP3

**CONCLUÍDA** · Dependências 54

- **Aceite** — Decodificar trecho de referência de três minutos. Estéreo a 44,1 kHz e 192 kbit/s. Sem corte ou saturação. Conferir duração com tolerância de 100 ms após compensação.
- **Testes** — tools/qa/mp3-clicks.ts, FFmpeg e testes de MP3 local, estimativa, fila e contratos.
- **Resultado** — Trinta entregas de três minutos confirmaram estéreo a 44,1 kHz e 192 kbit/s, pico de 0,2616 e duração de 180,297 s. O excesso além da cauda prevista de 250 ms ficou abaixo de 100 ms. No PR #58, 30 codificações deram p95 de 11,678 s.
- **Evidências, commit e PR** — [Registro](ensaio.md) · [CI 52299233900](https://github.com/dellanio/solanomusic/actions/runs/52299233900) · commit [f274b7bd](https://github.com/dellanio/solanomusic/commit/f274b7bdcc75ac2a5e823eedd8441eef115796e9) · [PR #24](https://github.com/dellanio/solanomusic/pull/24) · [integracao-p0](integracao-p0.md) · [7edac2f7](https://github.com/dellanio/solanomusic/commit/7edac2f776be41fd00e102e577bda4ccd5f38b81) · [PR #41](https://github.com/dellanio/solanomusic/pull/41) · [Grade e ensaio integrado](grade-integrada.md) · [6ad398ac](https://github.com/dellanio/solanomusic/commit/6ad398ac8929a03f05fcb8f515120f747bc3e065) · [PR #58](https://github.com/dellanio/solanomusic/pull/58)
- **Pendências** — Faltam escuta física das gravações e custos de serviço gerenciado.
- **Próxima ação** — Confirmar os tempos e a qualidade percebida em aparelhos do piloto.

## 56 · Entregar por destino

**EM VALIDAÇÃO** · Dependências 31 49 52 53 55

- **Aceite** — Escolher PDF, MIDI ou MP3 e expirar o acesso ao Drive. Oferecer download da mesma revisão. Reautorizar sem renderizar de novo. Nome inclui escopo e revisão. I04.
- **Testes** — I04 com MIDI, PDF e MP3 nos emuladores com os processadores do serviço. 18/18 testes de integração na verificação local da entrega. Conferência de pasta, versão e encerramento da espera pelo recibo em folder.test.ts.
- **Resultado** — Para cada formato, download e retomada mantiveram nome, destino e bytes da revisão 1 após a revisão 2. Uma tarefa, uma renderização, uma leitura do arquivo e um envio no Drive de controle. A recuperação da entrega compartilha os controles de destino da cópia editável.
- **Evidências, commit e PR** — [Registro](continuidade-de-conta.md) · [CI 52291611980](https://github.com/dellanio/solanomusic/actions/runs/52291611980) · commit [439b1b0f](https://github.com/dellanio/solanomusic/commit/439b1b0f13f606256fc36daed3611ae067f90b10) · [PR #17](https://github.com/dellanio/solanomusic/pull/17) · [destino-drive](destino-drive.md) · [91d89bf2](https://github.com/dellanio/solanomusic/commit/91d89bf263feeafd62145b5e39295add0f3e18c2) · [PR #36](https://github.com/dellanio/solanomusic/pull/36) · [CI 52503844051](https://github.com/dellanio/solanomusic/actions/runs/52503844051) · [integracao-p0](integracao-p0.md) · [9b9f401e](https://github.com/dellanio/solanomusic/commit/9b9f401e0116e87c5e9df6c2d09b6bb80909cf01) · [PR #41](https://github.com/dellanio/solanomusic/pull/41) · [Ensaio complementar](entregas-i04.md) · [9e863f03](https://github.com/dellanio/solanomusic/commit/9e863f034d53c663151bba01824e1c97aa4619c6) · [PR #53](https://github.com/dellanio/solanomusic/pull/53) · [Retomada](drive-retomada.md) · [d0b1a492](https://github.com/dellanio/solanomusic/commit/d0b1a4924df0a38ad60ee8d3e0d41e57e5ab932d) · [PR #54](https://github.com/dellanio/solanomusic/pull/54)
- **Pendências** — Faltam contas Google do piloto, domínios e Drive autorizados e dispositivos reais.
- **Próxima ação** — Repetir I04 no ambiente de homologação, com dados de teste e consentimento.

## 57 · Conferir interfaces

**EM VALIDAÇÃO** · Dependências 12 13 14 15 39 47 48 56

- **Aceite** — Usar leitor de tela, teclado e um único toque sem arrastar. Concluir os cinco fluxos com foco visível, rótulos em português e zoom de 200%. Registrar exceções.
- **Testes** — Teclado, toque, 25 estados axe e zoom equivalente a 200%. Mais onze casos de correção da prova em 360, 720, 768, 1024 e 1440 px. · palette-viewport.browser com nove casos e acesso-rotacao.browser. Retorno do foco ao salvar edição pendente com Enter. Cinco larguras com mouse e teclado na figura ativa e no retorno à prova. Mais sete larguras na conferência local da barra. Sete testes em busca-legivel.browser.test cobrem o catálogo, as setas, a bandeja curta e a volta ao campo. Seis cenários de teclado em paleta-teclado.browser.test.ts, com seleção musical e janelas de 360, 768, 1024 e 1440 px. Cinco percursos de accessibility.browser.test.ts no Firefox e WebKit e dois controles de entrada e retorno em library-focus.browser.test.ts. Mais dez verificações em library-focus.browser.test.ts para filtros em cinco larguras, foco das fichas e falhas de validação e armazenamento.
- **Resultado** — [Importação por teclado](acessibilidade.md#retorno-à-pauta-após-importar) com retorno à pauta ao abrir ou cancelar, retorno a Exportar após baixar MIDI e três verificações de contraste sólido. 40 casos aprovados no grupo de regressão. O alerta abre o título da obra, do exercício ou o cabeçalho de origem, inclusive na segunda página e em títulos herdados. Enter e Esc devolvem o foco ao retorno à prova, mantendo parte e exercício. 37/37 casos no grupo de navegador da correção. A estrela conservou o foco entre 1440 e 360 px. Alt + Enter alternou o favorito sem alterar o projeto. A rotação conservou o foco na estrela e a busca por fermata. A geometria foi conferida em 11 tamanhos de janela. A confirmação na biblioteca e o título na criação recebem foco visível. Em 360 e 1440 px, o alerta recebeu foco, a ficha mudou e a confirmação antiga foi retirada. O rótulo Continuar identifica a obra aberta. Com o ponteiro sobre a semínima o contraste do foco subiu de 1,09 para 6,60. Em 1024 px o retorno à prova passou de três linhas para uma. Os 171 comandos aparecem em seis larguras. A busca preserva a coluna ao percorrer as estrelas e exibe o foco de Adagio na bandeja de 568 × 320 px. A navegação dos favoritos mantém a altura e a revisão. Ao remover um favorito, o foco segue na mesma coluna da paleta de origem ou volta à aba quando a lista esvazia. A biblioteca abre com foco antes da importação. Firefox e WebKit concluíram os cinco fluxos. Oito de dez análises ainda exigem conferir o contraste. Na biblioteca, a orientação fica disponível durante a busca. Após limpar filtros é possível redigitar. A ficha mantém o foco ao mudar de revisão e a falha de cota permite tentar novamente.
- **Evidências, commit e PR** — [Registro](foco-musical.md) · [CI 52310974946](https://github.com/dellanio/solanomusic/actions/runs/52310974946) · commit [82220378](https://github.com/dellanio/solanomusic/commit/82220378114b92efd6c1af9ef69d6bdfedcdb689) · [PR #29](https://github.com/dellanio/solanomusic/pull/29) · [foco-musical](foco-musical.md) · [d413a56e](https://github.com/dellanio/solanomusic/commit/d413a56e1fa4d7fab072d22160f0589135bce046) · [PR #41](https://github.com/dellanio/solanomusic/pull/41) · [Ensaio complementar](foco-impressao.md) · [c8c1f599](https://github.com/dellanio/solanomusic/commit/c8c1f59984d47e786761cebe1136d44596125477) · [6891a2f5](https://github.com/dellanio/solanomusic/commit/6891a2f5e1c943532ce163a95e0b70945fd9966a) · [PR #53](https://github.com/dellanio/solanomusic/pull/53) · [Bandeja e medições](bandeja-conjunto.md) · [d0798c92](https://github.com/dellanio/solanomusic/commit/d0798c921f4f8fe077f46edd9f7211fb6b55db60) · [PR #56](https://github.com/dellanio/solanomusic/pull/56) · [Rotação da bandeja](bandeja-conjunto.md#escrita-em-paisagem) · [212f8ecc](https://github.com/dellanio/solanomusic/commit/212f8ecc32a1e53bf840de4b734c12d5ff797302) · [PR #58](https://github.com/dellanio/solanomusic/pull/58) · [Edição local e impressão](edicao-pendente.md) · [42daffe0](https://github.com/dellanio/solanomusic/commit/42daffe01744b4fee5b9f71b579b3c386195641c) · [PR #60](https://github.com/dellanio/solanomusic/pull/60) · [Consulta da biblioteca](consulta-local.md) · [845d8ccb](https://github.com/dellanio/solanomusic/commit/845d8ccb5eec156e1f5d6aec1e19d98aa0d416d3) · [PR #63](https://github.com/dellanio/solanomusic/pull/63) · [Contraste com ponteiro](acessibilidade.md) · [Barra de retorno](foco-impressao.md) · [8ddc4880](https://github.com/dellanio/solanomusic/commit/8ddc488088ea80ff85bb36228b704bf3cd0bf201) · [41bcdb6f](https://github.com/dellanio/solanomusic/commit/41bcdb6fbca16938eda7034fbe858aae893d7d11) · [PR #67](https://github.com/dellanio/solanomusic/pull/67) · [Teclado e busca](busca-legivel.md) · [fc51a376](https://github.com/dellanio/solanomusic/commit/fc51a376eccf9818dcfb79956d21f8f775841068) · [PR #68](https://github.com/dellanio/solanomusic/pull/68) · [Favoritos e posição](acessibilidade.md#favoritos-e-posição-das-paletas) · [3486b7e1](https://github.com/dellanio/solanomusic/commit/3486b7e193289193334351d03c0f3d4df3c5294a) · [PR #69](https://github.com/dellanio/solanomusic/pull/69) · [Biblioteca](acessibilidade.md#foco-inicial-da-biblioteca) · [be7d5df4](https://github.com/dellanio/solanomusic/commit/be7d5df4e4624ff1ce4433abb08aeb8933cd3d08) · [CI 52607236879](https://github.com/dellanio/solanomusic/actions/runs/52607236879/job/162788034817) · [PR #75](https://github.com/dellanio/solanomusic/pull/75) · [Busca e organização](acessibilidade.md#busca-e-organização-da-biblioteca) · [5c340414](https://github.com/dellanio/solanomusic/commit/5c340414d4788b09a2aa9870074c65b2ce7ed02a) · [PR #76](https://github.com/dellanio/solanomusic/pull/76)
- **Pendências** — Tecnologia assistiva e dispositivos reais, revisão dos demais casos de contraste e retorno de foco nos cinco percursos.
- **Próxima ação** — Verificar o percurso completo com NVDA, VoiceOver e TalkBack, inclusive foco após corrigir um alerta de impressão.

## 58 · Medir resposta

**EM VALIDAÇÃO** · Dependências 35 41 56

- **Aceite** — Repetir a obra média 30 vezes por configuração. p95 de abertura até 4 s no notebook e 7 s no telefone. Nota visível em até 100 e 150 ms.
- **Testes** — tests/web/repintura.browser.test.ts, tests/web/previa-teclado.browser.test.ts e tools/qa/performance.ts, 30 vezes por condição e largura em execuções completas. SM-58 com 120 amostras de persistência no PR #54. Mais 120 tentativas locais e 120 no Actions na revisão anterior à bandeja. Mais duas séries locais de 120 inserções e comparação das leituras em quatro compassos com e sem TAB. Contagem das chamadas de diagramação e transição entre grade e prova em 360 px. Duas regressões de recarga e 30 pares por largura em origem HTTPS interceptada localmente.
- **Resultado** — O recibo local evita duplicar a partitura. Persistência automática a frio em 157,6 ms no p95. [Prova do PR #84](verificacao-84.md) · [8db32c4](https://github.com/dellanio/solanomusic/commit/8db32c4f6f0016300d6ef9ea4d3b39a102e69fbb) · [PR #84](https://github.com/dellanio/solanomusic/pull/84). Histórico anterior — [Repetição após corrigir o foco](desempenho.md#repetição-após-corrigir-o-foco) com 120 observações válidas. Os quatro grupos atenderam ao p95 local, com dois excessos individuais de inserção em 1440 px. Com 30 pares por largura no CI integrado, o maior p95 foi de 765,3 ms na abertura, 57,1 ms na inserção e 19,5 ms no salvamento da obra média. Com rede controlada, o maior p95 de confirmação foi 1.654,5 ms. Após a correção de foco, o ensaio local de recarga teve p95 de inserção de 83 ms em 1440 px e 255,9 ms em 360 px. A segunda condição ultrapassa a meta. Na rodada do PR #54, os maiores p95 entre as quatro condições de gravação foram 187,2 ms no rascunho e 1.626 ms na confirmação da conta. Na base do PR #55, o p95 local em 1440 px chegou a 117,7 ms. No Actions o maior p95 foi de 54,8 ms. Nas 120 medições do PR #56 o maior p95 de nota visível ficou em 43,9 ms a 360 px e 76,4 ms a 1440 px. A ordem de leitura das cabeças foi verificada. Após o agrupamento, a inserção local em 1440 px teve p95 de 100,2 ms na abertura e 96,9 ms na recarga. A edição compacta dispensa o cálculo prévio da prova. A impressão e as configurações usam a mesma revisão. A coleta interrompida na nona recarga foi excluída. A [correção do preparo](https://github.com/dellanio/solanomusic/commit/f380562a8bf4074fc387ace07b10677e551e2131) preserva a revisão gravada mesmo sem o marcador de sessão. No PR #60, com 30 pares por largura, o maior p95 da inserção foi 61,8 ms no Actions e 189,9 ms no executor local. Na nova série com 120 inserções válidas, os maiores p95 locais foram 1.002,4 ms para abrir, 70,9 ms para inserir e 23,8 ms para gravar.
- **Evidências, commit e PR** — [Registro](resposta-pauta.md) · [CI 52308896977](https://github.com/dellanio/solanomusic/actions/runs/52308896977) · commit [0f264a0e](https://github.com/dellanio/solanomusic/commit/0f264a0e780d0e6fd8f0c4ce142ce12717c5173e) · [PR #35](https://github.com/dellanio/solanomusic/pull/35) · [resposta-pauta](resposta-pauta.md) · [a7e13bba](https://github.com/dellanio/solanomusic/commit/a7e13bba20031f7beadf31ad06ab9f83393860f3) · [PR #35](https://github.com/dellanio/solanomusic/pull/35) · [CI 52311536641](https://github.com/dellanio/solanomusic/actions/runs/52311536641) · [integracao-p0](integracao-p0.md) · [7edac2f7](https://github.com/dellanio/solanomusic/commit/7edac2f776be41fd00e102e577bda4ccd5f38b81) · [PR #41](https://github.com/dellanio/solanomusic/pull/41) · [Capturas e medições](drive-retomada.md) · [bbaa73c4](https://github.com/dellanio/solanomusic/commit/bbaa73c4e78ed7c04d4ace5464b8fc1ffb947586) · [CI 52540624204](https://github.com/dellanio/solanomusic/actions/runs/52540624204) · [PR #55](https://github.com/dellanio/solanomusic/pull/55) · [Bandeja e medições](bandeja-conjunto.md) · [83f45fb7](https://github.com/dellanio/solanomusic/commit/83f45fb76c303ea0eea79e78509765d86c1171c7) · [PR #55](https://github.com/dellanio/solanomusic/pull/55) · [PR #56](https://github.com/dellanio/solanomusic/pull/56) · [a407795b](https://github.com/dellanio/solanomusic/commit/a407795b4a99b68356962d1687d95a9288cc6e08) · [CI 52548312229](https://github.com/dellanio/solanomusic/actions/runs/52548312229) · [Grade e ensaio integrado](grade-integrada.md) · [eece3b6f](https://github.com/dellanio/solanomusic/commit/eece3b6f38571555bb8230d16d72fe48995a91ad) · [PR #59](https://github.com/dellanio/solanomusic/pull/59) · [Edição local e impressão](edicao-pendente.md) · [0eef8f89](https://github.com/dellanio/solanomusic/commit/0eef8f89cd9cac08c6d930f49fdf65d32a6de3f3) · [PR #60](https://github.com/dellanio/solanomusic/pull/60) · [Nova série de desempenho](https://github.com/dellanio/solanomusic/actions/runs/52558903574) · [Recarga em origem estável](desempenho.md#recarga-em-origem-estável) · [123effba](https://github.com/dellanio/solanomusic/commit/123effbab61de16e1bfe379521d67b2ec600dc08) · [PR #72](https://github.com/dellanio/solanomusic/pull/72)
- **Correção** — [Fechamento da prévia após a remoção](https://github.com/dellanio/solanomusic/commit/7c1d9c94658100d5752ea8053714eeeeccf5dde0) e [medições separadas](resposta-pauta.md).
- **Pendências** — Os picos locais em 360 e 1440 px exigem medições nos aparelhos de referência. A série histórica com 24 pares segue excluída.
- **Próxima ação** — Repetir a matriz de 30 tentativas no notebook e telefone de referência com a versão integrada e rede controlada.

## 59 · Medir áudio e custo

**EM VALIDAÇÃO** · Dependências 55 58

- **Aceite** — Tocar por cinco minutos. Medir 30 renderizações de três minutos. Sem cortes audíveis no modo leve. MP3 em até 90 s no p95 fora da fila. Anotar custo por minuto.
- **Testes** — tools/qa/audio-service.sh, tests/workers/audio, FFmpeg, medição de processo e 13 controles no LibreOffice. Medição local de volume das três escalas e testes de controle, além da prova de áudio de audio.md
- **Resultado** — A série concorrente com 294 testes web atingiu p95 de 18,197 s e o serviço de referência 14,677 s. [Prova do PR #84](verificacao-84.md) · [8db32c4](https://github.com/dellanio/solanomusic/commit/8db32c4f6f0016300d6ef9ea4d3b39a102e69fbb) · [PR #84](https://github.com/dellanio/solanomusic/pull/84). Histórico anterior — Em 30 entregas a referência de 1 vCPU e 2 GiB atingiu p95 de 12,306 s fora da fila. A contagem de cinco minutos não comprova ausência de cortes audíveis. Faltam escuta humana e tarifas verificadas. Com uma CPU e 2 GiB, o ensaio do PR #58 mediu p95 de renderização de 12,165 s e custo monetário ainda indeterminado.
- **Evidências, commit e PR** — [Registro](audio.md) · [CI 52276892453](https://github.com/dellanio/solanomusic/actions/runs/52276892453) · commit [3a8a5d4d](https://github.com/dellanio/solanomusic/commit/3a8a5d4d1cdbe37663161f6817b9122a939cd41e) · [PR #12](https://github.com/dellanio/solanomusic/pull/12) · [integracao-p0](integracao-p0.md) · [7edac2f7](https://github.com/dellanio/solanomusic/commit/7edac2f776be41fd00e102e577bda4ccd5f38b81) · [PR #41](https://github.com/dellanio/solanomusic/pull/41) · [Grade e ensaio integrado](grade-integrada.md) · [6ad398ac](https://github.com/dellanio/solanomusic/commit/6ad398ac8929a03f05fcb8f515120f747bc3e065) · [PR #58](https://github.com/dellanio/solanomusic/pull/58)
- **Pendências** — Sem fatura do serviço gerenciado, sem escuta humana ou garantia de capacidade sob concorrência real.
- **Próxima ação** — Aplicar tarifas verificadas do ambiente contratado, validar armazenamento e confirmar escuta contínua com músico.

## 60 · Auditar a recuperação

**EM VALIDAÇÃO** · Dependências 26 27 28 32 33 34 35

- **Aceite** — Aplicar I01 a I05 e I11 com rede instável e contas distintas. Os seis casos passam sem perda, exposição ou duplicação. Restaurar um backup em ambiente isolado.
- **Testes** — I01–I05, I11, restauração entre emuladores, inicialização da API sem credenciais e prova da imagem privada. Troca do conteúdo de r1 entre titulares sintéticos antes da transferência, com operação indicada e com consulta pelo número. Quatro casos de limpeza com recibo incompleto ou divergente em tests/api/privacy/history.test.ts.
- **Resultado** — O leitor de rascunhos recupera IDs hexadecimais no formato antigo sem regenerar a operação. O teste em IndexedDB simulado confirma a revisão e isola IDs malformados. Em 30/12/2026, na [main 98b2cdc](https://github.com/dellanio/solanomusic/commit/98b2cdcfceae93613decb3e0c982723d706851c7), os cinco casos condicionais passaram localmente. Foram quatro em `tests/api/firestore.emulator.test.ts` e um em `tests/api/recovery.emulator.test.ts`, executado por `node tools/qa/recuperacao.mjs` em duas instâncias isoladas. Origem em 11.159 ms e destino em 10.111 ms, incluindo inicialização, com remoção do diretório temporário. Mais 16/16 casos de conta e continuidade passaram no Chromium 158. Ambiente sintético `demo-solano`, Firebase CLI 15.40.0, Firestore 1.22.0 e Java 21. Esses tempos não medem recuperação em produção. Na rodada anterior, os 18 testes dos emuladores passaram, inclusive retomada de PDF, MIDI e MP3. A restauração isolada conferiu dois titulares, histórico r1 a r4, seleções esparsas e descarte. Faltam contas e dispositivos autorizados, retenção real e prova dos prazos de recuperação da infraestrutura. A imagem isolada respondeu sem credenciais após a correção da inicialização. O acesso anônimo aos dados continuou bloqueado. No ensaio em memória, a limpeza preservou a revisão atual e a nomeada sem excluir recibos ambíguos.
- **Evidências, commit e PR** — [Registro](recuperacao-operacional.md) · [CI 52308911733](https://github.com/dellanio/solanomusic/actions/runs/52308911733) · commit [3f2014e8](https://github.com/dellanio/solanomusic/commit/3f2014e845a4cbd0c72b72bbf1c3d94716e02b77) · [PR #34](https://github.com/dellanio/solanomusic/pull/34) · [recuperacao-operacional](recuperacao-operacional.md) · [de0f37db](https://github.com/dellanio/solanomusic/commit/de0f37db184406314e81819a8259e28be76ae35b) · [PR #34](https://github.com/dellanio/solanomusic/pull/34) · [CI 52310986540](https://github.com/dellanio/solanomusic/actions/runs/52310986540) · [integracao-p0](integracao-p0.md) · [cacb7e6d](https://github.com/dellanio/solanomusic/commit/cacb7e6da460f8394d5405d551f5f95fab49c7f2) · [PR #41](https://github.com/dellanio/solanomusic/pull/41) · [9e863f03](https://github.com/dellanio/solanomusic/commit/9e863f034d53c663151bba01824e1c97aa4619c6) · [PR #53](https://github.com/dellanio/solanomusic/pull/53) · [Recibos antigos](recuperacao-operacional.md) · [e9c7ddd4](https://github.com/dellanio/solanomusic/commit/e9c7ddd400a2ff527ab4d3a03180285981b27e9a) · [PR #65](https://github.com/dellanio/solanomusic/pull/65) · [Reenvio](recuperacao-e-historico.md#quando-a-confirmação-se-perde) · [0c991ce6](https://github.com/dellanio/solanomusic/commit/0c991ce645010eaeb288285ffb5185b0fc654ff6) · [PR #77](https://github.com/dellanio/solanomusic/pull/77)
- **Pendências** — São contas sintéticas. Não há comprovação de retenção, perda máxima de dados ou prazo de restauração da infraestrutura. OAuth, Drive de homologação e aparelhos reais pendentes.
- **Próxima ação** — Repetir a recuperação com cópias autorizadas em homologação, fixar a referência por titular antes de transferir e medir perda de dados e prazo real.

## 61 · Verificar direitos

**EM VALIDAÇÃO** · Dependências 36 44 45 55

- **Aceite** — Associar código, fontes, timbres e conversores às respectivas licenças. Nenhum ativo sem autorização na distribuição. Remover leitor ou amostra pendente e testar o substituto.
- **Testes** — tools/qa/pdf-fonts.test, licenses.test, tests/web/licenses.browser, reconstrução de fontes, Docker e leituras de PDF. Seleção da revisão, verificação dos objetos, repetição em pasta descartável e exportação com módulo substituído em Chromium offline. Mais 32 verificações de origem, inventário, PDF e remontagem, incluindo remoção, duplicação e troca de objetos. Mais 11 testes de tabela e PDF repetidos sem o JavaScript do fontkit. Adoção no Orca com 19 testes, 8 repetidos sem o JavaScript do leitor anterior, comparação dos dois HTMLs e ensaio na imagem privada. Oito testes de avisos de compilação e vinte testes de fontes, preparação e remontagem. Mais dois testes sobre as sete edições sem aviso na raiz e os cabeçalhos encontrados. Conferência dos 99 arquivos do módulo ES e execução isolada dos geradores de Unicode. Quatro controles UMD em tools/qa/fontkit-umd.test.ts e observação do Rollup sem rede.
- **Resultado** — A compilação usa a tabela verificada em todos os ambientes. O pacote antigo ficou restrito à perícia histórica. [Prova do PR #84](verificacao-84.md) · [8db32c4](https://github.com/dellanio/solanomusic/commit/8db32c4f6f0016300d6ef9ea4d3b39a102e69fbb) · [PR #84](https://github.com/dellanio/solanomusic/pull/84). Histórico anterior — A regressão automática compara caminho, versão, licença e opcionalidade das 300 entradas de produção com o lockfile. Na revisão f8a6756a, 12 testes de origem e remontagem passaram com as fontes locais verificadas do codificador. A prova não inclui nova compilação Docker nem aprovação de distribuição. A auditoria reproduziu o codec e restringiu o fontkit à compilação. A distribuição depende da revisão de avisos transitivos, da origem da ferramenta e da oferta do material aos destinatários. A prova utilizou 235 arquivos do editor e 40 do codificador. A exportação original e a adaptada produziram o mesmo MP3. A repetição encontrou os 32 registros nos avisos e recompôs quatro módulos JS. A auditoria do pacote continua reprovada por 12 diferenças. A leitura independente reproduziu 2.483.425 bytes de métricas e contornos, os dois HTMLs e a página de controle nos dois leitores. A preparação do Orca e a construção da imagem agora usam FontTools e Brotli. Na nova remontagem com 239 arquivos do editor e 40 do codificador os dois caminhos geraram HTMLs idênticos. Os três avisos de FontTools e Brotli coincidem com a origem. O editor e a impressão mantiveram os mesmos bytes com a nova conferência. Os sete manifestos coincidem com o inventário. Há correspondência direta para 23 dos 42 módulos dessas edições. A prova complementar cobriu os 19 arquivos gerados e mais três de Unicode. Dos 99 arquivos, 77 têm correspondência direta, 21 foram recompilados e um foi reproduzido por transformação textual. As revisões de codepoints 1.2.1 e 1.3.0 coincidem com 13 arquivos cada das bases Unicode 8 e 12. A UMD preservou 99 módulos comuns e incorporou 16 de pako 1.0.11. Os avisos MIT e Zlib acompanham o kit.
- **Evidências, commit e PR** — [Registro](fontkit.md) · [CI 52274236725](https://github.com/dellanio/solanomusic/actions/runs/52274236725) · commit [71b0fa17](https://github.com/dellanio/solanomusic/commit/71b0fa178f53984c08d64da05253c66815f75512) · [PR #9](https://github.com/dellanio/solanomusic/pull/9) · [integracao-p0](integracao-p0.md) · [7edac2f7](https://github.com/dellanio/solanomusic/commit/7edac2f776be41fd00e102e577bda4ccd5f38b81) · [PR #41](https://github.com/dellanio/solanomusic/pull/41) · [Remontagem](remontagem.md) · [02890461](https://github.com/dellanio/solanomusic/commit/0289046173d60e7c830619b2963883c94b500730) · [CI 52545141442](https://github.com/dellanio/solanomusic/actions/runs/52545141442) · [PR #55](https://github.com/dellanio/solanomusic/pull/55) · [Conferência dos avisos](fontkit.md#resultado-da-nova-coleta) · [9a5eda8e](https://github.com/dellanio/solanomusic/commit/9a5eda8eaddd7b111fefe028ed0d19eec544b727) · [PR #57](https://github.com/dellanio/solanomusic/pull/57) · [Auditoria com divergências](https://github.com/dellanio/solanomusic/actions/runs/52549126472/job/162586530655) · [Prova independente](tabela-pdf.md) · [abd324a4](https://github.com/dellanio/solanomusic/commit/abd324a4754f1bb1b714fcb15388cd50e5e120f1) · [PR #61](https://github.com/dellanio/solanomusic/pull/61) · [Adoção no Orca](tabela-pdf.md) · [e9e7ce2b](https://github.com/dellanio/solanomusic/commit/e9e7ce2b74f169ebe7e4b496daa0f556ec4ba5eb) · [PR #66](https://github.com/dellanio/solanomusic/pull/66) · [Avisos dos leitores](tabela-pdf.md#conferência-dos-avisos-dos-leitores) · [3371a990](https://github.com/dellanio/solanomusic/commit/3371a99053d6d707eed91e9b31fe1244d809ff29) · [PR #70](https://github.com/dellanio/solanomusic/pull/70) · [Cabeçalhos](fontkit.md#cabeçalhos-dos-módulos-de-desenvolvimento) · [c2286ec6](https://github.com/dellanio/solanomusic/commit/c2286ec6b44e9ebd9aebc1354a3de3f6d3ef2dc7) · [PR #71](https://github.com/dellanio/solanomusic/pull/71) · [22 arquivos gerados](fontkit.md#prova-complementar-dos-22-arquivos-gerados) · [374c0f7e](https://github.com/dellanio/solanomusic/commit/374c0f7e802dd8025f22cfec746b34c4e3cf6131) · [Dados Unicode](fontkit.md#origem-dos-dados-de-caracteres) · [321e0d98](https://github.com/dellanio/solanomusic/commit/321e0d98285bc4246e70e6c588e72c537e754987) · [PR #73](https://github.com/dellanio/solanomusic/pull/73) · [UMD](fontkit.md#inventário-da-saída-umd) · [84f408e9](https://github.com/dellanio/solanomusic/commit/84f408e960bf015fc70e34368c72d7d8f0a28358) · [CI 52604006132](https://github.com/dellanio/solanomusic/actions/runs/52604006132/job/162776946653) · [PR #74](https://github.com/dellanio/solanomusic/pull/74)
- **Pendências** — Revisão de distribuição e atribuição de terceiros pelos responsáveis. A edição divergente foi retirada das dependências do editor e isolada na [auditoria histórica](../../tools/qa/historico/README.md).
- **Próxima ação** — Submeter os avisos UMD, os termos dos dados históricos e as divergências da publicação à revisão dos responsáveis pela distribuição.

## 62 · Conduzir piloto docente

**BLOQUEADA** · Dependências 01 57 60

- **Aceite** — Comparar o processo anterior com a folha de aula e a entrega. Pelo menos 3 de 4 docentes reduzem o tempo. Pelo menos 10 de 12 músicos concluem criar, editar e exportar sem ajuda.
- **Testes** — Roteiro de tarefas pareadas e cálculo privado em tools/qa/piloto.ts
- **Resultado** — 0/12 participantes do piloto. Ainda não é possível comprovar ganho de tempo em 3/4 docentes, conclusão sem ajuda em 10/12 músicos nem a primeira nota em 90 segundos.
- **Evidências, commit e PR** — [Registro](../research/piloto.md) · commit [bfce3c6f](https://github.com/dellanio/solanomusic/commit/bfce3c6f9001b01d70d0ebdddb2af91d2f88da67) · [PR #5](https://github.com/dellanio/solanomusic/pull/5)
- **Pendências** — Participantes voluntários e consentimento. SM-01 pendente, homologação de dispositivos e de conta em aberto.
- **Próxima ação** — Recrutar separadamente quatro iniciantes, quatro professores e quatro arranjadores após fechar condições de acesso.

## 63 · Revisar o lançamento

**CONCLUÍDA** · Dependências 57 58 59 60 61 62

- **Aceite** — Consolidar os 22 testes e as metas por plataforma. Registrar aprovação ou bloqueio por fluxo, responsável e nova prova. Toda pendência crítica impede o lançamento.
- **Testes** — Conferência do plano e do PDF, tools/qa/progresso.test.ts, matriz M01–M11 e I01–I11 e trabalhos individuais do Actions. Revisão do parecer após a prova de remontagem.
- **Resultado** — Decisão do piloto registrada como NÃO LIBERAR. A ata identifica os fluxos, responsáveis e novas provas necessárias. Concluir a decisão de bloqueio não aprova o lançamento nem a implantação. A prova técnica de troca do módulo não resolve a distribuição da edição nem as validações com usuários. A nova auditoria da ferramenta de PDF mantém a restrição de distribuição. A nova prova integrada manteve o piloto fechado.
- **Evidências, commit e PR** — [Registro](decisao.md) · commit [4105602d](https://github.com/dellanio/solanomusic/commit/4105602dba0f8524a09b77eb2a937c7a266e9d40) · [PR #5](https://github.com/dellanio/solanomusic/pull/5) · [integracao-p0](integracao-p0.md) · [cacb7e6d](https://github.com/dellanio/solanomusic/commit/cacb7e6da460f8394d5405d551f5f95fab49c7f2) · [PR #41](https://github.com/dellanio/solanomusic/pull/41) · [Remontagem](remontagem.md) · [02890461](https://github.com/dellanio/solanomusic/commit/0289046173d60e7c830619b2963883c94b500730) · [CI 52545141442](https://github.com/dellanio/solanomusic/actions/runs/52545141442) · [PR #55](https://github.com/dellanio/solanomusic/pull/55) · [Conferência dos avisos](fontkit.md#resultado-da-nova-coleta) · [9a5eda8e](https://github.com/dellanio/solanomusic/commit/9a5eda8eaddd7b111fefe028ed0d19eec544b727) · [PR #57](https://github.com/dellanio/solanomusic/pull/57) · [Auditoria com divergências](https://github.com/dellanio/solanomusic/actions/runs/52549126472/job/162586530655) · [Grade e ensaio integrado](grade-integrada.md) · [2e4744bf](https://github.com/dellanio/solanomusic/commit/2e4744bf705dd2f8bab8734d9b5e2277d16cbfab) · [PR #59](https://github.com/dellanio/solanomusic/pull/59)
- **Pendências** — Homologação de conta, provas instrumentais e de acessibilidade, distribuição, recuperação operacional e pilotos pendentes.
- **Próxima ação** — Reabrir a decisão quando houver novas evidências para as condições de [lançamento](decisao.md).

## 64 · Salvar automaticamente no Google Drive

**EM VALIDAÇÃO** · Dependências 24 25 26 28 29 31 32 33 34

- **Aceite** — Ativar, criar, editar offline, reabrir e reconectar. Testar conflito, revogação, troca de conta e desativação. Confirmar a revisão no mesmo arquivo sem duplicar, preservar edições externas e informar o estado e a hora da última confirmação. Manter a opção local.
- **Testes** — [Fila](../../tests/web/drive/autosave.test.ts) e [destino remoto](../../tests/web/drive/remote.test.ts). Validar a fila por titular e obra, permissão, pasta, revisão, edição concorrente e recuperação. Repetir I01–I05 e I11 no ambiente autorizado.
- **Resultado** — Salvamento opcional implementado com fila por conta, controle de revisão e recuperação por cópia. A aceitação de ponta a ponta depende da confirmação de conteúdo, pasta e versão no serviço real.
- **Evidências, commit e PR** — [Registro](execucao-autonoma.md) · [Telas de 360 a 1920 px](telas/sm64) · [fcc95f0](https://github.com/dellanio/solanomusic/commit/fcc95f01bb75a756816fe87da244b05d6ce5aa62) · [PR #83](https://github.com/dellanio/solanomusic/pull/83) · Base anterior ao adendo [dcdac5f](https://github.com/dellanio/solanomusic/commit/dcdac5ff962f0637e355408f0848df1e8f9ec084) · [PR #82](https://github.com/dellanio/solanomusic/pull/82)
- **Pendências** — OAuth, Picker e Drive em domínio autorizado, quota insuficiente, suspensão de acesso, conflito externo e reabertura em dois aparelhos.
- **Próxima ação** — Em homologação isolada, confrontar o arquivo baixado com a revisão confirmada antes e depois de uma interrupção e verificar isolamento ao sair da conta.
