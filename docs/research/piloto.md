# SM-62 · Piloto docente e de escrita musical

**Bloqueado para coleta.** Participação registrada de 0/12. As [entrevistas de segmentação](segmentos.md) são outra rodada, também com 0/12. O roteiro e as provas de cálculo não contam como observação de pessoas.

## Preparação

A pessoa responsável pela pesquisa recruta quatro iniciantes, quatro docentes e quatro arranjadores. Registrar consentimento fora do repositório. Separar recrutamento, consentimento e respostas. Permitir desistência sem justificativa, não usar nomes, escolas, arquivos de alunos ou repertório privado. Usar controles originais da equipe. Combinar descarte e acesso antes da coleta.

Verificar a versão, o dispositivo e os meios de entrada antes de iniciar. Oferecer o meio de acesso habitual da pessoa, incluindo leitor de tela. Registrar condições e dificuldades em notas de trabalho privadas sem identificadores. Ajudas técnicas de acessibilidade não são instruções do moderador. Encerrar caso se identifique risco de perda de trabalho ou de exposição de dados.

## Tarefas observadas

1. Começar na biblioteca após autenticação, cujo tempo fica separado. Pedir para criar uma partitura de um instrumento e inserir a primeira nota. Cronometrar até a nota ficar visível e guardada. Interromper o relógio e registrar a etapa ao receber ajuda. Permitir que a pessoa continue.
2. Pedir uma correção de altura, uma pausa no segundo tempo e uma indicação de dinâmica. Conferir por reabertura e escuta. Atribuir conclusão à tarefa somente quando o resultado estiver correto.
3. Pedir a exportação e abertura do PDF ou MIDI. Conferir no arquivo a obra, a correção e a presença da parte solicitada. Um aviso de sucesso isolado não comprova a entrega.
4. Para docentes, comparar dois exercícios equivalentes com letra, cifra e uma quebra de linha, usando o processo anterior e o SolanoMusic. Incluir preparação, correção e entrega, com o mesmo critério de conclusão. Alternar a ordem dos métodos entre docentes e trocar os controles para reduzir o efeito de aprendizagem. Registrar o tempo total do fluxo até a abertura do arquivo. Falha, ajuda do moderador ou empate ficam fora dos ganhos.
5. Após as tentativas, pedir que a pessoa mostre onde hesitou, o que esperava ver e como verificaria a entrega. Agrupar as dificuldades por etapa. Não publicar gravações, fichas ou citações identificáveis.

## Apuração privada

Em uma estação de pesquisa autorizada, usar `npx tsx tools/qa/piloto.ts < "$ARQUIVO_PRIVADO"` fora do CI. O arquivo fica fora do repositório, com dois vetores de objetos JSON. O comando lê a entrada padrão e mostra apenas totais. Um campo desconhecido ou um código repetido na mesma rodada cancela a leitura.

| Vetor | Campos exigidos |
| --- | --- |
| `interviews` | `code` de D01 a D04, M01 a M04 ou E01 a E04 e `weeks` inteiro de 0 a 4. A atividade semanal requer quatro semanas. |
| `sessions` | `code` de I01 a I04, D01 a D04 ou A01 a A04. Usar booleanos em `created`, `edited`, `exported`, `help` e `helpBeforeNote`. Registrar `firstNoteSeconds` como número positivo ou null quando a nota não foi inserida. |
| Apenas sessões D | Incluir `previousSeconds` e `solanoSeconds`, em segundos positivos ou null quando faltou conclusão do respectivo processo. |

Códigos são posições independentes em cada rodada. Nunca cruzar as duas listas para identificar alguém. Registrar como ajuda a instrução de operação dada pelo moderador. Não imputar valores ausentes nem descartar falhas da amostra.

O cálculo requer quatro entrevistas por perfil e quatro sessões por grupo. A hipótese docente exige uso semanal em pelo menos 3/4 docentes na segmentação e redução de tempo em pelo menos 3/4 no piloto. Pelo menos 10/12 devem criar, editar e exportar sem ajuda. A meta da primeira nota é até 90 s sem ajuda. Como a especificação não define uma tolerância de falhas para a primeira nota, o relatório sinaliza para revisão qualquer iniciante acima do limite ou sem medição.

A saída 1 indica dados recusados, 2 indica amostra ou metas pendentes e 0 permite submeter os resultados de uso à [decisão de lançamento](../qa/decisao.md). A liberação ainda exige as demais provas. Os [testes de cálculo](../../tools/qa/piloto.test.ts) usam exclusivamente casos artificiais de fronteira.

## Folha de campo para a próxima rodada

**Coleta adiada em 31/12/2026.** Usar somente após autorização e consentimento. Conservar as notas abaixo separadas do JSON de apuração, em armazenamento privado. A ferramenta aceita apenas os campos definidos na tabela de apuração.

| Momento | Registro reservado |
| --- | --- |
| Antes | Código da rodada, versão do editor, aparelho, navegador e meio de entrada. Confirmar consentimento fora da ficha. |
| Criação | Início após login, instante da primeira nota confirmada, ajuda anterior à nota e interrupção eventual. |
| Edição e entrega | Etapa alcançada, intervenção do moderador e verificação no arquivo reaberto. |
| Comparação docente | Ordem dos métodos, duração em segundos até conferir a entrega, falha ou abandono em cada método. |
| Encerramento | Onde houve hesitação, qual resultado a pessoa esperava e qual recurso permitiu continuar. Sem nomes ou material do participante. |

Para verificar a instalação sem cadastrar pessoas, rode `printf '%s' '{"interviews":[],"sessions":[]}' | node --import tsx tools/qa/piloto.ts`. A resposta esperada é `eligible: false` e código 2. Não registrar esse ensaio como piloto.
