# SolanoMusic · Progresso das 63 tarefas

[Plano aprovado](../solanomusic-plano.md) · [Especificação](../solanomusic-especificacao.pdf) · [Regressões](../solanomusic-plano.md#anexo--regressões-obrigatórias)

IMPLEMENTADA 15 · EM VALIDAÇÃO 38 · PENDENTE 6 · EM EXECUÇÃO 3 · BLOQUEADA 1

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

**IMPLEMENTADA** · Dependências —

- **Aceite** — Somar três valores 1/12 e rejeitar 1/0. Resultado reduzido a 1/4. Denominador zero produz erro antes da gravação.
- **Testes** — npm run check e tests/core
- **Resultado** — Base 0.3.0 aprovada em CI. Ver limites da evidência.
- **Evidências, commit e PR** — [Registro](fase-1.md) · [CI 52217088102](https://github.com/dellanio/solanomusic/actions/runs/52217088102) · commit [d93ea4a2](https://github.com/dellanio/solanomusic/commit/d93ea4a2dd9d025a9faafdea7a91f5afbd0ae03b) · [PR #1](https://github.com/dellanio/solanomusic/pull/1)
- **Pendências** — Repetir no conjunto integrado.
- **Próxima ação** — Repetir o caso na versão candidata e anexar prova.

## 03 · Inserir no tempo 3

**IMPLEMENTADA** · Dependências 02

- **Aceite** — Em 4/4 vazio, inserir 1/4 no início 1/2 da voz 2. Pausas 1/2 e 1/4 cercam a nota. A voz 1 permanece intacta. M01 e M03.
- **Testes** — npm run check e tests/core
- **Resultado** — Base 0.3.0 aprovada em CI. Ver limites da evidência.
- **Evidências, commit e PR** — [Registro](fase-1.md) · [CI 52217088102](https://github.com/dellanio/solanomusic/actions/runs/52217088102) · commit [d93ea4a2](https://github.com/dellanio/solanomusic/commit/d93ea4a2dd9d025a9faafdea7a91f5afbd0ae03b) · [PR #1](https://github.com/dellanio/solanomusic/pull/1)
- **Pendências** — Repetir no conjunto integrado.
- **Próxima ação** — Repetir o caso na versão candidata e anexar prova.

## 04 · Desfazer um comando

**IMPLEMENTADA** · Dependências 03

- **Aceite** — Inserir um evento, desfazer e refazer. O estado inicial é recuperado. Refazer preserva ID e produz um único ataque.
- **Testes** — npm run check e tests/core
- **Resultado** — Base 0.3.0 aprovada em CI. Ver limites da evidência.
- **Evidências, commit e PR** — [Registro](fase-1.md) · [CI 52217088102](https://github.com/dellanio/solanomusic/actions/runs/52217088102) · commit [d93ea4a2](https://github.com/dellanio/solanomusic/commit/d93ea4a2dd9d025a9faafdea7a91f5afbd0ae03b) · [PR #1](https://github.com/dellanio/solanomusic/pull/1)
- **Pendências** — Repetir no conjunto integrado.
- **Próxima ação** — Repetir o caso na versão candidata e anexar prova.

## 05 · Alternar a vista

**IMPLEMENTADA** · Dependências 03

- **Aceite** — Exibir Dó4 real no clarinete em Si bemol. Mostrar Ré4 escrito. Alternar duas vezes conserva MIDI 60 e a revisão. M08.
- **Testes** — npm run check e tests/core
- **Resultado** — Base 0.3.0 aprovada em CI. Ver limites da evidência.
- **Evidências, commit e PR** — [Registro](fase-1.md) · [CI 52217088102](https://github.com/dellanio/solanomusic/actions/runs/52217088102) · commit [d93ea4a2](https://github.com/dellanio/solanomusic/commit/d93ea4a2dd9d025a9faafdea7a91f5afbd0ae03b) · [PR #1](https://github.com/dellanio/solanomusic/pull/1)
- **Pendências** — Repetir no conjunto integrado.
- **Próxima ação** — Repetir o caso na versão candidata e anexar prova.

## 06 · Reabrir o projeto

**IMPLEMENTADA** · Dependências 04 05

- **Aceite** — Serializar vozes e vistas. Tentar manifesto de versão futura. Restaurar IDs, eventos e quebras. Versão desconhecida preserva bytes e oferece diagnóstico.
- **Testes** — npm run check e tests/core
- **Resultado** — Base 0.3.0 aprovada em CI. Ver limites da evidência.
- **Evidências, commit e PR** — [Registro](fase-1.md) · [CI 52217088102](https://github.com/dellanio/solanomusic/actions/runs/52217088102) · commit [d93ea4a2](https://github.com/dellanio/solanomusic/commit/d93ea4a2dd9d025a9faafdea7a91f5afbd0ae03b) · [PR #1](https://github.com/dellanio/solanomusic/pull/1)
- **Pendências** — Repetir no conjunto integrado.
- **Próxima ação** — Repetir o caso na versão candidata e anexar prova.

## 07 · Escolher o desenho

**EM VALIDAÇÃO** · Dependências 05

- **Aceite** — Desenhar piano, clarinete, letra e percussão no mesmo trecho. Registrar custo e divergências. Cada cabeça visível é localizada pelo evento certo nos dois níveis de zoom.
- **Testes** — test:layout e test:reference
- **Resultado** — Base 0.3.0 aprovada em CI. Ver limites da evidência.
- **Evidências, commit e PR** — [Registro](fase-1.md) · [CI 52217088102](https://github.com/dellanio/solanomusic/actions/runs/52217088102) · commit [d93ea4a2](https://github.com/dellanio/solanomusic/commit/d93ea4a2dd9d025a9faafdea7a91f5afbd0ae03b) · [PR #1](https://github.com/dellanio/solanomusic/pull/1)
- **Pendências** — Papel, toque ou navegadores físicos conforme o fluxo.
- **Próxima ação** — Repetir o caso na versão candidata e anexar prova.

## 08 · Criar pela biblioteca

**EM VALIDAÇÃO** · Dependências 06

- **Aceite** — Usar Nova partitura com um instrumento e padrões. Gerar oito compassos em 4/4 a 96 bpm. Cursor no tempo 1. Criar a primeira nota em até 90 s no piloto.
- **Testes** — npm run check e test:web
- **Resultado** — Base 0.3.0 aprovada em CI. Ver limites da evidência.
- **Evidências, commit e PR** — [Registro](fase-2.md) · [CI 52217088102](https://github.com/dellanio/solanomusic/actions/runs/52217088102) · commit [8da72e7a](https://github.com/dellanio/solanomusic/commit/8da72e7a123583660615433ad4a550fe7ac4f3fa) · [PR #2](https://github.com/dellanio/solanomusic/pull/2)
- **Pendências** — Primeira nota cronometrada com pessoas.
- **Próxima ação** — Cronometrar desde a biblioteca, sem ajuda.

## 09 · Selecionar por tempo

**EM VALIDAÇÃO** · Dependências 07 08

- **Aceite** — Clicar no tempo 3 a 100% e 200%, antes e depois de repaginar. As quatro tentativas retornam o mesmo compasso, voz e instante 1/2.
- **Testes** — npm run check e test:web
- **Resultado** — Base 0.3.0 aprovada em CI. Ver limites da evidência.
- **Evidências, commit e PR** — [Registro](fase-2.md) · [CI 52217088102](https://github.com/dellanio/solanomusic/actions/runs/52217088102) · commit [8da72e7a](https://github.com/dellanio/solanomusic/commit/8da72e7a123583660615433ad4a550fe7ac4f3fa) · [PR #2](https://github.com/dellanio/solanomusic/pull/2)
- **Pendências** — Papel, toque ou navegadores físicos conforme o fluxo.
- **Próxima ação** — Repetir o caso na versão candidata e anexar prova.

## 10 · Pré-visualizar oitava

**IMPLEMENTADA** · Dependências 09

- **Aceite** — Digitar Mi4, subir uma oitava e cancelar. A prévia mostra Mi5. Cancelar mantém o original e não gera revisão. Confirmar insere uma nota.
- **Testes** — npm run check e test:web
- **Resultado** — Base 0.3.0 aprovada em CI. Ver limites da evidência.
- **Evidências, commit e PR** — [Registro](fase-2.md) · [CI 52217088102](https://github.com/dellanio/solanomusic/actions/runs/52217088102) · commit [8da72e7a](https://github.com/dellanio/solanomusic/commit/8da72e7a123583660615433ad4a550fe7ac4f3fa) · [PR #2](https://github.com/dellanio/solanomusic/pull/2)
- **Pendências** — Repetir no conjunto integrado.
- **Próxima ação** — Repetir o caso na versão candidata e anexar prova.

## 11 · Fixar a paleta

**IMPLEMENTADA** · Dependências 09

- **Aceite** — Arrastar a 24 px da borda e repetir usando só os botões. O encaixe é equivalente. Esc cancela o arraste, sem gravar comando musical.
- **Testes** — npm run check e test:web
- **Resultado** — Base 0.3.0 aprovada em CI. Ver limites da evidência.
- **Evidências, commit e PR** — [Registro](fase-2.md) · [CI 52217088102](https://github.com/dellanio/solanomusic/actions/runs/52217088102) · commit [8da72e7a](https://github.com/dellanio/solanomusic/commit/8da72e7a123583660615433ad4a550fe7ac4f3fa) · [PR #2](https://github.com/dellanio/solanomusic/pull/2)
- **Pendências** — Repetir no conjunto integrado.
- **Próxima ação** — Repetir o caso na versão candidata e anexar prova.

## 12 · Recuperar a bandeja

**EM VALIDAÇÃO** · Dependências 11

- **Aceite** — Reduzir a largura de 1024 para 360 px e restaurar. Bandeja acessível, foco preservado, seleção visível e alvos de 44 px. Posição fora do projeto.
- **Testes** — npm run check e test:web
- **Resultado** — Base 0.3.0 aprovada em CI. Ver limites da evidência.
- **Evidências, commit e PR** — [Registro](fase-2.md) · [CI 52217088102](https://github.com/dellanio/solanomusic/actions/runs/52217088102) · commit [8da72e7a](https://github.com/dellanio/solanomusic/commit/8da72e7a123583660615433ad4a550fe7ac4f3fa) · [PR #2](https://github.com/dellanio/solanomusic/pull/2)
- **Pendências** — Papel, toque ou navegadores físicos conforme o fluxo.
- **Próxima ação** — Repetir o caso na versão candidata e anexar prova.

## 13 · Aplicar acento em lote

**IMPLEMENTADA** · Dependências 04 09

- **Aceite** — Marcar quatro notas por clique e por símbolo arrastado. As mesmas quatro recebem acentos. Soltar fora não altera nada. Um desfazer remove os quatro.
- **Testes** — npm run check e test:web
- **Resultado** — Base 0.3.0 aprovada em CI. Ver limites da evidência.
- **Evidências, commit e PR** — [Registro](fase-2.md) · [CI 52217088102](https://github.com/dellanio/solanomusic/actions/runs/52217088102) · commit [8da72e7a](https://github.com/dellanio/solanomusic/commit/8da72e7a123583660615433ad4a550fe7ac4f3fa) · [PR #2](https://github.com/dellanio/solanomusic/pull/2)
- **Pendências** — Repetir no conjunto integrado.
- **Próxima ação** — Repetir o caso na versão candidata e anexar prova.

## 14 · Buscar um comando

**IMPLEMENTADA** · Dependências 08

- **Aceite** — Buscar “anacruze” e usar um atalho durante a escrita de letra. Busca oferece Anacruse. A digitação na letra não insere nota nem aciona atalho.
- **Testes** — npm run check e test:web
- **Resultado** — Base 0.3.0 aprovada em CI. Ver limites da evidência.
- **Evidências, commit e PR** — [Registro](fase-2.md) · [CI 52217088102](https://github.com/dellanio/solanomusic/actions/runs/52217088102) · commit [8da72e7a](https://github.com/dellanio/solanomusic/commit/8da72e7a123583660615433ad4a550fe7ac4f3fa) · [PR #2](https://github.com/dellanio/solanomusic/pull/2)
- **Pendências** — Repetir no conjunto integrado.
- **Próxima ação** — Repetir o caso na versão candidata e anexar prova.

## 15 · Acrescentar anacruse

**IMPLEMENTADA** · Dependências 03 04

- **Aceite** — Adicionar 1/16 a uma obra já preenchida. O primeiro compasso parcial aceita só 1/16. Seguintes e fórmula 4/4 intactos. M02.
- **Testes** — npm run check e test:web
- **Resultado** — Base 0.3.0 aprovada em CI. Ver limites da evidência.
- **Evidências, commit e PR** — [Registro](fase-2.md) · [CI 52217088102](https://github.com/dellanio/solanomusic/actions/runs/52217088102) · commit [8da72e7a](https://github.com/dellanio/solanomusic/commit/8da72e7a123583660615433ad4a550fe7ac4f3fa) · [PR #2](https://github.com/dellanio/solanomusic/pull/2)
- **Pendências** — Repetir no conjunto integrado.
- **Próxima ação** — Repetir o caso na versão candidata e anexar prova.

## 16 · Distinguir ligaduras

**IMPLEMENTADA** · Dependências 03 04

- **Aceite** — Ligar duas notas de mesma altura de dois modos. Prolongamento gera um ataque, expressão gera dois. Remover âncora sinaliza vínculo inválido. M04.
- **Testes** — npm run check e test:web
- **Resultado** — Base 0.3.0 aprovada em CI. Ver limites da evidência.
- **Evidências, commit e PR** — [Registro](fase-2.md) · [CI 52217088102](https://github.com/dellanio/solanomusic/actions/runs/52217088102) · commit [8da72e7a](https://github.com/dellanio/solanomusic/commit/8da72e7a123583660615433ad4a550fe7ac4f3fa) · [PR #2](https://github.com/dellanio/solanomusic/pull/2)
- **Pendências** — Repetir no conjunto integrado.
- **Próxima ação** — Repetir o caso na versão candidata e anexar prova.

## 17 · Copiar uma tercina

**IMPLEMENTADA** · Dependências 03 04

- **Aceite** — Copiar o segundo tempo numa voz diferente e repetir com grupo incompleto. Tercina inteira mantém 3 para 2 e duração total. Grupo cortado pede decisão. M05.
- **Testes** — npm run check e test:web
- **Resultado** — Base 0.3.0 aprovada em CI. Ver limites da evidência.
- **Evidências, commit e PR** — [Registro](fase-2.md) · [CI 52217088102](https://github.com/dellanio/solanomusic/actions/runs/52217088102) · commit [8da72e7a](https://github.com/dellanio/solanomusic/commit/8da72e7a123583660615433ad4a550fe7ac4f3fa) · [PR #2](https://github.com/dellanio/solanomusic/pull/2)
- **Pendências** — Repetir no conjunto integrado.
- **Próxima ação** — Repetir o caso na versão candidata e anexar prova.

## 18 · Ancorar estrofes

**IMPLEMENTADA** · Dependências 09 16

- **Aceite** — Colar duas estrofes com hífen, melisma e pausas. Sílabas pulam pausas e permanecem no evento correspondente ao repaginar. M11.
- **Testes** — npm run check e test:web
- **Resultado** — Base 0.3.0 aprovada em CI. Ver limites da evidência.
- **Evidências, commit e PR** — [Registro](fase-2.md) · [CI 52217088102](https://github.com/dellanio/solanomusic/actions/runs/52217088102) · commit [8da72e7a](https://github.com/dellanio/solanomusic/commit/8da72e7a123583660615433ad4a550fe7ac4f3fa) · [PR #2](https://github.com/dellanio/solanomusic/pull/2)
- **Pendências** — Repetir no conjunto integrado.
- **Próxima ação** — Repetir o caso na versão candidata e anexar prova.

## 19 · Transpor cifras

**IMPLEMENTADA** · Dependências 05 09

- **Aceite** — Transpor Ré/Fá sustenido um tom acima e incluir texto livre. Mi/Sol sustenido no resultado. O texto livre fica intacto e marcado para revisão.
- **Testes** — npm run check e test:web
- **Resultado** — Base 0.3.0 aprovada em CI. Ver limites da evidência.
- **Evidências, commit e PR** — [Registro](fase-2.md) · [CI 52217088102](https://github.com/dellanio/solanomusic/actions/runs/52217088102) · commit [8da72e7a](https://github.com/dellanio/solanomusic/commit/8da72e7a123583660615433ad4a550fe7ac4f3fa) · [PR #2](https://github.com/dellanio/solanomusic/pull/2)
- **Pendências** — Repetir no conjunto integrado.
- **Próxima ação** — Repetir o caso na versão candidata e anexar prova.

## 20 · Criar e ordenar blocos

**IMPLEMENTADA** · Dependências 04 08

- **Aceite** — Duplicar um trecho e mover o quarto para o início. IDs distintos, numeração de 1 a 4 e ordem correta. Desfazer preserva o conteúdo de todos.
- **Testes** — npm run check e test:web
- **Resultado** — Base 0.3.0 aprovada em CI. Ver limites da evidência.
- **Evidências, commit e PR** — [Registro](fase-2.md) · [CI 52217088102](https://github.com/dellanio/solanomusic/actions/runs/52217088102) · commit [8da72e7a](https://github.com/dellanio/solanomusic/commit/8da72e7a123583660615433ad4a550fe7ac4f3fa) · [PR #2](https://github.com/dellanio/solanomusic/pull/2)
- **Pendências** — Repetir no conjunto integrado.
- **Próxima ação** — Repetir o caso na versão candidata e anexar prova.

## 21 · Provar a folha A4

**EM VALIDAÇÃO** · Dependências 07 20

- **Aceite** — Dispor quatro trechos de dois compassos. Acrescentar conteúdo que não caiba. Com margens de 15 mm e pauta de 7 mm, o caso curto cabe. No caso longo, avisar o primeiro excedente.
- **Testes** — npm run check e test:web
- **Resultado** — Base 0.3.0 aprovada em CI. Ver limites da evidência.
- **Evidências, commit e PR** — [Registro](fase-2.md) · [CI 52217088102](https://github.com/dellanio/solanomusic/actions/runs/52217088102) · commit [8da72e7a](https://github.com/dellanio/solanomusic/commit/8da72e7a123583660615433ad4a550fe7ac4f3fa) · [PR #2](https://github.com/dellanio/solanomusic/pull/2)
- **Pendências** — Papel, toque ou navegadores físicos conforme o fluxo.
- **Próxima ação** — Repetir o caso na versão candidata e anexar prova.

## 22 · Entrar com Google

**EM VALIDAÇÃO** · Dependências 06

- **Aceite** — Cancelar a primeira tentativa e concluir a segunda pelo Firebase. Uma sessão ativa, biblioteca do usuário certo, sem solicitar Drive. I01.
- **Testes** — npm run check, test:web e test:emulators
- **Resultado** — Base 0.3.0 aprovada em CI. Ver limites da evidência.
- **Evidências, commit e PR** — [Registro](fase-3.md) · [CI 52217088102](https://github.com/dellanio/solanomusic/actions/runs/52217088102) · commit [10c77c67](https://github.com/dellanio/solanomusic/commit/10c77c67433cf9b3f927c360d1db5f4c8482361e) · [PR #3](https://github.com/dellanio/solanomusic/pull/3)
- **Pendências** — Contas, domínios e dispositivos de homologação.
- **Próxima ação** — Repetir o caso com dois usuários e verificar o isolamento.

## 23 · Isolar proprietários

**EM VALIDAÇÃO** · Dependências 22

- **Aceite** — Tentar ler obra de A com sessão B e com sessão vencida. B não vê título, revisão ou objeto. Sessão vencida pede autenticação. I05.
- **Testes** — npm run check, test:web e test:emulators
- **Resultado** — Base 0.3.0 aprovada em CI. Ver limites da evidência.
- **Evidências, commit e PR** — [Registro](fase-3.md) · [CI 52217088102](https://github.com/dellanio/solanomusic/actions/runs/52217088102) · commit [10c77c67](https://github.com/dellanio/solanomusic/commit/10c77c67433cf9b3f927c360d1db5f4c8482361e) · [PR #3](https://github.com/dellanio/solanomusic/pull/3)
- **Pendências** — Contas, domínios e dispositivos de homologação.
- **Próxima ação** — Repetir o caso com dois usuários e verificar o isolamento.

## 24 · Gravar revisão

**EM VALIDAÇÃO** · Dependências 23

- **Aceite** — Enviar duas vezes a mesma operação e depois alterar a base. Só uma revisão para o mesmo pedido. Base antiga com operação nova devolve 409.
- **Testes** — npm run check, test:web e test:emulators
- **Resultado** — Base 0.3.0 aprovada em CI. Ver limites da evidência.
- **Evidências, commit e PR** — [Registro](fase-3.md) · [CI 52217088102](https://github.com/dellanio/solanomusic/actions/runs/52217088102) · commit [10c77c67](https://github.com/dellanio/solanomusic/commit/10c77c67433cf9b3f927c360d1db5f4c8482361e) · [PR #3](https://github.com/dellanio/solanomusic/pull/3)
- **Pendências** — Contas, domínios e dispositivos de homologação.
- **Próxima ação** — Repetir o caso com dois usuários e verificar o isolamento.

## 25 · Recuperar rascunho

**EM VALIDAÇÃO** · Dependências 06 24

- **Aceite** — Perder a rede após editar e fechar após confirmação local. No aparelho confiável, recuperar a última edição. Reconectar grava uma vez. I02.
- **Testes** — npm run check, test:web e test:emulators
- **Resultado** — Base 0.3.0 aprovada em CI. Ver limites da evidência.
- **Evidências, commit e PR** — [Registro](fase-3.md) · [CI 52217088102](https://github.com/dellanio/solanomusic/actions/runs/52217088102) · commit [10c77c67](https://github.com/dellanio/solanomusic/commit/10c77c67433cf9b3f927c360d1db5f4c8482361e) · [PR #3](https://github.com/dellanio/solanomusic/pull/3)
- **Pendências** — Contas, domínios e dispositivos de homologação.
- **Próxima ação** — Repetir o caso com dois usuários e verificar o isolamento.

## 26 · Resolver duas abas

**EM VALIDAÇÃO** · Dependências 24 25

- **Aceite** — Editar a mesma base em duas abas, salvar uma após a outra. Comparação mostra ambas. Criar cópia não substitui a primeira. I03.
- **Testes** — npm run check, test:web e test:emulators
- **Resultado** — Base 0.3.0 aprovada em CI. Ver limites da evidência.
- **Evidências, commit e PR** — [Registro](fase-3.md) · [CI 52217088102](https://github.com/dellanio/solanomusic/actions/runs/52217088102) · commit [10c77c67](https://github.com/dellanio/solanomusic/commit/10c77c67433cf9b3f927c360d1db5f4c8482361e) · [PR #3](https://github.com/dellanio/solanomusic/pull/3)
- **Pendências** — Contas, domínios e dispositivos de homologação.
- **Próxima ação** — Repetir o caso com dois usuários e verificar o isolamento.

## 27 · Restaurar o histórico

**EM VALIDAÇÃO** · Dependências 24

- **Aceite** — Restaurar revisão 2 quando a última é 5. Cria a 6 com conteúdo da 2. A 5 permanece disponível. I11.
- **Testes** — npm run check, test:web e test:emulators
- **Resultado** — Base 0.3.0 aprovada em CI. Ver limites da evidência.
- **Evidências, commit e PR** — [Registro](fase-3.md) · [CI 52217088102](https://github.com/dellanio/solanomusic/actions/runs/52217088102) · commit [10c77c67](https://github.com/dellanio/solanomusic/commit/10c77c67433cf9b3f927c360d1db5f4c8482361e) · [PR #3](https://github.com/dellanio/solanomusic/pull/3)
- **Pendências** — Contas, domínios e dispositivos de homologação.
- **Próxima ação** — Repetir o caso com dois usuários e verificar o isolamento.

## 28 · Sair em aparelho comum

**EM VALIDAÇÃO** · Dependências 22 25

- **Aceite** — Sair de A, entrar como B e voltar pelo histórico do navegador. Não expor rascunho, miniatura ou nomes de A. Avisar sobre pendências antes de apagar. I05.
- **Testes** — npm run check, test:web e test:emulators
- **Resultado** — Base 0.3.0 aprovada em CI. Ver limites da evidência.
- **Evidências, commit e PR** — [Registro](fase-3.md) · [CI 52217088102](https://github.com/dellanio/solanomusic/actions/runs/52217088102) · commit [10c77c67](https://github.com/dellanio/solanomusic/commit/10c77c67433cf9b3f927c360d1db5f4c8482361e) · [PR #3](https://github.com/dellanio/solanomusic/pull/3)
- **Pendências** — Contas, domínios e dispositivos de homologação.
- **Próxima ação** — Repetir o caso com dois usuários e verificar o isolamento.

## 29 · Pedir acesso ao Drive

**EM VALIDAÇÃO** · Dependências 22

- **Aceite** — Escolher Drive, negar o pedido, criar outra obra. Continuar salvando na conta e baixando localmente. Solicitar apenas drive.file ao reconectar. I01.
- **Testes** — Testes do cliente Drive, sincronização e biblioteca, test:web
- **Resultado** — Base 0.3.0 aprovada em CI. Ver limites da evidência.
- **Evidências, commit e PR** — [Registro](fase-3.md) · [CI 52217088102](https://github.com/dellanio/solanomusic/actions/runs/52217088102) · commit [10c77c67](https://github.com/dellanio/solanomusic/commit/10c77c67433cf9b3f927c360d1db5f4c8482361e) · [PR #3](https://github.com/dellanio/solanomusic/pull/3)
- **Pendências** — Contas, domínios e dispositivos de homologação.
- **Próxima ação** — Repetir o caso com dois usuários e verificar o isolamento.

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
- **Testes** — Testes do cliente Drive, sincronização e biblioteca, test:web
- **Resultado** — Base 0.3.0 aprovada em CI. Ver limites da evidência.
- **Evidências, commit e PR** — [Registro](fase-3.md) · [CI 52217088102](https://github.com/dellanio/solanomusic/actions/runs/52217088102) · commit [10c77c67](https://github.com/dellanio/solanomusic/commit/10c77c67433cf9b3f927c360d1db5f4c8482361e) · [PR #3](https://github.com/dellanio/solanomusic/pull/3)
- **Pendências** — Contas, domínios e dispositivos de homologação.
- **Próxima ação** — Repetir o caso com dois usuários e verificar o isolamento.

## 32 · Retomar envio

**EM VALIDAÇÃO** · Dependências 31

- **Aceite** — Expirar autorização depois do envio e antes da confirmação. Reautorizar por gesto, localizar o pedido anterior e evitar cópia duplicada. I04.
- **Testes** — Testes do cliente Drive, sincronização e biblioteca, test:web
- **Resultado** — Base 0.3.0 aprovada em CI. Ver limites da evidência.
- **Evidências, commit e PR** — [Registro](fase-3.md) · [CI 52217088102](https://github.com/dellanio/solanomusic/actions/runs/52217088102) · commit [10c77c67](https://github.com/dellanio/solanomusic/commit/10c77c67433cf9b3f927c360d1db5f4c8482361e) · [PR #3](https://github.com/dellanio/solanomusic/pull/3)
- **Pendências** — Contas, domínios e dispositivos de homologação.
- **Próxima ação** — Repetir o caso com dois usuários e verificar o isolamento.

## 33 · Proteger edição externa

**EM VALIDAÇÃO** · Dependências 31

- **Aceite** — Modificar a cópia fora do editor antes de novo envio. Oferecer nova cópia com outro nome. Preservar o arquivo modificado e a revisão da conta.
- **Testes** — Testes do cliente Drive, sincronização e biblioteca, test:web
- **Resultado** — Base 0.3.0 aprovada em CI. Ver limites da evidência.
- **Evidências, commit e PR** — [Registro](fase-3.md) · [CI 52217088102](https://github.com/dellanio/solanomusic/actions/runs/52217088102) · commit [10c77c67](https://github.com/dellanio/solanomusic/commit/10c77c67433cf9b3f927c360d1db5f4c8482361e) · [PR #3](https://github.com/dellanio/solanomusic/pull/3)
- **Pendências** — Contas, domínios e dispositivos de homologação.
- **Próxima ação** — Repetir o caso com dois usuários e verificar o isolamento.

## 34 · Separar os três estados

**EM VALIDAÇÃO** · Dependências 25 31

- **Aceite** — Combinar rascunho pendente, conta r18 e Drive r16. Mostrar “Neste aparelho”, “Na conta · 18” e “Drive · 16”. Atualizar apenas o destino confirmado.
- **Testes** — Testes do cliente Drive, sincronização e biblioteca, test:web
- **Resultado** — Base 0.3.0 aprovada em CI. Ver limites da evidência.
- **Evidências, commit e PR** — [Registro](fase-3.md) · [CI 52217088102](https://github.com/dellanio/solanomusic/actions/runs/52217088102) · commit [10c77c67](https://github.com/dellanio/solanomusic/commit/10c77c67433cf9b3f927c360d1db5f4c8482361e) · [PR #3](https://github.com/dellanio/solanomusic/pull/3)
- **Pendências** — Contas, domínios e dispositivos de homologação.
- **Próxima ação** — Repetir o caso com dois usuários e verificar o isolamento.

## 35 · Preparar para a aula

**EM VALIDAÇÃO** · Dependências 25 28

- **Aceite** — Interromper o cache no meio do preparo e testar sessão expirada. Só indicar disponível após completar recursos. Oferecer login para obra protegida e orientar sobre o PDF baixado.
- **Testes** — Testes do cliente Drive, sincronização e biblioteca, test:web
- **Resultado** — Base 0.3.0 aprovada em CI. Ver limites da evidência.
- **Evidências, commit e PR** — [Registro](fase-3.md) · [CI 52217088102](https://github.com/dellanio/solanomusic/actions/runs/52217088102) · commit [10c77c67](https://github.com/dellanio/solanomusic/commit/10c77c67433cf9b3f927c360d1db5f4c8482361e) · [PR #3](https://github.com/dellanio/solanomusic/pull/3)
- **Pendências** — Contas, domínios e dispositivos de homologação.
- **Próxima ação** — Repetir o caso com dois usuários e verificar o isolamento.

## 36 · Validar um perfil

**EM VALIDAÇÃO** · Dependências 05 08

- **Aceite** — Cadastrar instrumento ausente e repetir sem amostra aprovada. Reabrir nome, clave, linhas, transposição e extensão. Indicar o substituto sonoro. Repetir por perfil P0.
- **Testes** — tests/core/instruments, tests/web/ensemble, formation e score-grid
- **Resultado** — 66 perfis P0 com campos de escrita e substituição declarada. 128 fichas de expansão identificadas. Grade, piano e projetos antigos aceitos nos testes.
- **Evidências, commit e PR** — [Registro](perfis.md) · [CI 52230069061](https://github.com/dellanio/solanomusic/actions/runs/52230069061) · commit [b2c5f7ff](https://github.com/dellanio/solanomusic/commit/b2c5f7ffcd54ced6786b9649bdf780c9deba0c78) · [PR #4](https://github.com/dellanio/solanomusic/pull/4)
- **Pendências** — Revisão por músicos e validação de timbres reais.
- **Próxima ação** — Confirmar extensões, grafia e substitutos das 66 fichas.

## 37 · Vincular a TAB

**EM VALIDAÇÃO** · Dependências 36

- **Aceite** — Trocar afinação mantendo ora a casa, ora a altura. Preservar a opção pedida, indicar posições impossíveis e emitir um só ataque. M07.
- **Testes** — tests/core/instruments/tab e variants, tests/web/formation e ensemble.browser
- **Resultado** — Mapeamento de corda e casa, ordens, acordes e afinação independente. Ajuste da sexta corda exercitado no Chromium.
- **Evidências, commit e PR** — [Registro](perfis.md) · [CI 52230069061](https://github.com/dellanio/solanomusic/actions/runs/52230069061) · commit [ee45fc19](https://github.com/dellanio/solanomusic/commit/ee45fc1947bbabfacbcc33a967e8005acf4b8b1e) · [PR #4](https://github.com/dellanio/solanomusic/pull/4)
- **Pendências** — Revisão física das afinações e das posições alternativas.
- **Próxima ação** — Repetir M07 em dispositivo físico com instrumentista.

## 38 · Mapear percussão

**EM VALIDAÇÃO** · Dependências 36

- **Aceite** — Tocar dois golpes na mesma linha com cabeças diferentes. Os dois sons são distintos. Pré-escuta não grava e o mapa é recuperado ao reabrir. M09.
- **Testes** — tests/core/instruments/kit e variants, tests/web/ensemble.browser
- **Resultado** — 18 mapas com 58 golpes, escolha por cabeça, linha e entrada. Pré-escuta sem escrita comprovada.
- **Evidências, commit e PR** — [Registro](perfis.md) · [CI 52230069061](https://github.com/dellanio/solanomusic/actions/runs/52230069061) · commit [13fa3c48](https://github.com/dellanio/solanomusic/commit/13fa3c48e0ec321b9d4c4b5959ba14098c352fb0) · [PR #4](https://github.com/dellanio/solanomusic/pull/4)
- **Pendências** — Validação auditiva das substituições.
- **Próxima ação** — Ouvir os mapas e validar M09 com equipamento MIDI.

## 39 · Receber MIDI por etapas

**EM VALIDAÇÃO** · Dependências 10 36

- **Aceite** — Entrar com nota 60, soltar a tecla e negar acesso na segunda execução. Uma nota com duração escolhida. Sem permissão, teclado virtual e digitação continuam disponíveis.
- **Testes** — tests/web/midi-input e ensemble.browser
- **Resultado** — Entrada apenas no ataque, avanço entre compassos e fallback para teclado virtual. Nota real inserida no Chromium.
- **Evidências, commit e PR** — [CI 52230069061](https://github.com/dellanio/solanomusic/actions/runs/52230069061) · commit [5388d9e4](https://github.com/dellanio/solanomusic/commit/5388d9e471d932dbc56622d2ac1dd6c5022bd3fa) · [PR #4](https://github.com/dellanio/solanomusic/pull/4)
- **Pendências** — Acesso Web MIDI físico.
- **Próxima ação** — Testar conexão, recusa e remoção do dispositivo em aula.

## 40 · Ordenar repetições

**EM VALIDAÇÃO** · Dependências 16 17

- **Aceite** — Testar duas casas, Coda válida e Coda ausente. Sequência igual à referência. Destino ausente interrompe com localização e impede laço infinito. M10.
- **Testes** — tests/core/play/route e selection
- **Resultado** — Repetições, duas casas, saltos e mensagens de destino inválido conferidos.
- **Evidências, commit e PR** — [CI 52230069061](https://github.com/dellanio/solanomusic/actions/runs/52230069061) · commit [113e48fc](https://github.com/dellanio/solanomusic/commit/113e48fca27dce94aba37ffbc18d23da2a07dc62) · [PR #4](https://github.com/dellanio/solanomusic/pull/4)
- **Pendências** — Ouvir a execução integral nos aparelhos alvo.
- **Próxima ação** — Conferir M10 no roteiro integrado.

## 41 · Ouvir com modo leve

**EM VALIDAÇÃO** · Dependências 36 40

- **Aceite** — Desativar o banco principal e desligar a rede durante o ensaio preparado. Reproduzir com amostra autorizada ou identificar o recurso em falta. Não alterar o perfil final. I10.
- **Testes** — tests/web/audio/mix, playback e ensemble.browser
- **Resultado** — Síntese e limitação de vozes na prévia, com perfil de saída independente.
- **Evidências, commit e PR** — [Registro](audio.md) · [CI 52230069061](https://github.com/dellanio/solanomusic/actions/runs/52230069061) · commit [99289225](https://github.com/dellanio/solanomusic/commit/99289225b2a8327355ac7e448755e20dfcfc377d) · [PR #4](https://github.com/dellanio/solanomusic/pull/4)
- **Pendências** — Escuta de cinco minutos em aparelho e validação sem rede.
- **Próxima ação** — Testar I10 na aula preparada.

## 42 · Separar solo e mistura

**EM VALIDAÇÃO** · Dependências 41

- **Aceite** — Solar o sax no ensaio e pedir exportação completa. Mistura completa lista seis partes. A opção de mistura atual lista apenas o solo. I07.
- **Testes** — tests/web/audio/mix, ensemble.browser e tests/workers/audio
- **Resultado** — Solo e silêncio por instrumento, timbre, panorama e volume. A mistura completa preserva as seis partes.
- **Evidências, commit e PR** — [Registro](audio.md) · [CI 52230069061](https://github.com/dellanio/solanomusic/actions/runs/52230069061) · commit [d7842077](https://github.com/dellanio/solanomusic/commit/d784207719c58e62f68d402e60ae4eced6d8dff3) · [PR #4](https://github.com/dellanio/solanomusic/pull/4)
- **Pendências** — Audição independente do arquivo entregue.
- **Próxima ação** — Verificar I07 com a saída da interface.

## 43 · Isolar a leitura

**EM VALIDAÇÃO** · Dependências 06

- **Aceite** — Testar arquivo válido, contêiner acima da cota e manifesto inválido. Válido chega ao leitor. Excesso devolve 413 e estrutura inválida 422, sem criar obra.
- **Testes** — tests/workers/xml e tests/web/import.browser.test.ts
- **Resultado** — 43 testes de XML/MXL e 4 fluxos de importação no Chrome passaram. Prévia, relatório e cancelamento sem substituir o original.
- **Evidências, commit e PR** — [Registro](intercambio.md) · [CI 52231729487](https://github.com/dellanio/solanomusic/actions/runs/52231729487) · commit [56e0a0cd](https://github.com/dellanio/solanomusic/commit/56e0a0cd4802841ebf6fa0eb8e7f93396bc070c2) · [PR #4](https://github.com/dellanio/solanomusic/pull/4)
- **Pendências** — Amostras controladas. Conferência em outros editores e com acervo autorizado pendente.
- **Próxima ação** — Repetir a matriz externa com documentos de controle por versão.

## 44 · Avaliar .enc

**PENDENTE** · Dependências 43

- **Aceite** — Comparar controles com letra, articulação e quiáltera aninhada. Documentar perdas e licenças. Sem referência ou com perda oculta, manter leitura direta desativada.
- **Testes** — —
- **Resultado** — Sem execução registrada.
- **Evidências, commit e PR** — Sem registro.
- **Pendências** — Dependências e teste inicial.
- **Próxima ação** — Comparar controles com letra, articulação e quiáltera aninhada.

## 45 · Avaliar .musx

**PENDENTE** · Dependências 43

- **Aceite** — Comparar Denigma e referência com eventos em 200, 201 e no final. Registrar contagens e vozes por parte. Habilitar só combinações que cumprirem a prova de integridade.
- **Testes** — —
- **Resultado** — Sem execução registrada.
- **Evidências, commit e PR** — Sem registro.
- **Pendências** — Dependências e teste inicial.
- **Próxima ação** — Comparar Denigma e referência com eventos em 200, 201 e no final.

## 46 · Ler MusicXML e MXL

**EM VALIDAÇÃO** · Dependências 17 43

- **Aceite** — Abrir ornamento antes de tercina em XML e MXL equivalentes. Mesma sequência e próximo compasso intacto. Falha estrutural bloqueia criação normal. I09.
- **Testes** — tests/workers/xml e tests/web/import.browser.test.ts
- **Resultado** — 43 testes de XML/MXL e 4 fluxos de importação no Chrome passaram. Prévia, relatório e cancelamento sem substituir o original.
- **Evidências, commit e PR** — [Registro](intercambio.md) · [CI 52231729487](https://github.com/dellanio/solanomusic/actions/runs/52231729487) · commit [56e0a0cd](https://github.com/dellanio/solanomusic/commit/56e0a0cd4802841ebf6fa0eb8e7f93396bc070c2) · [PR #4](https://github.com/dellanio/solanomusic/pull/4)
- **Pendências** — Amostras controladas. Conferência em outros editores e com acervo autorizado pendente.
- **Próxima ação** — Repetir a matriz externa com documentos de controle por versão.

## 47 · Relatar ausências

**EM VALIDAÇÃO** · Dependências 18 19 46

- **Aceite** — Comparar XML sem cifras com e sem referência externa. Exibir contagem zero. Só declarar perda confirmada quando o dado anterior for verificável. Manter original.
- **Testes** — tests/workers/xml e tests/web/import.browser.test.ts
- **Resultado** — 43 testes de XML/MXL e 4 fluxos de importação no Chrome passaram. Prévia, relatório e cancelamento sem substituir o original.
- **Evidências, commit e PR** — [Registro](intercambio.md) · [CI 52231729487](https://github.com/dellanio/solanomusic/actions/runs/52231729487) · commit [56e0a0cd](https://github.com/dellanio/solanomusic/commit/56e0a0cd4802841ebf6fa0eb8e7f93396bc070c2) · [PR #4](https://github.com/dellanio/solanomusic/pull/4)
- **Pendências** — Amostras controladas. Conferência em outros editores e com acervo autorizado pendente.
- **Próxima ação** — Repetir a matriz externa com documentos de controle por versão.

## 48 · Importar MIDI

**EM VALIDAÇÃO** · Dependências 40 43

- **Aceite** — Importar tipos 0 e 1 com pulso regular e tercinas. Mostrar faixas, canais e alternativas de quantização. Cancelar não cria projeto.
- **Testes** — tests/workers/midi/import e tests/web/import.browser.test.ts
- **Resultado** — 12 testes do leitor e 4 fluxos no navegador passaram. A grade de tercinas e o canal 10 aparecem na prévia de 360 px.
- **Evidências, commit e PR** — [Registro](intercambio.md) · [CI 52231729487](https://github.com/dellanio/solanomusic/actions/runs/52231729487) · commit [56e0a0cd](https://github.com/dellanio/solanomusic/commit/56e0a0cd4802841ebf6fa0eb8e7f93396bc070c2) · [PR #4](https://github.com/dellanio/solanomusic/pull/4)
- **Pendências** — Amostras controladas. Conferência em outros editores e com acervo autorizado pendente.
- **Próxima ação** — Repetir a matriz externa com documentos de controle por versão.

## 49 · Gerar MusicXML

**EM VALIDAÇÃO** · Dependências 37 38 46

- **Aceite** — Reimportar arquivo com duas vozes, TAB e percussão. Comparar eventos e âncoras. Sinalizar recursos não portáveis. Folha gera um arquivo por bloco.
- **Testes** — tests/workers/xml
- **Resultado** — 43 testes de limites, diferenças, importação e ida e volta passaram, incluindo contêiner, acordes e percussão.
- **Evidências, commit e PR** — [CI 52230069061](https://github.com/dellanio/solanomusic/actions/runs/52230069061) · commit [eef5f669](https://github.com/dellanio/solanomusic/commit/eef5f66918113ce0c820979bd83c66125ec60080) · [PR #4](https://github.com/dellanio/solanomusic/pull/4)
- **Pendências** — Integração da prévia e homologação com documentos externos autorizados.
- **Próxima ação** — Repetir no navegador e anexar a prova de compatibilidade.

## 50 · Vincular parte e grade

**EM VALIDAÇÃO** · Dependências 06 07 36

- **Aceite** — Editar nota na parte e depois mover uma quebra de página. A nota muda na grade. A quebra fica só na parte. Restaurar layout preserva a correção. M06.
- **Testes** — tests/layout/part, tests/web/ensemble.browser
- **Resultado** — Notas compartilhadas com a grade, paginação própria e restauração de layout verificadas.
- **Evidências, commit e PR** — [CI 52230069061](https://github.com/dellanio/solanomusic/actions/runs/52230069061) · commit [bfedeeae](https://github.com/dellanio/solanomusic/commit/bfedeeae705de0ee15aebc6aa65032b3ad974b5a) · [PR #4](https://github.com/dellanio/solanomusic/pull/4)
- **Pendências** — Revisar PDF de grade e partes nos dois leitores.
- **Próxima ação** — Comparar nota, cifras e páginas na saída final.

## 51 · Fixar a revisão da fila

**EM VALIDAÇÃO** · Dependências 23 24

- **Aceite** — Solicitar r18, editar para r19 e cancelar outro pedido. Aceitar com 202. Entregar r18. Cancelamento bloqueia publicação tardia e acesso por outro UID. I05.
- **Testes** — tests/api/jobs/start
- **Resultado** — 10 testes passaram para r18/r19, retomada, cancelamento, isolamento e prazo.
- **Evidências, commit e PR** — [Registro](../fila.md) · [CI 52229730815](https://github.com/dellanio/solanomusic/actions/runs/52229730815) · commit [142efc91](https://github.com/dellanio/solanomusic/commit/142efc913d310531fc13dc555fc79ea7684933b3) · [PR #4](https://github.com/dellanio/solanomusic/pull/4)
- **Pendências** — Ampliação da prova por trecho e confirmação nos emuladores.
- **Próxima ação** — Exercitar saída autenticada e recuperação de servidor.

## 52 · Gerar PDF

**EM EXECUÇÃO** · Dependências 21 50 51

- **Aceite** — Abrir grade, folha e parte transposta em dois leitores. Contagem e quebras iguais à prova. Sem ferramentas impressas, fontes ausentes ou sobreposição de letra. I06.
- **Testes** — tests/web/deliver.browser.test.ts
- **Resultado** — Teste inicial confirmou a ausência do botão de download de PDF.
- **Evidências, commit e PR** — [CI 52231729487](https://github.com/dellanio/solanomusic/actions/runs/52231729487) · commit [54ce2883](https://github.com/dellanio/solanomusic/commit/54ce2883a9dc8460e73df319d59b633d9028b58e) · [PR #4](https://github.com/dellanio/solanomusic/pull/4)
- **Pendências** — Faltam provas das partes e de seus glifos.
- **Próxima ação** — Conferir vetores, número de páginas e diagramação em dois leitores.

## 53 · Gerar MIDI

**EM VALIDAÇÃO** · Dependências 38 40 51

- **Aceite** — Ler tipo 1 em Mido e em duas estações de áudio. 960 pulsos por semínima na base, canal 10 para percussão GM, alturas reais e nenhum ataque sem fim. I08.
- **Testes** — tests/core/play/midi, tools/qa/midi.ts e tools/qa/midi.py
- **Resultado** — Mido e Java Sound concordaram em 98 eventos. 35 ataques, 35 encerramentos, 960 PPQ e canal 10. Vistas idênticas.
- **Evidências, commit e PR** — [Registro](intercambio.md) · [CI 52231216768](https://github.com/dellanio/solanomusic/actions/runs/52231216768) · commit [15530c6f](https://github.com/dellanio/solanomusic/commit/15530c6f41b2714edc9a0077a905aafe5831390b) · [PR #4](https://github.com/dellanio/solanomusic/pull/4)
- **Pendências** — Faltam duas estações de áudio.
- **Próxima ação** — Importar o controle em duas estações, conferir o mapa de andamento e o encerramento das notas.

## 54 · Sintetizar áudio

**EM VALIDAÇÃO** · Dependências 40 42 51

- **Aceite** — Gerar PCM com solo local e perfil de exportação completo. Ouvir as seis partes. Sinalizar amostra ausente antes da entrega. Respeitar cauda e fim do trecho. I07.
- **Testes** — tests/workers/audio, tools/qa/audio.ts e FFmpeg 6.1.1
- **Resultado** — 30 renderizações com p95 de 6,822 s. MP3 decodificado a 44.100 Hz e 192 kbit/s, estéreo, erro de 47,14 ms.
- **Evidências, commit e PR** — [Registro](audio.md) · [CI 52229730815](https://github.com/dellanio/solanomusic/actions/runs/52229730815) · commit [a0fe9b91](https://github.com/dellanio/solanomusic/commit/a0fe9b914c1d396efbbd029b25d94d59f6f0ee42) · [PR #4](https://github.com/dellanio/solanomusic/pull/4)
- **Pendências** — Custo de produção, escuta e dispositivos reais.
- **Próxima ação** — Conferir a prova de cinco minutos e o extrato do serviço.

## 55 · Codificar MP3

**EM VALIDAÇÃO** · Dependências 54

- **Aceite** — Decodificar trecho de referência de três minutos. Estéreo a 44,1 kHz e 192 kbit/s. Sem corte ou saturação. Conferir duração com tolerância de 100 ms após compensação.
- **Testes** — tests/workers/audio, tools/qa/audio.ts e FFmpeg 6.1.1
- **Resultado** — 30 renderizações com p95 de 6,822 s. MP3 decodificado a 44.100 Hz e 192 kbit/s, estéreo, erro de 47,14 ms.
- **Evidências, commit e PR** — [Registro](audio.md) · [CI 52229730815](https://github.com/dellanio/solanomusic/actions/runs/52229730815) · commit [a0fe9b91](https://github.com/dellanio/solanomusic/commit/a0fe9b914c1d396efbbd029b25d94d59f6f0ee42) · [PR #4](https://github.com/dellanio/solanomusic/pull/4)
- **Pendências** — Custo de produção, escuta e dispositivos reais.
- **Próxima ação** — Conferir a prova de cinco minutos e o extrato do serviço.

## 56 · Entregar por destino

**EM EXECUÇÃO** · Dependências 31 49 52 53 55

- **Aceite** — Escolher PDF, MIDI ou MP3 e expirar o acesso ao Drive. Oferecer download da mesma revisão. Reautorizar sem renderizar de novo. Nome inclui escopo e revisão. I04.
- **Testes** — tests/web/drive/artifact
- **Resultado** — Provas de falha inicial da publicação dos artefatos.
- **Evidências, commit e PR** — [CI 52230069061](https://github.com/dellanio/solanomusic/actions/runs/52230069061) · commit [f026473f](https://github.com/dellanio/solanomusic/commit/f026473fe1cf4d7419dcb8e8583a99e2f67fe2aa) · [PR #4](https://github.com/dellanio/solanomusic/pull/4)
- **Pendências** — Validação da escrita e da recuperação.
- **Próxima ação** — Verificar expiração antes e depois do envio.

## 57 · Conferir interfaces

**PENDENTE** · Dependências 12 13 14 15 39 47 48 56

- **Aceite** — Usar leitor de tela, teclado e um único toque sem arrastar. Concluir os cinco fluxos com foco visível, rótulos em português e zoom de 200%. Registrar exceções.
- **Testes** — —
- **Resultado** — Sem execução registrada.
- **Evidências, commit e PR** — Sem registro.
- **Pendências** — Dependências e teste inicial.
- **Próxima ação** — Usar leitor de tela, teclado e um único toque sem arrastar.

## 58 · Medir resposta

**EM EXECUÇÃO** · Dependências 35 41 56

- **Aceite** — Repetir a obra média 30 vezes por configuração. p95 de abertura até 4 s no notebook e 7 s no telefone. Nota visível em até 100 e 150 ms.
- **Testes** — tools/qa/performance.test.ts
- **Resultado** — Quatro falhas esperadas do cálculo de percentis e da filtragem de amostras.
- **Evidências, commit e PR** — [CI 52231729487](https://github.com/dellanio/solanomusic/actions/runs/52231729487) · commit [8306638a](https://github.com/dellanio/solanomusic/commit/8306638a62ac0e19cb7f5c060ff27706cddaabef) · [PR #4](https://github.com/dellanio/solanomusic/pull/4)
- **Pendências** — Sem p95 de dispositivos.
- **Próxima ação** — Implementar o cálculo, instrumentar a obra média e coletar 30 amostras por configuração.

## 59 · Medir áudio e custo

**EM VALIDAÇÃO** · Dependências 55 58

- **Aceite** — Tocar por cinco minutos. Medir 30 renderizações de três minutos. Sem cortes audíveis no modo leve. MP3 em até 90 s no p95 fora da fila. Anotar custo por minuto.
- **Testes** — tests/workers/audio, tools/qa/audio.ts e FFmpeg 6.1.1
- **Resultado** — 30 renderizações com p95 de 6,822 s. MP3 decodificado a 44.100 Hz e 192 kbit/s, estéreo, erro de 47,14 ms.
- **Evidências, commit e PR** — [Registro](audio.md) · [CI 52229730815](https://github.com/dellanio/solanomusic/actions/runs/52229730815) · commit [a0fe9b91](https://github.com/dellanio/solanomusic/commit/a0fe9b914c1d396efbbd029b25d94d59f6f0ee42) · [PR #4](https://github.com/dellanio/solanomusic/pull/4)
- **Pendências** — Custo de produção, escuta e dispositivos reais.
- **Próxima ação** — Conferir a prova de cinco minutos e o extrato do serviço.

## 60 · Auditar a recuperação

**EM VALIDAÇÃO** · Dependências 26 27 28 32 33 34 35

- **Aceite** — Aplicar I01 a I05 e I11 com rede instável e contas distintas. Os seis casos passam sem perda, exposição ou duplicação. Restaurar um backup em ambiente isolado.
- **Testes** — tests/api/recovery.test.ts, tools/qa/recuperacao.mjs
- **Resultado** — 4 controles de manifesto e dois ciclos separados de emuladores passaram. Histórico r1 a r4 após remoção e adulteração controladas.
- **Evidências, commit e PR** — [Registro](recuperacao.md) · [CI 52231729487](https://github.com/dellanio/solanomusic/actions/runs/52231729487) · commit [01c13780](https://github.com/dellanio/solanomusic/commit/01c137807e3588f36f408cff37f5f6e7141b823d) · [PR #4](https://github.com/dellanio/solanomusic/pull/4)
- **Pendências** — Provedores e dispositivos físicos, retenção e tempos de restauração do serviço.
- **Próxima ação** — Repetir I01–I05 e I11 nas contas de homologação.

## 61 · Verificar direitos

**PENDENTE** · Dependências 36 44 45 55

- **Aceite** — Associar código, fontes, timbres e conversores às respectivas licenças. Nenhum ativo sem autorização na distribuição. Remover leitor ou amostra pendente e testar o substituto.
- **Testes** — —
- **Resultado** — Sem execução registrada.
- **Evidências, commit e PR** — Sem registro.
- **Pendências** — Dependências e teste inicial.
- **Próxima ação** — Associar código, fontes, timbres e conversores às respectivas licenças.

## 62 · Conduzir piloto docente

**PENDENTE** · Dependências 01 57 60

- **Aceite** — Comparar o processo anterior com a folha de aula e a entrega. Pelo menos 3 de 4 docentes reduzem o tempo. Pelo menos 10 de 12 músicos concluem criar, editar e exportar sem ajuda.
- **Testes** — —
- **Resultado** — Sem execução registrada.
- **Evidências, commit e PR** — Sem registro.
- **Pendências** — Dependências e teste inicial.
- **Próxima ação** — Comparar o processo anterior com a folha de aula e a entrega.

## 63 · Revisar o lançamento

**PENDENTE** · Dependências 57 58 59 60 61 62

- **Aceite** — Consolidar os 22 testes e as metas por plataforma. Registrar aprovação ou bloqueio por fluxo, responsável e nova prova. Toda pendência crítica impede o lançamento.
- **Testes** — —
- **Resultado** — Sem execução registrada.
- **Evidências, commit e PR** — Sem registro.
- **Pendências** — Dependências e teste inicial.
- **Próxima ação** — Consolidar os 22 testes e as metas por plataforma.
