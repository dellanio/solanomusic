# Execução do SolanoMusic · 31/12/2026

A prévia 0.6.0-alpha.1 continua em validação técnica. A equipe adiou todas as avaliações com participantes. Não houve entrevistas, pareceres musicais humanos ou sessões de piloto nesta rodada.

## Matriz das dez fases

Esta tabela organiza a prioridade por fase. Para cada ID, o [registro das 64 tarefas](progresso.md) detalha descrição, dependências, estado, aceite, testes, resultado, evidências, commit, PR e próxima ação. Os registros de execução devem identificar a revisão testada, inclusive quando a base histórica antecede o recurso. Reabrir um aceite se houver regressão.

| Fase | Prioridade | Tarefas | Condição para avançar |
| --- | --- | --- | --- |
| 1 · Salvamento automático | Crítica | SM-64, SM-24–34 | Revisão confirmada, identidade estável e cópia recuperável. |
| 2 · Infraestrutura | Crítica | SM-22–35, SM-56 e SM-60 | Homologar autenticação, Drive e recuperação com dois titulares. |
| 3 · Qualidade musical | Alta | SM-36–42, SM-53–55 e SM-59 | Conferir os 66 perfis, síntese, MIDI e saída medida. A escuta externa fica para depois. |
| 4 · Interface | Alta | SM-08–21 e SM-57 | Preservar seleção, foco, teclado e toque. Reservar a primeira nota cronometrada para a rodada humana. |
| 5 · Desempenho | Alta | SM-58–60 | Medir p95 de 30 pares em cada dispositivo e investigar toda interrupção na execução conjunta. |
| 6 · Intercâmbio | Alta | SM-43–49 | Alertas e cópia assistida. Não ativar leitura direta sem acervo e revisão. |
| 7 · Segurança e direitos | Crítica | SM-23, SM-28, SM-51, SM-60 e SM-61 | Conferir isolamento, contratos e licenças da versão exata. |
| 8 · Pesquisa | Adiada | SM-01, SM-08 e SM-62 | Conservar [roteiros e apuração](../research/piloto.md) para a próxima rodada. |
| 9 · Regressão | Crítica | SM-01–64 | Revisar os aceites já registrados, M01–M11 e I01–I11. Separar ignorados, falhas e repetições. |
| 10 · Entrega | Crítica | SM-63 e SM-64 | [Conferir o candidato e a reversão](../entrega.md). Deliberar novamente somente com novas provas. |

## SM-64 · Critérios por cenário

Usar uma obra sintética sem conteúdo privado. Registrar a revisão da conta, a versão do arquivo, o horário confirmado e o estado na interface. Em computador compartilhado, não habilitar persistência pessoal.

| Cenário | Prova e resultado exigido |
| --- | --- |
| 64.1 · Conta | Entrar e negar o Drive. Manter edição e download. Conectar por gesto com a mesma identidade e escopo drive.file. Revogar e repetir. |
| 64.2 · Pasta | Criar a estrutura na primeira utilização e reabrir pelo mesmo ID. Trocar de destino e remover ou mover a pasta. Evitar gravação silenciosa na raiz ou em outra pasta. |
| 64.3 · Gravação | Criar uma obra, editar em sequência e salvar imediatamente. Comparar arquivo reaberto, revisão e ID após duas confirmações. Desligar a opção e verificar que edições seguintes não são enviadas automaticamente. |
| 64.4 · Rede | Interromper antes e depois do envio. Reabrir no mesmo perfil confiável, recuperar a sessão e conferir uma única cópia. Testar quota insuficiente sem perder o rascunho. |
| 64.5 · Concorrência | Editar a partir de duas abas e alterar o arquivo externamente. Preservar as versões divergentes. Conferir o resultado em outro aparelho. |
| 64.6 · Situação | Observar salvamento, estado local, desconexão, pendência, conflito, autorização expirada, erro e última confirmação. Não antecipar sucesso. |
| 64.7 · Continuidade | Preservar a biblioteca e o histórico. Reabrir uma obra anterior e conferir o fluxo local sem Drive. Sair e trocar o titular sem expor a fila. |
| 64.8 · Regressão | Repetir a matriz acima com o serviço controlado e depois com o domínio de teste autorizado. Registrar os dois resultados separadamente. |

A opção usa o Drive como destino de arquivos editáveis. A conta continua necessária para as revisões e o histórico. Não remover os dados existentes nem migrar obras em lote sem uma decisão de arquitetura e uma prova de recuperação.

## Retomada

1. Comparar a ponta da branch com a revisão do último teste. Consultar [pendências externas](pendencias-externas.md) e [decisão de lançamento](decisao.md).
2. Consultar a [pré-verificação da homologação](homologacao.md). Repetir instalação, tipos, compilação, provas de navegador e emuladores previstas no [guia de entrega](../entrega.md). Guardar relatórios com dados sintéticos e o SHA testado.
3. Anexar somente resultados confirmados ao progresso. O PDF e o HTML da edição original preservam as 63 tarefas históricas. O [plano atual](../solanomusic-plano.md) inclui o adendo SM-64.
