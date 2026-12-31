# Verificação da prévia em 31/12/2026

[PR #83](https://github.com/dellanio/solanomusic/pull/83) sobre dcdac5f · [Candidato 4f45cf0](https://github.com/dellanio/solanomusic/commit/4f45cf0366d896a55b1d58777d9bf32d5876be3d) · [Actions ampliado](https://github.com/dellanio/solanomusic/actions/runs/53037780887)

**Manter a prévia sem lançamento.** Das 64 tarefas, 44 têm aceite técnico registrado, 16 seguem em validação e 4 bloqueadas. A [lista de condições externas](pendencias-externas.md) inclui os aparelhos, o acervo autorizado e a homologação. Participantes foram adiados. Nenhuma contagem de entrevistas, escuta ou piloto foi atribuída a testes sintéticos.

## Conta e Drive

O editor envia o .solano após confirmação da revisão na conta. O usuário escolhe o Drive como destino automático. A biblioteca, o histórico e a recuperação continuam dependentes da conta. Não há migração em massa ou operação exclusivamente pelo Drive. O teste SM-64 comparou o arquivo relido com a revisão da conta, acompanhou o mesmo ID após uma interrupção e criou outra cópia diante de conflito. Sem ETag forte o cliente interrompe a atualização. Duas primeiras criações simultâneas em aparelhos diferentes, antes da indexação do Drive, exigem prova externa.

| Painel | Telas |
| --- | --- |
| Antes, dcdac5f, pasta escolhida | [360](telas/sm64/pasta-drive-360.png) · [1440](telas/sm64/pasta-drive-1440.png) |
| Depois, gravação confirmada | [360](telas/sm64/sm64-360.png) · [390](telas/sm64/sm64-390.png) · [768](telas/sm64/sm64-768.png) · [1024](telas/sm64/sm64-1024.png) · [1366](telas/sm64/sm64-1366.png) · [1440](telas/sm64/sm64-1440.png) · [1920](telas/sm64/sm64-1920.png) |

Capturas em Chromium com titular sintético oculto. O Drive é simulado e Auth e Firestore são emulados. Não há homologação pública, consentimento Google real ou validação em duas contas Google reais. Ver [pré-verificação](homologacao.md).

## Regressão

- Instalação limpa com scripts de instalação desativados, tipos e build do editor e da impressão passaram. Em npm run check, quatro operações de exportação ainda estavam em processamento na leitura. O arquivo repetido passou 23/23. A repetição integral com npm test -- --maxWorkers=2 teve 1.297 aprovados e cinco ignorados por dependerem de emuladores. As 22 provas de npm run test:emulators passaram juntas em 302,60 s com Chromium limitado, incluindo os casos de Firestore. Restauração local em emuladores verificada.
- npm run test:web teve 260 aprovados, 33 falhas e uma omissão inicial. Houve encerramentos de páginas, falha de captura e prazos excedidos com execuções concorrentes. As oito suítes afetadas e a privacidade de PDF passaram 75/75 com PyMuPDF e Chromium limitado a dois processos de renderização, heap de 192 MiB e GPU desativada. Não se isolou um único fator causal. Layout, referência e reabertura pequena e grande passaram. [Firefox e WebKit](https://github.com/dellanio/solanomusic/actions/runs/53037780887/job/164229535699) passaram nos cenários automatizados. Leitores de tela e controlador físico continuam pendentes.
- Revisão de dcdac5f confirmou os controles contra descarte da chave reservada na mixagem e preservação de identificadores legados nos rascunhos. Os testes permanentes de operação e rascunho passaram. Há uma instalação de Zod no lock. O inventário de produção confere com as 300 entradas, incluindo @types/node, playwright-core e undici-types. A [auditoria de procedência](https://github.com/dellanio/solanomusic/actions/runs/53037780887/job/164229535689) reprovou com código 2. As versões 1.1.0 e 1.1.1 e tabelas avulsas divergem apesar do JavaScript reproduzível. A [separação do analisador da aplicação](fontkit.md) preserva o bloqueio de distribuição até revisão. Nenhuma regra de auditoria foi flexibilizada.

## Música e intercâmbio

- [66 perfis](medicoes/sm64/perfis-p0.tsv) verificados na edição, reabertura, impressão e MIDI com leitura independente por PyMuPDF e Mido. O travessão indica observação vazia. MIDI também passou no JDK. XML e MXL passaram nos controles sintéticos, com [diferenças entre leitores](musicxml.md) para ligaduras, TAB e andamento. Sem acervo autorizado de Encore e Finale, manter conversão assistida e preservar o original.
- [Cinco minutos](medicoes/sm64/light.json) sem rede, 10.000 ataques, 10.000 paradas, 834 posições do cursor e nenhum atraso registrado. [MP3 sob carga local](medicoes/sm64/audio.json) em prioridade reduzida teve p95 de 92,806 s, acima de 90 s, com 30 arquivos idênticos. O [codificador no Actions](https://github.com/dellanio/solanomusic/actions/runs/53037780887/job/164229535752) teve p95 de 10,059 s e o [serviço isolado](https://github.com/dellanio/solanomusic/actions/runs/53037780887/job/164229535787) de 11,502 s fora da fila, cada um com 30 amostras. Decodificação estéreo em 44,1 kHz e 192 kbit/s, 180,297 s e pico de 0,262. Treze cenários da planilha recalculados com formulas 1.3.4 após interrupção do LibreOffice local. Não há tarifas ou faturamento reais.

## SM-58 · p95 em milissegundos

Cada linha representa 30 pares, na ordem primeira abertura e reabertura. Largura simulada não certifica aparelho físico.

| Executor | Abertura | Nota | Persistência local |
| --- | ---: | ---: | ---: |
| [Actions 1440](https://github.com/dellanio/solanomusic/actions/runs/53037780887/job/164229535765) | 774 / 726,9 | 45,1 / 51,6 | 15,6 / 16,7 |
| [Actions 360](https://github.com/dellanio/solanomusic/actions/runs/53037780887/job/164229535844) | 960,3 / 837,8 | 55,2 / 62,2 | 22,3 / 26,6 |
| [Local 1440](medicoes/sm64/performance-1440.json) | 3553,3 / 2835,7 | 159,6 / 676,7 | 71,6 / 50,3 |
| [Local 360](medicoes/sm64/performance-360.json) | 3580,9 / 2844,1 | 233,5 / 302 | 78,8 / 119,7 |

A inserção local excedeu 100 e 150 ms. Na [série autenticada](https://github.com/dellanio/solanomusic/actions/runs/53037780887/job/164229535832), a confirmação automática a frio levou 1775,4 ms e a persistência local 251,8 ms contra a meta de 250 ms. Repetir com medição por etapa de validação, gravação no IndexedDB e redesenho nos equipamentos previstos. A abertura em grande escala com 60.000 eventos teve p95 de 439,7 ms no teste de armazenamento do Actions, que mede somente a reabertura dos dados.
