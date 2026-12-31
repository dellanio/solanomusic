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
