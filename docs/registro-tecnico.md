# SolanoMusic · Registro técnico

**29 de dezembro de 2026 · 0.6.0-alpha.1** · [Integração e regressões](qa/integracao-p0.md) · [Pendências do piloto](qa/decisao.md)

## Histórico de 27 de dezembro de 2026 · Editor web 0.2.0

A referência pública do projeto é a branch [main de dellanio/solanomusic](https://github.com/dellanio/solanomusic). O [primeiro registro da edição 2.0](https://github.com/dellanio/solanomusic/commit/fcd47a911baf643c3639db2de690db7552a3208e) contém o relatório, o protótipo e o plano. A licença preexistente foi preservada.

## O que ficou decidido para o piloto

| Tema | Decisão atual | Como verificar |
| --- | --- | --- |
| Público | Priorizar professores que adaptam repertório para aulas e ensaios. Avaliar também músicos e ex-usuários do Encore. | Entrevistar quatro pessoas por perfil na tarefa 01. Medir o desempenho no piloto da tarefa 62. |
| Interface | Manter a partitura no centro, com controles contextuais, paletas móveis, botões de encaixe e alternativa sem arraste. | Usar o [editor](editor.md) e os critérios das tarefas 08 a 14. |
| Aulas | Reunir quatro exercícios independentes numa folha A4. | Conferir ordem, legibilidade e paginação nas tarefas 20 e 21. |
| Edição | Representar duração, altura, voz, posição e vínculos no núcleo musical. Tratar desenho e reprodução como representações desse núcleo. | Começar pela soma exata de durações e pela inserção no terceiro tempo. A alternância de vista deve preservar o som real. |
| Instrumentação | Oferecer criação de instrumento personalizado. Os 194 perfis candidatos incluem 66 para lançamento e 128 para expansão. | Validar cada perfil com escrita, altura real, reprodução e parte impressa. Distinguir timbre próprio e substituto. |
| Conta e cópias | Google via Firebase Authentication para a biblioteca. Consentimento separado para cópias editáveis no Drive. | Negar acesso ao Drive, recuperar um rascunho e abrir a cópia em outro aparelho. |
| Entrega | Planejar PDF, MP3, MIDI, MusicXML e projeto nativo vinculados a uma revisão. | Abrir os arquivos em leitores independentes e confrontar as saídas com a revisão de origem. |
| Migração | Começar com MusicXML e MXL. Tratar leitura direta de Encore e Finale em estudos independentes. | Tarefas 44 e 45. Bloquear combinações de formato e versão com perdas silenciosas. |

A pesquisa inclui oito ofertas gratuitas de sete famílias, 16 vídeos de seis canais e depoimentos em lojas, fóruns, Trustpilot e Reddit. As páginas 11 a 21 da [especificação](solanomusic-especificacao.pdf) explicam a cobertura e as limitações. Os manuais do Encore encontrados identificam a versão 5. A edição 5.3 permanece sem confirmação documental.

## Ferramentas de desenvolvimento

O ambiente usado no planejamento confirmou a presença de UI UX Pro Max e de **13 dos 15 módulos** do [Superpowers 7.1.0](https://github.com/obra/superpowers/tree/522986dabe61efd8bee711a6ffe30df679cf6195). A instalação é pessoal. Clonar o projeto não instala essas ferramentas e a geração da documentação independe delas.

| Finalidade | Módulos disponíveis |
| --- | --- |
| Orientação e diagnóstico | `using-superpowers`, `diagnosing-superpowers` |
| Planejamento e execução | `writing-plans`, `executing-plans` |
| Testes e controle de qualidade | `test-driven-development`, `systematic-debugging`, `verification-before-completion` |
| Revisão de código | `requesting-code-review`, `receiving-code-review` |
| Trabalho em paralelo | `dispatching-parallel-agents`, `subagent-driven-development` |
| Organização do repositório | `using-git-worktrees`, `finishing-a-development-branch` |

A verificação automática de segurança recusou `brainstorming` e `writing-skills` sem indicar a causa específica. Ambos ficaram fora da instalação. A configuração de `executing-plans` precisou de ajustes nos caminhos internos para localizar os módulos auxiliares no ambiente utilizado. Os arquivos pessoais de configuração ficam fora deste repositório.

## O que foi verificado

| Verificação | Resultado |
| --- | --- |
| Publicação da edição 2.0 | A especificação, o plano e o HTML publicados coincidem com os arquivos aprovados para publicação. |
| Geração independente | O comando de conferência reproduziu HTML e Markdown byte a byte. No PDF, texto, links, dimensões e imagem a 72 dpi coincidiram nas 75 páginas. |
| Integridade do material | 73 capítulos, 128 referências, 42 trechos de vídeo, sete comentários vinculados e 194 perfis no catálogo. As verificações estruturais não confirmam a disponibilidade futura de páginas externas. |
| Protótipo | Sintaxe dos quatro scripts e 305 links internos verificados. A paleta foi exercitada em ambiente simulado. Falta validar a interação em navegadores e dispositivos reais. |
| Leitura do plano | O leitor do Superpowers isolou as 63 tarefas na cópia com títulos compatíveis. O anexo de regressão continua no fim do plano. |
| Registro de conclusão | Em repositório descartável, uma verificação com falha deixou o histórico inalterado e uma verificação bem-sucedida registrou a conclusão de teste. Nenhum item do projeto foi marcado como concluído. |
| Diagnóstico | Em dois testes artificiais, o utilitário identificou qual deles criou um arquivo residual. |

## Ponto de retomada

A [fase 1](qa/fase-1.md) trouxe o núcleo musical e a prova de desenho das tarefas 02 a 07 do [plano](solanomusic-plano.md). Há testes para inserção no tempo 3, edição de pausas, histórico, alturas, reabertura e seleção no SVG. Os 22 casos de aceitação do produto continuam sendo a referência. Um teste unitário do núcleo não comprova o fluxo completo na interface.

A tarefa 01 tem [roteiro de entrevistas](research/segmentos.md) e aguarda os 12 relatos. A direção visual foi aprovada com a condição de ampliar o acesso a símbolos profissionais. A [fase 2](qa/fase-2.md) implementa as duas paletas, as oito abas e a edição local em uma pauta. React mantém a interface e o histórico, o núcleo TypeScript define o estado musical e VexFlow gera o SVG. Uma posição musical é dada pela voz e pela fração exata do compasso, independente do zoom.

A [fase 3](qa/fase-3.md) reúne o histórico local, o pacote de aula, o cliente de login Google via Firebase Authentication, a API de revisões e o cliente Google Drive. O modo local funciona sem variáveis. A [configuração da conta](conta.md) é opcional e a migração exige a ação de importar uma cópia. Os testes de conta e banco usaram emuladores. O Drive teve respostas simuladas.

## Integração das fases 4 a 6

A grade, as partes, a tablatura e a reprodução compartilham a obra. Cada entrega fixa uma revisão. A conferência de importação oferece o original e o diagnóstico antes de abrir a cópia. O ensaio de conjuntos e as verificações operacionais estão no [registro por tarefa](qa/progresso.md). A integração de código mantém o piloto bloqueado até cumprir os critérios de validação.

Consulte as [instruções de geração e conferência](../tools/documentacao/README.md) para editar o material de origem ou preparar o plano para execução.
