# SolanoMusic · Plano de implementação 2.0 com adendo SM-64

**Objetivo** — Preparar uma folha de aula e um conjunto de ensaio no navegador, recuperar a revisão e entregar partes, PDF, MP3, MIDI, MusicXML e projeto editável. A primeira hipótese são professores que adaptam repertório. O acervo legado tem prova de viabilidade própria.

**Arquitetura** — Um núcleo musical determinístico com comandos reversíveis alimenta o desenho, o áudio e os arquivos. O servidor autoriza a revisão por UID, revalida os comandos e isola conversões. O Drive recebe uma cópia independente e consentida.

**Tecnologias propostas** — TypeScript, SVG e Web Audio. VexFlow em avaliação, OpenSheetMusicDisplay para leitura de referência. Firebase Auth, API em Cloud Run, Firestore para metadados, Cloud Storage privado, Google Identity Services e Drive API. Validadores music21 e Mido. Prova de áudio com FluidSynth e FFmpeg. Verificar licenças antes de incorporar recursos.

Base de 27/12/2026, ampliada em 31/12/2026 para 64 tarefas. Os caminhos propostos são históricos. Consulte o [progresso atual](qa/progresso.md) e a [execução da SM-64](qa/execucao-autonoma.md). A edição 2.0 original descreve as primeiras 63 tarefas. A especificação e as fontes completas estão em `solanomusic-especificacao.pdf` e `solanomusic-interativo.html`. Roteiro baseado no projeto público [obra/superpowers](https://github.com/obra/superpowers), seus guias de [definição](https://github.com/obra/superpowers/blob/main/skills/brainstorming/SKILL.md), [planos](https://github.com/obra/superpowers/blob/main/skills/writing-plans/SKILL.md) e [testes](https://github.com/obra/superpowers/blob/main/skills/test-driven-development/SKILL.md).

## Organização da execução

| Diretório proposto | Responsabilidade |
| --- | --- |
| `src/core/` | Frações, eventos, comandos e arquivo nativo. Não depende do DOM. |
| `src/layout/` | Mapa de objetos e sistemas, partes e paginação. |
| `src/web/` | Painéis, entrada, acessibilidade, áudio local, Google, cache e cópias Drive. |
| `src/api/` | Identidade, autorização, revisões condicionais e trabalhos com acesso restrito. |
| `src/workers/` | Leitura isolada, comparação de formatos e geração da entrega. |
| `tests/` | Testes espelhados por módulo. `tests/fixtures/` guarda amostras próprias e autorizadas. |
| `docs/research/` e `docs/qa/` | Evidências sem arquivos privados ou dados pessoais, com data, versão e decisão. |

1. Abrir 01 em paralelo com 02–07. Com o núcleo estável, conduzir 08–21, 22–35 e 43–45 em trilhas independentes, respeitando os pré-requisitos indicados. A primeira demonstração técnica usa 02–12 com o perfil docente provisório.
2. A partir da etapa 4, validar um perfil por ciclo. Testar o catálogo P0 completo antes de anunciá-lo. Integrar as saídas pela revisão, sem depender dos conversores experimentais.
3. Para cada tarefa de código, escrever primeiro um teste que falhe pelo motivo previsto. Implementar o menor comportamento útil e observar que passa. Repetir o ciclo para cada condição negativa, evitando misturar correções sem relação. Rever requisito e qualidade do código separadamente.
4. A cada mudança, executar a prova isolada e as regressões. Registrar um commit por resultado revisável, usando o assunto sugerido. Não publicar nem incluir credenciais ou arquivos de terceiros. Registrar o resultado, o ambiente e a versão. Tarefas de pesquisa permitem um resultado negativo documentado.
5. A decisão 63 examina **todas** as entregas, inclusive as que não dependem de outras para iniciar. A ausência de suporte experimental é aceitável se o leitor estiver desligado, com aviso claro de incompatibilidade.

## Preparação de teste

Na primeira tarefa TypeScript, preparar `package.json`, `tsconfig.json`, configuração estrita, Vitest e arquivo de dependências travadas. Na primeira tarefa web, configurar Playwright em `playwright.config.ts`, servidor local de testes e ambientes simulados. Os comandos pressupõem dependências instaladas e um aplicativo de teste. Erro de instalação, autorização ou caminho não comprova o comportamento esperado. Usar os emuladores para permissões e conflitos. Repetir a integração real em contas de homologação, em especial consentimento e Drive. Nunca usar dados de produção.

- **F01** em `tests/fixtures/empty-44.json` contém um compasso de 4/4 com duas vozes. Inserção racional no tempo 3, início 1/2 e duração 1/4 de semibreve.
- **F02** em `tests/fixtures/ensemble.json` contém seis partes, incluindo clarinete em Si bemol, sax, flauta, piano, voz e bateria. Incluir letra, cifra e uma revisão sucessora para testar a fila.
- **F03** em `tests/fixtures/lesson.json` contém quatro trechos de dois compassos, título curto, uma pauta por trecho, A4, margens de 15 mm e pauta de 7 mm.
- **F04** em `tests/fixtures/migration/` usa referências autorizadas com eventos de controle nos compassos 200, 201 e final, além de casos de letra, quiáltera, cifras, ornamentação e percussão. Projetos privados ficam em armazenamento de testes autorizado fora do Git.
- **F05** em `tests/fixtures/identity.json` modela duas contas fictícias A e B, revisão 18 na conta, 16 no Drive e um rascunho local pendente. Incluir dois pedidos com o mesmo identificador.
- **F06** em `tests/fixtures/load.json` descreve 12 pautas, 120 compassos e 10 mil eventos. Rodar em notebook de 8 GB e telefone de 4 GB, rede de 10 Mbit/s e 80 ms de latência. Registrar pelo menos 30 observações por cenário, cache frio e aquecido separados.

## Revisão independente

- [ ] A seleção ainda identifica o mesmo evento depois de repaginar ou recolher a paleta.
- [ ] O modo de exibição não altera altura sonora nem ordem de execução.
- [ ] Não há perda silenciosa na conversão, troca de usuário ou restauração.
- [ ] Todos os destinos usam a revisão confirmada. Abrir os arquivos em leitores independentes.
- [ ] A pessoa conclui a tarefa por toque e teclado, sem depender de arraste ou cor. Há uma saída clara nos erros.

## 1 · Validar a proposta e o núcleo

Produto, engenharia e revisão musical. Confirmar o uso semanal antes de ampliar o catálogo. O núcleo deve funcionar em memória, sem depender de uma tela ou de contas externas.

### 01 · Entrevistar os três perfis

**Pré-requisitos** — Nenhum. **Registro** — `docs/research/segmentos.md` · roteiro de observação.

- [ ] Preparar a coleta com amostras autorizadas e registrar a condição inicial.
- [ ] Comparar a última tarefa real de 4 pessoas por perfil.
- [ ] **Critério de decisão** — Guardar 12 relatos anonimizados. Só manter a hipótese docente com uso semanal em pelo menos 3 de 4.
- [ ] Documentar os resultados, as limitações, o responsável e a decisão de avançar ou repetir. Revisar e registrar em `docs/research/segmentos.md`.

### 02 · Somar durações exatas

**Pré-requisitos** — Nenhum. **Amostra** — F01. **Contrato proposto** — `sum(values: Fraction[])`.

- [ ] Escrever em `tests/core/time.test.ts` a prova seguinte. Somar três valores 1/12 e rejeitar 1/0.
- [ ] Rodar `npx vitest run tests/core/time.test.ts` e confirmar a falha da asserção de comportamento.
- [ ] Criar ou ajustar `src/core/time.ts` para atender ao caso. **Aceite** — Resultado reduzido a 1/4. Denominador zero produz erro antes da gravação.
- [ ] Repetir `npx vitest run tests/core/time.test.ts`, obter sucesso e verificar regressões da etapa.
- [ ] Revisar os dois arquivos e registrar o resultado com o assunto `SM-02 Somar durações exatas`.

### 03 · Inserir no tempo 3

**Pré-requisitos** — 02. **Amostra** — F01. **Contrato proposto** — `insert(score, intent)`.

- [ ] Escrever em `tests/core/insert.test.ts` a prova seguinte. Em 4/4 vazio, inserir 1/4 no início 1/2 da voz 2.
- [ ] Rodar `npx vitest run tests/core/insert.test.ts` e confirmar a falha da asserção de comportamento.
- [ ] Criar ou ajustar `src/core/insert.ts` para atender ao caso. **Aceite** — Pausas 1/2 e 1/4 cercam a nota. A voz 1 permanece intacta. M01 e M03.
- [ ] Repetir `npx vitest run tests/core/insert.test.ts`, obter sucesso e verificar regressões da etapa.
- [ ] Revisar os dois arquivos e registrar o resultado com o assunto `SM-03 Inserir no tempo 3`.

### 04 · Desfazer um comando

**Pré-requisitos** — 03. **Amostra** — F01. **Contrato proposto** — `undo(state, operationId)`.

- [ ] Escrever em `tests/core/history.test.ts` a prova seguinte. Inserir um evento, desfazer e refazer.
- [ ] Rodar `npx vitest run tests/core/history.test.ts` e confirmar a falha da asserção de comportamento.
- [ ] Criar ou ajustar `src/core/history.ts` para atender ao caso. **Aceite** — O estado inicial é recuperado. Refazer preserva ID e produz um único ataque.
- [ ] Repetir `npx vitest run tests/core/history.test.ts`, obter sucesso e verificar regressões da etapa.
- [ ] Revisar os dois arquivos e registrar o resultado com o assunto `SM-04 Desfazer um comando`.

### 05 · Alternar a vista

**Pré-requisitos** — 03. **Amostra** — F02. **Contrato proposto** — `toWritten(pitch, profile)`.

- [ ] Escrever em `tests/core/pitch.test.ts` a prova seguinte. Exibir Dó4 real no clarinete em Si bemol.
- [ ] Rodar `npx vitest run tests/core/pitch.test.ts` e confirmar a falha da asserção de comportamento.
- [ ] Criar ou ajustar `src/core/pitch.ts` para atender ao caso. **Aceite** — Mostrar Ré4 escrito. Alternar duas vezes conserva MIDI 60 e a revisão. M08.
- [ ] Repetir `npx vitest run tests/core/pitch.test.ts`, obter sucesso e verificar regressões da etapa.
- [ ] Revisar os dois arquivos e registrar o resultado com o assunto `SM-05 Alternar a vista`.

### 06 · Reabrir o projeto

**Pré-requisitos** — 04, 05. **Amostra** — F02. **Contrato proposto** — `readProject(bytes)`.

- [ ] Escrever em `tests/core/archive.test.ts` a prova seguinte. Serializar vozes e vistas. Tentar manifesto de versão futura.
- [ ] Rodar `npx vitest run tests/core/archive.test.ts` e confirmar a falha da asserção de comportamento.
- [ ] Criar ou ajustar `src/core/archive.ts` para atender ao caso. **Aceite** — Restaurar IDs, eventos e quebras. Versão desconhecida preserva bytes e oferece diagnóstico.
- [ ] Repetir `npx vitest run tests/core/archive.test.ts`, obter sucesso e verificar regressões da etapa.
- [ ] Revisar os dois arquivos e registrar o resultado com o assunto `SM-06 Reabrir o projeto`.

### 07 · Escolher o desenho

**Pré-requisitos** — 05. **Amostra** — F02. **Contrato proposto** — `renderFixture(score, adapter)`.

- [ ] Escrever em `tests/layout/probe.test.ts` a prova seguinte. Desenhar piano, clarinete, letra e percussão no mesmo trecho.
- [ ] Rodar `npx vitest run tests/layout/probe.test.ts` e confirmar a falha da asserção de comportamento.
- [ ] Criar ou ajustar `src/layout/probe.ts` para atender ao caso. **Aceite** — Registrar custo e divergências. Cada cabeça visível é localizada pelo evento certo nos dois níveis de zoom.
- [ ] Repetir `npx vitest run tests/layout/probe.test.ts`, obter sucesso e verificar regressões da etapa.
- [ ] Revisar os dois arquivos e registrar o resultado com o assunto `SM-07 Escolher o desenho`.

**Demonstração da etapa 1** — Executar os casos M01, M03 e M08, reabrir uma cópia e repetir com o desenho desligado. Se houver diferença musical, corrigir o núcleo antes de avançar.

## 2a · Escrever com poucos controles

Experiência do usuário e equipe web. Começar com estado local de demonstração. A biblioteca real usa a sessão da etapa 3. Nenhum gesto de organização deve alterar uma nota.

### 08 · Criar pela biblioteca

**Pré-requisitos** — 06. **Amostra** — F01. **Contrato proposto** — `createFromPreset(profile)`.

- [ ] Escrever em `tests/web/library/newScore.spec.ts` a prova seguinte. Usar Nova partitura com um instrumento e padrões.
- [ ] Rodar `npx playwright test tests/web/library/newScore.spec.ts` e confirmar a falha da asserção de comportamento.
- [ ] Criar ou ajustar `src/web/library/newScore.ts` para atender ao caso. **Aceite** — Gerar oito compassos em 4/4 a 96 bpm. Cursor no tempo 1. Criar a primeira nota em até 90 s no piloto.
- [ ] Repetir `npx playwright test tests/web/library/newScore.spec.ts`, obter sucesso e verificar regressões da etapa.
- [ ] Revisar os dois arquivos e registrar o resultado com o assunto `SM-08 Criar pela biblioteca`.

### 09 · Selecionar por tempo

**Pré-requisitos** — 07, 08. **Amostra** — F01. **Contrato proposto** — `pick(point, layout, voice)`.

- [ ] Escrever em `tests/web/edit/hit.spec.ts` a prova seguinte. Clicar no tempo 3 a 100% e 200%, antes e depois de repaginar.
- [ ] Rodar `npx playwright test tests/web/edit/hit.spec.ts` e confirmar a falha da asserção de comportamento.
- [ ] Criar ou ajustar `src/web/edit/hit.ts` para atender ao caso. **Aceite** — As quatro tentativas retornam o mesmo compasso, voz e instante 1/2.
- [ ] Repetir `npx playwright test tests/web/edit/hit.spec.ts`, obter sucesso e verificar regressões da etapa.
- [ ] Revisar os dois arquivos e registrar o resultado com o assunto `SM-09 Selecionar por tempo`.

### 10 · Pré-visualizar oitava

**Pré-requisitos** — 09. **Amostra** — F01. **Contrato proposto** — `preview(intent, octave)`.

- [ ] Escrever em `tests/web/edit/preview.spec.ts` a prova seguinte. Digitar Mi4, subir uma oitava e cancelar.
- [ ] Rodar `npx playwright test tests/web/edit/preview.spec.ts` e confirmar a falha da asserção de comportamento.
- [ ] Criar ou ajustar `src/web/edit/preview.ts` para atender ao caso. **Aceite** — A prévia mostra Mi5. Cancelar mantém o original e não gera revisão. Confirmar insere uma nota.
- [ ] Repetir `npx playwright test tests/web/edit/preview.spec.ts`, obter sucesso e verificar regressões da etapa.
- [ ] Revisar os dois arquivos e registrar o resultado com o assunto `SM-10 Pré-visualizar oitava`.

### 11 · Fixar a paleta

**Pré-requisitos** — 09. **Amostra** — F01. **Contrato proposto** — `dock(panel, side)`.

- [ ] Escrever em `tests/web/workspace/dock.spec.ts` a prova seguinte. Arrastar a 24 px da borda e repetir usando só os botões.
- [ ] Rodar `npx playwright test tests/web/workspace/dock.spec.ts` e confirmar a falha da asserção de comportamento.
- [ ] Criar ou ajustar `src/web/workspace/dock.ts` para atender ao caso. **Aceite** — O encaixe é equivalente. Esc cancela o arraste, sem gravar comando musical.
- [ ] Repetir `npx playwright test tests/web/workspace/dock.spec.ts`, obter sucesso e verificar regressões da etapa.
- [ ] Revisar os dois arquivos e registrar o resultado com o assunto `SM-11 Fixar a paleta`.

### 12 · Recuperar a bandeja

**Pré-requisitos** — 11. **Amostra** — F01. **Contrato proposto** — `restore(viewport, panels)`.

- [ ] Escrever em `tests/web/workspace/tray.spec.ts` a prova seguinte. Reduzir a largura de 1024 para 360 px e restaurar.
- [ ] Rodar `npx playwright test tests/web/workspace/tray.spec.ts` e confirmar a falha da asserção de comportamento.
- [ ] Criar ou ajustar `src/web/workspace/tray.ts` para atender ao caso. **Aceite** — Bandeja acessível, foco preservado, seleção visível e alvos de 44 px. Posição fora do projeto.
- [ ] Repetir `npx playwright test tests/web/workspace/tray.spec.ts`, obter sucesso e verificar regressões da etapa.
- [ ] Revisar os dois arquivos e registrar o resultado com o assunto `SM-12 Recuperar a bandeja`.

### 13 · Aplicar acento em lote

**Pré-requisitos** — 04, 09. **Amostra** — F01. **Contrato proposto** — `accent(eventIds)`.

- [ ] Escrever em `tests/web/edit/accent.spec.ts` a prova seguinte. Marcar quatro notas por clique e por símbolo arrastado.
- [ ] Rodar `npx playwright test tests/web/edit/accent.spec.ts` e confirmar a falha da asserção de comportamento.
- [ ] Criar ou ajustar `src/web/edit/accent.ts` para atender ao caso. **Aceite** — As mesmas quatro recebem acentos. Soltar fora não altera nada. Um desfazer remove os quatro.
- [ ] Repetir `npx playwright test tests/web/edit/accent.spec.ts`, obter sucesso e verificar regressões da etapa.
- [ ] Revisar os dois arquivos e registrar o resultado com o assunto `SM-13 Aplicar acento em lote`.

### 14 · Buscar um comando

**Pré-requisitos** — 08. **Amostra** — F01. **Contrato proposto** — `findCommand(term, focus)`.

- [ ] Escrever em `tests/web/workspace/commands.spec.ts` a prova seguinte. Buscar “anacruze” e usar um atalho durante a escrita de letra.
- [ ] Rodar `npx playwright test tests/web/workspace/commands.spec.ts` e confirmar a falha da asserção de comportamento.
- [ ] Criar ou ajustar `src/web/workspace/commands.ts` para atender ao caso. **Aceite** — Busca oferece Anacruse. A digitação na letra não insere nota nem aciona atalho.
- [ ] Repetir `npx playwright test tests/web/workspace/commands.spec.ts`, obter sucesso e verificar regressões da etapa.
- [ ] Revisar os dois arquivos e registrar o resultado com o assunto `SM-14 Buscar um comando`.

**Demonstração do editor** — Com um teclado sem bloco numérico e depois com toque, criar uma obra, selecionar o terceiro tempo, aplicar e desfazer um acento. Medir a primeira nota a partir da biblioteca.

## 2b · Adaptar a música para uma aula

Revisão musical e equipe web. Cada comando deve preservar as demais vozes e poder ser desfeito em uma operação. Reaplicar os testes após salvar e abrir.

### 15 · Acrescentar anacruse

**Pré-requisitos** — 03, 04. **Amostra** — F01. **Contrato proposto** — `addPickup(score, length)`.

- [ ] Escrever em `tests/core/pickup.test.ts` a prova seguinte. Adicionar 1/16 a uma obra já preenchida.
- [ ] Rodar `npx vitest run tests/core/pickup.test.ts` e confirmar a falha da asserção de comportamento.
- [ ] Criar ou ajustar `src/core/pickup.ts` para atender ao caso. **Aceite** — O primeiro compasso parcial aceita só 1/16. Seguintes e fórmula 4/4 intactos. M02.
- [ ] Repetir `npx vitest run tests/core/pickup.test.ts`, obter sucesso e verificar regressões da etapa.
- [ ] Revisar os dois arquivos e registrar o resultado com o assunto `SM-15 Acrescentar anacruse`.

### 16 · Distinguir ligaduras

**Pré-requisitos** — 03, 04. **Amostra** — F01. **Contrato proposto** — `connect(a, b, kind)`.

- [ ] Escrever em `tests/core/ties.test.ts` a prova seguinte. Ligar duas notas de mesma altura de dois modos.
- [ ] Rodar `npx vitest run tests/core/ties.test.ts` e confirmar a falha da asserção de comportamento.
- [ ] Criar ou ajustar `src/core/ties.ts` para atender ao caso. **Aceite** — Prolongamento gera um ataque, expressão gera dois. Remover âncora sinaliza vínculo inválido. M04.
- [ ] Repetir `npx vitest run tests/core/ties.test.ts`, obter sucesso e verificar regressões da etapa.
- [ ] Revisar os dois arquivos e registrar o resultado com o assunto `SM-16 Distinguir ligaduras`.

### 17 · Copiar uma tercina

**Pré-requisitos** — 03, 04. **Amostra** — F01. **Contrato proposto** — `copyRegion(selection, target)`.

- [ ] Escrever em `tests/core/region.test.ts` a prova seguinte. Copiar o segundo tempo numa voz diferente e repetir com grupo incompleto.
- [ ] Rodar `npx vitest run tests/core/region.test.ts` e confirmar a falha da asserção de comportamento.
- [ ] Criar ou ajustar `src/core/region.ts` para atender ao caso. **Aceite** — Tercina inteira mantém 3 para 2 e duração total. Grupo cortado pede decisão. M05.
- [ ] Repetir `npx vitest run tests/core/region.test.ts`, obter sucesso e verificar regressões da etapa.
- [ ] Revisar os dois arquivos e registrar o resultado com o assunto `SM-17 Copiar uma tercina`.

### 18 · Ancorar estrofes

**Pré-requisitos** — 09, 16. **Amostra** — F02. **Contrato proposto** — `assignLyrics(voice, verse, text)`.

- [ ] Escrever em `tests/core/lyrics.test.ts` a prova seguinte. Colar duas estrofes com hífen, melisma e pausas.
- [ ] Rodar `npx vitest run tests/core/lyrics.test.ts` e confirmar a falha da asserção de comportamento.
- [ ] Criar ou ajustar `src/core/lyrics.ts` para atender ao caso. **Aceite** — Sílabas pulam pausas e permanecem no evento correspondente ao repaginar. M11.
- [ ] Repetir `npx vitest run tests/core/lyrics.test.ts`, obter sucesso e verificar regressões da etapa.
- [ ] Revisar os dois arquivos e registrar o resultado com o assunto `SM-18 Ancorar estrofes`.

### 19 · Transpor cifras

**Pré-requisitos** — 05, 09. **Amostra** — F02. **Contrato proposto** — `transposeChord(chord, interval)`.

- [ ] Escrever em `tests/core/harmony.test.ts` a prova seguinte. Transpor Ré/Fá sustenido um tom acima e incluir texto livre.
- [ ] Rodar `npx vitest run tests/core/harmony.test.ts` e confirmar a falha da asserção de comportamento.
- [ ] Criar ou ajustar `src/core/harmony.ts` para atender ao caso. **Aceite** — Mi/Sol sustenido no resultado. O texto livre fica intacto e marcado para revisão.
- [ ] Repetir `npx vitest run tests/core/harmony.test.ts`, obter sucesso e verificar regressões da etapa.
- [ ] Revisar os dois arquivos e registrar o resultado com o assunto `SM-19 Transpor cifras`.

### 20 · Criar e ordenar blocos

**Pré-requisitos** — 04, 08. **Amostra** — F03. **Contrato proposto** — `moveBlock(id, index)`.

- [ ] Escrever em `tests/web/sheet/blocks.spec.ts` a prova seguinte. Duplicar um trecho e mover o quarto para o início.
- [ ] Rodar `npx playwright test tests/web/sheet/blocks.spec.ts` e confirmar a falha da asserção de comportamento.
- [ ] Criar ou ajustar `src/web/sheet/blocks.ts` para atender ao caso. **Aceite** — IDs distintos, numeração de 1 a 4 e ordem correta. Desfazer preserva o conteúdo de todos.
- [ ] Repetir `npx playwright test tests/web/sheet/blocks.spec.ts`, obter sucesso e verificar regressões da etapa.
- [ ] Revisar os dois arquivos e registrar o resultado com o assunto `SM-20 Criar e ordenar blocos`.

### 21 · Provar a folha A4

**Pré-requisitos** — 07, 20. **Amostra** — F03. **Contrato proposto** — `fitBlocks(blocks, paper)`.

- [ ] Escrever em `tests/layout/worksheet.test.ts` a prova seguinte. Dispor quatro trechos de dois compassos. Acrescentar conteúdo que não caiba.
- [ ] Rodar `npx vitest run tests/layout/worksheet.test.ts` e confirmar a falha da asserção de comportamento.
- [ ] Criar ou ajustar `src/layout/worksheet.ts` para atender ao caso. **Aceite** — Com margens de 15 mm e pauta de 7 mm, o caso curto cabe. No caso longo, avisar o primeiro excedente.
- [ ] Repetir `npx vitest run tests/layout/worksheet.test.ts`, obter sucesso e verificar regressões da etapa.
- [ ] Revisar os dois arquivos e registrar o resultado com o assunto `SM-21 Provar a folha A4`.

**Demonstração para o professor** — A professora monta uma folha e altera um único exercício. Reordenar ou imprimir a folha não muda as notas dos exercícios restantes. Conferir a numeração após a troca.

## 3a · Confiar na conta e recuperar alterações

Equipe web e serviços. Este conjunto pode avançar após a etapa 1. Usar dois usuários de teste, duas abas, um aparelho confiável e outro compartilhado.

### 22 · Entrar com Google

**Pré-requisitos** — 06. **Amostra** — F05. **Contrato proposto** — `signInGoogle()`.

- [ ] Escrever em `tests/web/auth/session.spec.ts` a prova seguinte. Cancelar a primeira tentativa e concluir a segunda pelo Firebase.
- [ ] Rodar `npx playwright test tests/web/auth/session.spec.ts` e confirmar a falha da asserção de comportamento.
- [ ] Criar ou ajustar `src/web/auth/session.ts` para atender ao caso. **Aceite** — Uma sessão ativa, biblioteca do usuário certo, sem solicitar Drive. I01.
- [ ] Repetir `npx playwright test tests/web/auth/session.spec.ts`, obter sucesso e verificar regressões da etapa.
- [ ] Revisar os dois arquivos e registrar o resultado com o assunto `SM-22 Entrar com Google`.

### 23 · Isolar proprietários

**Pré-requisitos** — 22. **Amostra** — F05. **Contrato proposto** — `authorize(uid, scoreId)`.

- [ ] Escrever em `tests/api/scores/access.test.ts` a prova seguinte. Tentar ler obra de A com sessão B e com sessão vencida.
- [ ] Rodar `npx vitest run tests/api/scores/access.test.ts` e confirmar a falha da asserção de comportamento.
- [ ] Criar ou ajustar `src/api/scores/access.ts` para atender ao caso. **Aceite** — B não vê título, revisão ou objeto. Sessão vencida pede autenticação. I05.
- [ ] Repetir `npx vitest run tests/api/scores/access.test.ts`, obter sucesso e verificar regressões da etapa.
- [ ] Revisar os dois arquivos e registrar o resultado com o assunto `SM-23 Isolar proprietários`.

### 24 · Gravar revisão

**Pré-requisitos** — 23. **Amostra** — F05. **Contrato proposto** — `append(base, operationId, commands)`.

- [ ] Escrever em `tests/api/scores/revision.test.ts` a prova seguinte. Enviar duas vezes a mesma operação e depois alterar a base.
- [ ] Rodar `npx vitest run tests/api/scores/revision.test.ts` e confirmar a falha da asserção de comportamento.
- [ ] Criar ou ajustar `src/api/scores/revision.ts` para atender ao caso. **Aceite** — Só uma revisão para o mesmo pedido. Base antiga com operação nova devolve 409.
- [ ] Repetir `npx vitest run tests/api/scores/revision.test.ts`, obter sucesso e verificar regressões da etapa.
- [ ] Revisar os dois arquivos e registrar o resultado com o assunto `SM-24 Gravar revisão`.

### 25 · Recuperar rascunho

**Pré-requisitos** — 06, 24. **Amostra** — F05. **Contrato proposto** — `recover(uid, projectId)`.

- [ ] Escrever em `tests/web/storage/draft.spec.ts` a prova seguinte. Perder a rede após editar e fechar após confirmação local.
- [ ] Rodar `npx playwright test tests/web/storage/draft.spec.ts` e confirmar a falha da asserção de comportamento.
- [ ] Criar ou ajustar `src/web/storage/draft.ts` para atender ao caso. **Aceite** — No aparelho confiável, recuperar a última edição. Reconectar grava uma vez. I02.
- [ ] Repetir `npx playwright test tests/web/storage/draft.spec.ts`, obter sucesso e verificar regressões da etapa.
- [ ] Revisar os dois arquivos e registrar o resultado com o assunto `SM-25 Recuperar rascunho`.

### 26 · Resolver duas abas

**Pré-requisitos** — 24, 25. **Amostra** — F05. **Contrato proposto** — `resolveConflict(local, remote)`.

- [ ] Escrever em `tests/web/storage/conflict.spec.ts` a prova seguinte. Editar a mesma base em duas abas, salvar uma após a outra.
- [ ] Rodar `npx playwright test tests/web/storage/conflict.spec.ts` e confirmar a falha da asserção de comportamento.
- [ ] Criar ou ajustar `src/web/storage/conflict.ts` para atender ao caso. **Aceite** — Comparação mostra ambas. Criar cópia não substitui a primeira. I03.
- [ ] Repetir `npx playwright test tests/web/storage/conflict.spec.ts`, obter sucesso e verificar regressões da etapa.
- [ ] Revisar os dois arquivos e registrar o resultado com o assunto `SM-26 Resolver duas abas`.

### 27 · Restaurar o histórico

**Pré-requisitos** — 24. **Amostra** — F05. **Contrato proposto** — `restore(scoreId, from, base)`.

- [ ] Escrever em `tests/api/scores/restore.test.ts` a prova seguinte. Restaurar revisão 2 quando a última é 5.
- [ ] Rodar `npx vitest run tests/api/scores/restore.test.ts` e confirmar a falha da asserção de comportamento.
- [ ] Criar ou ajustar `src/api/scores/restore.ts` para atender ao caso. **Aceite** — Cria a 6 com conteúdo da 2. A 5 permanece disponível. I11.
- [ ] Repetir `npx vitest run tests/api/scores/restore.test.ts`, obter sucesso e verificar regressões da etapa.
- [ ] Revisar os dois arquivos e registrar o resultado com o assunto `SM-27 Restaurar o histórico`.

### 28 · Sair em aparelho comum

**Pré-requisitos** — 22, 25. **Amostra** — F05. **Contrato proposto** — `clearSession(uid)`.

- [ ] Escrever em `tests/web/storage/signout.spec.ts` a prova seguinte. Sair de A, entrar como B e voltar pelo histórico do navegador.
- [ ] Rodar `npx playwright test tests/web/storage/signout.spec.ts` e confirmar a falha da asserção de comportamento.
- [ ] Criar ou ajustar `src/web/storage/signout.ts` para atender ao caso. **Aceite** — Não expor rascunho, miniatura ou nomes de A. Avisar sobre pendências antes de apagar. I05.
- [ ] Repetir `npx playwright test tests/web/storage/signout.spec.ts`, obter sucesso e verificar regressões da etapa.
- [ ] Revisar os dois arquivos e registrar o resultado com o assunto `SM-28 Sair em aparelho comum`.

**Demonstração de recuperação** — Desligar a rede durante a aula. Reabrir a versão local confirmada, religar e tentar gravar a partir de uma base antiga. A versão da outra aba deve continuar acessível.

## 3b · Entregar uma cópia no Drive

Integrações e qualidade. Testar o consentimento com contas de homologação. Provar que o arquivo é editável em um segundo dispositivo e que uma falha no Drive não afeta a biblioteca.

### 29 · Pedir acesso ao Drive

**Pré-requisitos** — 22. **Amostra** — F05. **Contrato proposto** — `requestDriveFile()`.

- [ ] Escrever em `tests/web/drive/authorize.spec.ts` a prova seguinte. Escolher Drive, negar o pedido, criar outra obra.
- [ ] Rodar `npx playwright test tests/web/drive/authorize.spec.ts` e confirmar a falha da asserção de comportamento.
- [ ] Criar ou ajustar `src/web/drive/authorize.ts` para atender ao caso. **Aceite** — Continuar salvando na conta e baixando localmente. Solicitar apenas drive.file ao reconectar. I01.
- [ ] Repetir `npx playwright test tests/web/drive/authorize.spec.ts`, obter sucesso e verificar regressões da etapa.
- [ ] Revisar os dois arquivos e registrar o resultado com o assunto `SM-29 Pedir acesso ao Drive`.

### 30 · Preparar a cópia

**Pré-requisitos** — 06, 29. **Amostra** — F05. **Contrato proposto** — `prepareDriveCopy(revision)`.

- [ ] Escrever em `tests/web/drive/package.spec.ts` a prova seguinte. Gerar a cópia da revisão 18 e inspecionar o manifesto.
- [ ] Rodar `npx playwright test tests/web/drive/package.spec.ts` e confirmar a falha da asserção de comportamento.
- [ ] Criar ou ajustar `src/web/drive/package.ts` para atender ao caso. **Aceite** — Projeto inclui perfis e partes. Nenhum token, acesso a conta ou link temporário no arquivo.
- [ ] Repetir `npx playwright test tests/web/drive/package.spec.ts`, obter sucesso e verificar regressões da etapa.
- [ ] Revisar os dois arquivos e registrar o resultado com o assunto `SM-30 Preparar a cópia`.

### 31 · Criar arquivo editável

**Pré-requisitos** — 30. **Amostra** — F05. **Contrato proposto** — `saveDriveFile(bytes, requestId)`.

- [ ] Escrever em `tests/web/drive/upload.spec.ts` a prova seguinte. Enviar uma vez e baixar o item do Drive em outro aparelho.
- [ ] Rodar `npx playwright test tests/web/drive/upload.spec.ts` e confirmar a falha da asserção de comportamento.
- [ ] Criar ou ajustar `src/web/drive/upload.ts` para atender ao caso. **Aceite** — Abrir o .solano com mesmos IDs e partes. Um atalho não satisfaz o teste. I11.
- [ ] Repetir `npx playwright test tests/web/drive/upload.spec.ts`, obter sucesso e verificar regressões da etapa.
- [ ] Revisar os dois arquivos e registrar o resultado com o assunto `SM-31 Criar arquivo editável`.

### 32 · Retomar envio

**Pré-requisitos** — 31. **Amostra** — F05. **Contrato proposto** — `retryDriveCopy(requestId)`.

- [ ] Escrever em `tests/web/drive/retry.spec.ts` a prova seguinte. Expirar autorização depois do envio e antes da confirmação.
- [ ] Rodar `npx playwright test tests/web/drive/retry.spec.ts` e confirmar a falha da asserção de comportamento.
- [ ] Criar ou ajustar `src/web/drive/retry.ts` para atender ao caso. **Aceite** — Reautorizar por gesto, localizar o pedido anterior e evitar cópia duplicada. I04.
- [ ] Repetir `npx playwright test tests/web/drive/retry.spec.ts`, obter sucesso e verificar regressões da etapa.
- [ ] Revisar os dois arquivos e registrar o resultado com o assunto `SM-32 Retomar envio`.

### 33 · Proteger edição externa

**Pré-requisitos** — 31. **Amostra** — F05. **Contrato proposto** — `compareRemote(fileId, version)`.

- [ ] Escrever em `tests/web/drive/changed.spec.ts` a prova seguinte. Modificar a cópia fora do editor antes de novo envio.
- [ ] Rodar `npx playwright test tests/web/drive/changed.spec.ts` e confirmar a falha da asserção de comportamento.
- [ ] Criar ou ajustar `src/web/drive/changed.ts` para atender ao caso. **Aceite** — Oferecer nova cópia com outro nome. Preservar o arquivo modificado e a revisão da conta.
- [ ] Repetir `npx playwright test tests/web/drive/changed.spec.ts`, obter sucesso e verificar regressões da etapa.
- [ ] Revisar os dois arquivos e registrar o resultado com o assunto `SM-33 Proteger edição externa`.

### 34 · Separar os três estados

**Pré-requisitos** — 25, 31. **Amostra** — F05. **Contrato proposto** — `saveStatus(local, server, drive)`.

- [ ] Escrever em `tests/web/storage/status.spec.ts` a prova seguinte. Combinar rascunho pendente, conta r18 e Drive r16.
- [ ] Rodar `npx playwright test tests/web/storage/status.spec.ts` e confirmar a falha da asserção de comportamento.
- [ ] Criar ou ajustar `src/web/storage/status.ts` para atender ao caso. **Aceite** — Mostrar “Neste aparelho”, “Na conta · 18” e “Drive · 16”. Atualizar apenas o destino confirmado.
- [ ] Repetir `npx playwright test tests/web/storage/status.spec.ts`, obter sucesso e verificar regressões da etapa.
- [ ] Revisar os dois arquivos e registrar o resultado com o assunto `SM-34 Separar os três estados`.

### 35 · Preparar para a aula

**Pré-requisitos** — 25, 28. **Amostra** — F05. **Contrato proposto** — `prepareLesson(revision)`.

- [ ] Escrever em `tests/web/storage/lesson.spec.ts` a prova seguinte. Interromper o cache no meio do preparo e testar sessão expirada.
- [ ] Rodar `npx playwright test tests/web/storage/lesson.spec.ts` e confirmar a falha da asserção de comportamento.
- [ ] Criar ou ajustar `src/web/storage/lesson.ts` para atender ao caso. **Aceite** — Só indicar disponível após completar recursos. Oferecer login para obra protegida e orientar sobre o PDF baixado.
- [ ] Repetir `npx playwright test tests/web/storage/lesson.spec.ts`, obter sucesso e verificar regressões da etapa.
- [ ] Revisar os dois arquivos e registrar o resultado com o assunto `SM-35 Preparar para a aula`.

**Demonstração da cópia** — Conservar a conta na revisão 18, Drive na 16 e alterações locais pendentes. O professor identifica cada estado, autoriza a cópia correta e recupera o projeto pelo arquivo.

## 4 · Instrumentos e execução

Engenharia de áudio e instrumentistas. Usar uma obra pequena antes de abrir o catálogo. Repetir a ficha de perfil para cada candidato ao lançamento e aprovar a substituição de timbre separadamente.

### 36 · Validar um perfil

**Pré-requisitos** — 05, 08. **Amostra** — F02. **Contrato proposto** — `validateProfile(profile)`.

- [ ] Escrever em `tests/core/instruments/profile.test.ts` a prova seguinte. Cadastrar instrumento ausente e repetir sem amostra aprovada.
- [ ] Rodar `npx vitest run tests/core/instruments/profile.test.ts` e confirmar a falha da asserção de comportamento.
- [ ] Criar ou ajustar `src/core/instruments/profile.ts` para atender ao caso. **Aceite** — Reabrir nome, clave, linhas, transposição e extensão. Indicar o substituto sonoro. Repetir por perfil P0.
- [ ] Repetir `npx vitest run tests/core/instruments/profile.test.ts`, obter sucesso e verificar regressões da etapa.
- [ ] Revisar os dois arquivos e registrar o resultado com o assunto `SM-36 Validar um perfil`.

### 37 · Vincular a TAB

**Pré-requisitos** — 36. **Amostra** — F02. **Contrato proposto** — `retune(string, pitch, mode)`.

- [ ] Escrever em `tests/core/instruments/tab.test.ts` a prova seguinte. Trocar afinação mantendo ora a casa, ora a altura.
- [ ] Rodar `npx vitest run tests/core/instruments/tab.test.ts` e confirmar a falha da asserção de comportamento.
- [ ] Criar ou ajustar `src/core/instruments/tab.ts` para atender ao caso. **Aceite** — Preservar a opção pedida, indicar posições impossíveis e emitir um só ataque. M07.
- [ ] Repetir `npx vitest run tests/core/instruments/tab.test.ts`, obter sucesso e verificar regressões da etapa.
- [ ] Revisar os dois arquivos e registrar o resultado com o assunto `SM-37 Vincular a TAB`.

### 38 · Mapear percussão

**Pré-requisitos** — 36. **Amostra** — F02. **Contrato proposto** — `resolveHit(line, head)`.

- [ ] Escrever em `tests/core/instruments/kit.test.ts` a prova seguinte. Tocar dois golpes na mesma linha com cabeças diferentes.
- [ ] Rodar `npx vitest run tests/core/instruments/kit.test.ts` e confirmar a falha da asserção de comportamento.
- [ ] Criar ou ajustar `src/core/instruments/kit.ts` para atender ao caso. **Aceite** — Os dois sons são distintos. Pré-escuta não grava e o mapa é recuperado ao reabrir. M09.
- [ ] Repetir `npx vitest run tests/core/instruments/kit.test.ts`, obter sucesso e verificar regressões da etapa.
- [ ] Revisar os dois arquivos e registrar o resultado com o assunto `SM-38 Mapear percussão`.

### 39 · Receber MIDI por etapas

**Pré-requisitos** — 10, 36. **Amostra** — F02. **Contrato proposto** — `stepInput(message, cursor)`.

- [ ] Escrever em `tests/web/input/midi.spec.ts` a prova seguinte. Entrar com nota 60, soltar a tecla e negar acesso na segunda execução.
- [ ] Rodar `npx playwright test tests/web/input/midi.spec.ts` e confirmar a falha da asserção de comportamento.
- [ ] Criar ou ajustar `src/web/input/midi.ts` para atender ao caso. **Aceite** — Uma nota com duração escolhida. Sem permissão, teclado virtual e digitação continuam disponíveis.
- [ ] Repetir `npx playwright test tests/web/input/midi.spec.ts`, obter sucesso e verificar regressões da etapa.
- [ ] Revisar os dois arquivos e registrar o resultado com o assunto `SM-39 Receber MIDI por etapas`.

### 40 · Ordenar repetições

**Pré-requisitos** — 16, 17. **Amostra** — F02. **Contrato proposto** — `expandRoute(score, limit)`.

- [ ] Escrever em `tests/core/play/route.test.ts` a prova seguinte. Testar duas casas, Coda válida e Coda ausente.
- [ ] Rodar `npx vitest run tests/core/play/route.test.ts` e confirmar a falha da asserção de comportamento.
- [ ] Criar ou ajustar `src/core/play/route.ts` para atender ao caso. **Aceite** — Sequência igual à referência. Destino ausente interrompe com localização e impede laço infinito. M10.
- [ ] Repetir `npx vitest run tests/core/play/route.test.ts`, obter sucesso e verificar regressões da etapa.
- [ ] Revisar os dois arquivos e registrar o resultado com o assunto `SM-40 Ordenar repetições`.

### 41 · Ouvir com modo leve

**Pré-requisitos** — 36, 40. **Amostra** — F02. **Contrato proposto** — `playLight(route, bank)`.

- [ ] Escrever em `tests/web/audio/light.spec.ts` a prova seguinte. Desativar o banco principal e desligar a rede durante o ensaio preparado.
- [ ] Rodar `npx playwright test tests/web/audio/light.spec.ts` e confirmar a falha da asserção de comportamento.
- [ ] Criar ou ajustar `src/web/audio/light.ts` para atender ao caso. **Aceite** — Reproduzir com amostra autorizada ou identificar o recurso em falta. Não alterar o perfil final. I10.
- [ ] Repetir `npx playwright test tests/web/audio/light.spec.ts`, obter sucesso e verificar regressões da etapa.
- [ ] Revisar os dois arquivos e registrar o resultado com o assunto `SM-41 Ouvir com modo leve`.

### 42 · Separar solo e mistura

**Pré-requisitos** — 41. **Amostra** — F02. **Contrato proposto** — `resolveMix(mixer, scope)`.

- [ ] Escrever em `tests/web/audio/mix.spec.ts` a prova seguinte. Solar o sax no ensaio e pedir exportação completa.
- [ ] Rodar `npx playwright test tests/web/audio/mix.spec.ts` e confirmar a falha da asserção de comportamento.
- [ ] Criar ou ajustar `src/web/audio/mix.ts` para atender ao caso. **Aceite** — Mistura completa lista seis partes. A opção de mistura atual lista apenas o solo. I07.
- [ ] Repetir `npx playwright test tests/web/audio/mix.spec.ts`, obter sucesso e verificar regressões da etapa.
- [ ] Revisar os dois arquivos e registrar o resultado com o assunto `SM-42 Separar solo e mistura`.

**Demonstração do ensaio** — Alternar instrumento escrito e real, afinar uma corda, tocar uma técnica de bateria e carregar o conjunto leve. Guardar uma ficha de conferência para cada um dos 66 perfis iniciais.

## 5a · Intercâmbio e arquivos antigos

Serviços de conversão e revisão musical. O estudo dos dois formatos antigos pode começar após a etapa 1. O restante integra a etapa 5. Usar amostras autorizadas e referência verificável.

### 43 · Isolar a leitura

**Pré-requisitos** — 06. **Amostra** — F04. **Contrato proposto** — `inspectArchive(bytes, limits)`.

- [ ] Escrever em `tests/workers/import/limits.test.ts` a prova seguinte. Testar arquivo válido, contêiner acima da cota e manifesto inválido.
- [ ] Rodar `npx vitest run tests/workers/import/limits.test.ts` e confirmar a falha da asserção de comportamento.
- [ ] Criar ou ajustar `src/workers/import/limits.ts` para atender ao caso. **Aceite** — Válido chega ao leitor. Excesso devolve 413 e estrutura inválida 422, sem criar obra.
- [ ] Repetir `npx vitest run tests/workers/import/limits.test.ts`, obter sucesso e verificar regressões da etapa.
- [ ] Revisar os dois arquivos e registrar o resultado com o assunto `SM-43 Isolar a leitura`.

### 44 · Avaliar .enc

**Pré-requisitos** — 43. **Registro** — `docs/research/enc.md` · matriz Encore por versão.

- [ ] Preparar a coleta com amostras autorizadas e registrar a condição inicial.
- [ ] Comparar controles com letra, articulação e quiáltera aninhada.
- [ ] **Critério de decisão** — Documentar perdas e licenças. Sem referência ou com perda oculta, manter leitura direta desativada.
- [ ] Documentar os resultados, as limitações, o responsável e a decisão de avançar ou repetir. Revisar e registrar em `docs/research/enc.md`.

### 45 · Avaliar .musx

**Pré-requisitos** — 43. **Registro** — `docs/research/musx.md` · matriz Finale por versão.

- [ ] Preparar a coleta com amostras autorizadas e registrar a condição inicial.
- [ ] Comparar Denigma e referência com eventos em 200, 201 e no final.
- [ ] **Critério de decisão** — Registrar contagens e vozes por parte. Habilitar só combinações que cumprirem a prova de integridade.
- [ ] Documentar os resultados, as limitações, o responsável e a decisão de avançar ou repetir. Revisar e registrar em `docs/research/musx.md`.

### 46 · Ler MusicXML e MXL

**Pré-requisitos** — 17, 43. **Amostra** — F04. **Contrato proposto** — `readXml(bytes)`.

- [ ] Escrever em `tests/workers/import/xml.test.ts` a prova seguinte. Abrir ornamento antes de tercina em XML e MXL equivalentes.
- [ ] Rodar `npx vitest run tests/workers/import/xml.test.ts` e confirmar a falha da asserção de comportamento.
- [ ] Criar ou ajustar `src/workers/import/xml.ts` para atender ao caso. **Aceite** — Mesma sequência e próximo compasso intacto. Falha estrutural bloqueia criação normal. I09.
- [ ] Repetir `npx vitest run tests/workers/import/xml.test.ts`, obter sucesso e verificar regressões da etapa.
- [ ] Revisar os dois arquivos e registrar o resultado com o assunto `SM-46 Ler MusicXML e MXL`.

### 47 · Relatar ausências

**Pré-requisitos** — 18, 19, 46. **Amostra** — F04. **Contrato proposto** — `diff(source, result, reference)`.

- [ ] Escrever em `tests/workers/import/diff.test.ts` a prova seguinte. Comparar XML sem cifras com e sem referência externa.
- [ ] Rodar `npx vitest run tests/workers/import/diff.test.ts` e confirmar a falha da asserção de comportamento.
- [ ] Criar ou ajustar `src/workers/import/diff.ts` para atender ao caso. **Aceite** — Exibir contagem zero. Só declarar perda confirmada quando o dado anterior for verificável. Manter original.
- [ ] Repetir `npx vitest run tests/workers/import/diff.test.ts`, obter sucesso e verificar regressões da etapa.
- [ ] Revisar os dois arquivos e registrar o resultado com o assunto `SM-47 Relatar ausências`.

### 48 · Importar MIDI

**Pré-requisitos** — 40, 43. **Amostra** — F04. **Contrato proposto** — `readMidi(bytes, grid)`.

- [ ] Escrever em `tests/workers/import/midi.test.ts` a prova seguinte. Importar tipos 0 e 1 com pulso regular e tercinas.
- [ ] Rodar `npx vitest run tests/workers/import/midi.test.ts` e confirmar a falha da asserção de comportamento.
- [ ] Criar ou ajustar `src/workers/import/midi.ts` para atender ao caso. **Aceite** — Mostrar faixas, canais e alternativas de quantização. Cancelar não cria projeto.
- [ ] Repetir `npx vitest run tests/workers/import/midi.test.ts`, obter sucesso e verificar regressões da etapa.
- [ ] Revisar os dois arquivos e registrar o resultado com o assunto `SM-48 Importar MIDI`.

### 49 · Gerar MusicXML

**Pré-requisitos** — 37, 38, 46. **Amostra** — F04. **Contrato proposto** — `writeXml(score, target)`.

- [ ] Escrever em `tests/workers/export/xml.test.ts` a prova seguinte. Reimportar arquivo com duas vozes, TAB e percussão.
- [ ] Rodar `npx vitest run tests/workers/export/xml.test.ts` e confirmar a falha da asserção de comportamento.
- [ ] Criar ou ajustar `src/workers/export/xml.ts` para atender ao caso. **Aceite** — Comparar eventos e âncoras. Sinalizar recursos não portáveis. Folha gera um arquivo por bloco.
- [ ] Repetir `npx vitest run tests/workers/export/xml.test.ts`, obter sucesso e verificar regressões da etapa.
- [ ] Revisar os dois arquivos e registrar o resultado com o assunto `SM-49 Gerar MusicXML`.

**Demonstração de migração** — Importar um arquivo com perda conhecida, localizar o compasso e recusar a substituição. Os estudos 44 e 45 são independentes. Um resultado negativo bloqueia apenas aquele leitor direto.

## 5b · Publicar a revisão escolhida

Equipe de gravação musical, serviços e áudio. Conferir a mesma revisão nos destinos. A ordem das notas e o som real devem sobreviver a mudanças visuais.

### 50 · Vincular parte e grade

**Pré-requisitos** — 06, 07, 36. **Amostra** — F02. **Contrato proposto** — `applyOverride(part, change)`.

- [ ] Escrever em `tests/layout/part.test.ts` a prova seguinte. Editar nota na parte e depois mover uma quebra de página.
- [ ] Rodar `npx vitest run tests/layout/part.test.ts` e confirmar a falha da asserção de comportamento.
- [ ] Criar ou ajustar `src/layout/part.ts` para atender ao caso. **Aceite** — A nota muda na grade. A quebra fica só na parte. Restaurar layout preserva a correção. M06.
- [ ] Repetir `npx vitest run tests/layout/part.test.ts`, obter sucesso e verificar regressões da etapa.
- [ ] Revisar os dois arquivos e registrar o resultado com o assunto `SM-50 Vincular parte e grade`.

### 51 · Fixar a revisão da fila

**Pré-requisitos** — 23, 24. **Amostra** — F05. **Contrato proposto** — `enqueue(revision, options)`.

- [ ] Escrever em `tests/api/jobs/start.test.ts` a prova seguinte. Solicitar r18, editar para r19 e cancelar outro pedido.
- [ ] Rodar `npx vitest run tests/api/jobs/start.test.ts` e confirmar a falha da asserção de comportamento.
- [ ] Criar ou ajustar `src/api/jobs/start.ts` para atender ao caso. **Aceite** — Aceitar com 202. Entregar r18. Cancelamento bloqueia publicação tardia e acesso por outro UID. I05.
- [ ] Repetir `npx vitest run tests/api/jobs/start.test.ts`, obter sucesso e verificar regressões da etapa.
- [ ] Revisar os dois arquivos e registrar o resultado com o assunto `SM-51 Fixar a revisão da fila`.

### 52 · Gerar PDF

**Pré-requisitos** — 21, 50, 51. **Amostra** — F03. **Contrato proposto** — `writePdf(view, paper)`.

- [ ] Escrever em `tests/workers/export/pdf.test.ts` a prova seguinte. Abrir grade, folha e parte transposta em dois leitores.
- [ ] Rodar `npx vitest run tests/workers/export/pdf.test.ts` e confirmar a falha da asserção de comportamento.
- [ ] Criar ou ajustar `src/workers/export/pdf.ts` para atender ao caso. **Aceite** — Contagem e quebras iguais à prova. Sem ferramentas impressas, fontes ausentes ou sobreposição de letra. I06.
- [ ] Repetir `npx vitest run tests/workers/export/pdf.test.ts`, obter sucesso e verificar regressões da etapa.
- [ ] Revisar os dois arquivos e registrar o resultado com o assunto `SM-52 Gerar PDF`.

### 53 · Gerar MIDI

**Pré-requisitos** — 38, 40, 51. **Amostra** — F02. **Contrato proposto** — `writeMidi(route, ppq)`.

- [ ] Escrever em `tests/workers/export/midi.test.ts` a prova seguinte. Ler tipo 1 em Mido e em duas estações de áudio.
- [ ] Rodar `npx vitest run tests/workers/export/midi.test.ts` e confirmar a falha da asserção de comportamento.
- [ ] Criar ou ajustar `src/workers/export/midi.ts` para atender ao caso. **Aceite** — 960 pulsos por semínima na base, canal 10 para percussão GM, alturas reais e nenhum ataque sem fim. I08.
- [ ] Repetir `npx vitest run tests/workers/export/midi.test.ts`, obter sucesso e verificar regressões da etapa.
- [ ] Revisar os dois arquivos e registrar o resultado com o assunto `SM-53 Gerar MIDI`.

### 54 · Sintetizar áudio

**Pré-requisitos** — 40, 42, 51. **Amostra** — F02. **Contrato proposto** — `renderPcm(route, mix)`.

- [ ] Escrever em `tests/workers/audio/render.test.ts` a prova seguinte. Gerar PCM com solo local e perfil de exportação completo.
- [ ] Rodar `npx vitest run tests/workers/audio/render.test.ts` e confirmar a falha da asserção de comportamento.
- [ ] Criar ou ajustar `src/workers/audio/render.ts` para atender ao caso. **Aceite** — Ouvir as seis partes. Sinalizar amostra ausente antes da entrega. Respeitar cauda e fim do trecho. I07.
- [ ] Repetir `npx vitest run tests/workers/audio/render.test.ts`, obter sucesso e verificar regressões da etapa.
- [ ] Revisar os dois arquivos e registrar o resultado com o assunto `SM-54 Sintetizar áudio`.

### 55 · Codificar MP3

**Pré-requisitos** — 54. **Amostra** — F02. **Contrato proposto** — `encodeMp3(pcm, settings)`.

- [ ] Escrever em `tests/workers/audio/encode.test.ts` a prova seguinte. Decodificar trecho de referência de três minutos.
- [ ] Rodar `npx vitest run tests/workers/audio/encode.test.ts` e confirmar a falha da asserção de comportamento.
- [ ] Criar ou ajustar `src/workers/audio/encode.ts` para atender ao caso. **Aceite** — Estéreo a 44,1 kHz e 192 kbit/s. Sem corte ou saturação. Conferir duração com tolerância de 100 ms após compensação.
- [ ] Repetir `npx vitest run tests/workers/audio/encode.test.ts`, obter sucesso e verificar regressões da etapa.
- [ ] Revisar os dois arquivos e registrar o resultado com o assunto `SM-55 Codificar MP3`.

### 56 · Entregar por destino

**Pré-requisitos** — 31, 49, 52, 53, 55. **Amostra** — F05. **Contrato proposto** — `deliver(artifact, destination)`.

- [ ] Escrever em `tests/web/export/deliver.spec.ts` a prova seguinte. Escolher PDF, MIDI ou MP3 e expirar o acesso ao Drive.
- [ ] Rodar `npx playwright test tests/web/export/deliver.spec.ts` e confirmar a falha da asserção de comportamento.
- [ ] Criar ou ajustar `src/web/export/deliver.ts` para atender ao caso. **Aceite** — Oferecer download da mesma revisão. Reautorizar sem renderizar de novo. Nome inclui escopo e revisão. I04.
- [ ] Repetir `npx playwright test tests/web/export/deliver.spec.ts`, obter sucesso e verificar regressões da etapa.
- [ ] Revisar os dois arquivos e registrar o resultado com o assunto `SM-56 Entregar por destino`.

**Demonstração de entrega** — Criar pacote do ensaio em r18. Mudar a obra para r19 durante a fila. Verificar que PDF, áudio, MIDI e projeto se referem à r18, tanto no download quanto no Drive.

## 6 · Decidir se o piloto pode abrir

Pesquisa, qualidade, segurança e produto. Os relatórios são produtos de teste separados. Usar números medidos, guardar a versão avaliada e registrar falhas por dispositivo.

### 57 · Conferir interfaces

**Pré-requisitos** — 12, 13, 14, 15, 39, 47, 48, 56. **Registro** — `docs/qa/acessibilidade.md` · roteiro de acesso.

- [ ] Preparar a coleta com amostras autorizadas e registrar a condição inicial.
- [ ] Usar leitor de tela, teclado e um único toque sem arrastar.
- [ ] **Critério de decisão** — Concluir os cinco fluxos com foco visível, rótulos em português e zoom de 200%. Registrar exceções.
- [ ] Documentar os resultados, as limitações, o responsável e a decisão de avançar ou repetir. Revisar e registrar em `docs/qa/acessibilidade.md`.

### 58 · Medir resposta

**Pré-requisitos** — 35, 41, 56. **Registro** — `docs/qa/desempenho.md` · planilha de medições.

- [ ] Preparar a coleta com amostras autorizadas e registrar a condição inicial.
- [ ] Repetir a obra média 30 vezes por configuração.
- [ ] **Critério de decisão** — p95 de abertura até 4 s no notebook e 7 s no telefone. Nota visível em até 100 e 150 ms.
- [ ] Documentar os resultados, as limitações, o responsável e a decisão de avançar ou repetir. Revisar e registrar em `docs/qa/desempenho.md`.

### 59 · Medir áudio e custo

**Pré-requisitos** — 55, 58. **Registro** — `docs/qa/audio.md` · planilha de custo e cortes.

- [ ] Preparar a coleta com amostras autorizadas e registrar a condição inicial.
- [ ] Tocar por cinco minutos. Medir 30 renderizações de três minutos.
- [ ] **Critério de decisão** — Sem cortes audíveis no modo leve. MP3 em até 90 s no p95 fora da fila. Anotar custo por minuto.
- [ ] Documentar os resultados, as limitações, o responsável e a decisão de avançar ou repetir. Revisar e registrar em `docs/qa/audio.md`.

### 60 · Auditar a recuperação

**Pré-requisitos** — 26, 27, 28, 32, 33, 34, 35. **Registro** — `docs/qa/recuperacao.md` · ensaio de recuperação.

- [ ] Preparar a coleta com amostras autorizadas e registrar a condição inicial.
- [ ] Aplicar I01 a I05 e I11 com rede instável e contas distintas.
- [ ] **Critério de decisão** — Os seis casos passam sem perda, exposição ou duplicação. Restaurar um backup em ambiente isolado.
- [ ] Documentar os resultados, as limitações, o responsável e a decisão de avançar ou repetir. Revisar e registrar em `docs/qa/recuperacao.md`.

### 61 · Verificar direitos

**Pré-requisitos** — 36, 44, 45, 55. **Registro** — `docs/qa/licencas.md` · inventário de versões e termos.

- [ ] Preparar a coleta com amostras autorizadas e registrar a condição inicial.
- [ ] Associar código, fontes, timbres e conversores às respectivas licenças.
- [ ] **Critério de decisão** — Nenhum ativo sem autorização na distribuição. Remover leitor ou amostra pendente e testar o substituto.
- [ ] Documentar os resultados, as limitações, o responsável e a decisão de avançar ou repetir. Revisar e registrar em `docs/qa/licencas.md`.

### 62 · Conduzir piloto docente

**Pré-requisitos** — 01, 57, 60. **Registro** — `docs/research/piloto.md` · estudo de tarefa pareada.

- [ ] Preparar a coleta com amostras autorizadas e registrar a condição inicial.
- [ ] Comparar o processo anterior com a folha de aula e a entrega.
- [ ] **Critério de decisão** — Pelo menos 3 de 4 docentes reduzem o tempo. Pelo menos 10 de 12 músicos concluem criar, editar e exportar sem ajuda.
- [ ] Documentar os resultados, as limitações, o responsável e a decisão de avançar ou repetir. Revisar e registrar em `docs/research/piloto.md`.

### 63 · Revisar o lançamento

**Pré-requisitos** — 57, 58, 59, 60, 61, 62. **Registro** — `docs/qa/decisao.md` · ata com critérios de liberação.

- [ ] Preparar a coleta com amostras autorizadas e registrar a condição inicial.
- [ ] Consolidar os 22 testes e as metas por plataforma.
- [ ] **Critério de decisão** — Registrar aprovação ou bloqueio por fluxo, responsável e nova prova. Toda pendência crítica impede o lançamento.
- [ ] Documentar os resultados, as limitações, o responsável e a decisão de avançar ou repetir. Revisar e registrar em `docs/qa/decisao.md`.

**Liberação proposta** — Aprovar após M01 a M11, I01 a I11 e as metas acordadas. Bloquear em caso de perda silenciosa, exposição indevida, transposição errada ou abertura impossível da cópia. P1 e P2 têm decisões próprias.

## Adendo · Google Drive

Ativação por escolha da pessoa. Preservar o histórico da conta e a edição local.

### 64 · Salvar automaticamente no Google Drive

**Pré-requisitos** — 24, 25, 26, 28, 29, 31, 32, 33, 34. **Registro** — `docs/qa/execucao-autonoma.md` · sincronização opcional por conta, pasta e obra.

- [ ] Preparar a coleta com amostras autorizadas e registrar a condição inicial.
- [ ] Ativar, criar, editar offline, reabrir e reconectar. Testar conflito, revogação, troca de conta e desativação.
- [ ] **Critério de decisão** — Confirmar a revisão no mesmo arquivo sem duplicar, preservar edições externas e informar o estado e a hora da última confirmação. Manter a opção local.
- [ ] Documentar os resultados, as limitações, o responsável e a decisão de avançar ou repetir. Revisar e registrar em `docs/qa/execucao-autonoma.md`.

**Condição de entrega** — Homologar em dois aparelhos e repetir I01–I05 e I11. A decisão 63 permanece vinculada às evidências do serviço.

## Anexo · regressões obrigatórias

Executar em homologação e anexar evidências à decisão 63. Os identificadores entre colchetes remetem às fontes do relatório.

- [ ] **M01** · Iniciar no tempo 3 de um 4/4 vazio. [Y18] Dois tempos iniciais em pausa, semínima no terceiro, pausa no quarto. Um único desfazer volta ao compasso vazio.
- [ ] **M02** · Acrescentar anacruse de 1/16 à peça pronta. [C4] A fórmula impressa continua 4/4. Os tempos fortes seguintes mantêm a localização dentro de seus compassos.
- [ ] **M03** · Apagar nota da voz 2 e ocultar a pausa. [Y08] Voz 1 e duração total inalteradas. Reexibir a pausa não duplica eventos.
- [ ] **M04** · Estender uma nota por duas barras e depois trocar por ligadura de expressão. O prolongamento cria apenas um ataque. A expressão mantém os dois ataques escritos.
- [ ] **M05** · Copiar só o segundo tempo, com quiáltera, para outra parte. [Y03] Conservar a razão, preservar altura real e limitar o impacto. Grupo incompleto exige prévia de tratamento.
- [ ] **M06** · Editar uma nota da parte e mover a quebra de página. [F6] Correção na grade e na parte. A quebra muda apenas na parte. Restaurar posição não altera a música.
- [ ] **M07** · Mudar afinação da última corda com TAB visível. [C1] Escolha entre manter som e posição. Identificar digitação impossível. Não duplicar áudio entre pauta e TAB.
- [ ] **M08** · Alternar clarinete entre vistas e exportar MIDI. [Y07] Ré4 escrito soa Dó4. A nota MIDI 60 permanece 60 em qualquer vista.
- [ ] **M09** · Dois golpes na mesma linha, com cabeças diferentes. [F7] O mapa toca a técnica indicada. A pré-escuta não grava. Reabrir conserva o mapa.
- [ ] **M10** · Repetição com duas casas e salto para Coda. A ordem prevista e executada coincide. Retirar a Coda gera aviso localizado e bloqueia execução ambígua.
- [ ] **M11** · Duas estrofes com hífen e melisma em parte coral. Texto sem sobreposição, voz correta em cada estrofe e sílabas ancoradas após repaginar.
- [ ] **I01** · Entrar com Google e recusar o Drive. [T1] [T4] Criar, salvar na conta e baixar. Conectar o Drive depois sem repetir a criação.
- [ ] **I02** · Interromper a rede, editar, fechar e reabrir em aparelho confiável. Recuperar a última mudança persistida localmente. Sincronizar uma vez e mostrar a revisão correta.
- [ ] **I03** · Editar a mesma base em duas abas. A primeira recebe confirmação. A segunda oferece cópia e comparação, preservando o conteúdo em conflito.
- [ ] **I04** · Expirar o acesso ao Drive durante envio e tentar novamente. Reautorizar por gesto. Conferir operação anterior antes de repetir. Uma única cópia para o mesmo pedido.
- [ ] **I05** · Trocar a conta do navegador, tentar abrir projeto, revisão e tarefa alheios. Não exibir metadados, conteúdo, rascunhos nem downloads da outra conta.
- [ ] **I06** · Exportar grade e partes com letra e quebras diferentes. As páginas do PDF coincidem com a prova individual e não contêm controles. Nomes de arquivos são únicos.
- [ ] **I07** · Solar o sax para estudo e exportar MP3 completo. [N1] O áudio inclui todos os instrumentos previstos. A prévia declara substituições. Nenhuma trilha muda sem aviso.
- [ ] **I08** · Exportar MIDI tipo 1 com percussionista e andamento variável. Faixas nomeadas, notas em som real, tempos preservados e cada ataque encerrado. Testar em duas estações de áudio.
- [ ] **I09** · Importar ornamento antes de tercina em trecho de MusicXML. [Y16] O compasso seguinte permanece íntegro. Se falhar, o relatório identifica a perda e impede substituição do original.
- [ ] **I10** · Trocar coral por cordas com um timbre indisponível. [Y12] Mostrar a causa conhecida, testar a faixa e gerar MP3 só após resolver ou aceitar a alternativa.
- [ ] **I11** · Abrir cópia .solano em outro aparelho e restaurar versão anterior. Vozes, relações, TAB e quebras preservadas. A restauração cria uma revisão e permite voltar à mais recente.
