# SolanoMusic · Plano de fechamento

Base revisada em 31/12/2026 · [dcdac5f](https://github.com/dellanio/solanomusic/commit/dcdac5ff962f0637e355408f0848df1e8f9ec084) · [64 tarefas](progresso.md) · [Decisão do piloto](decisao.md)

Há quatro tarefas bloqueadas e dezesseis em validação. Entrevistas e testes com pessoas foram adiados. As etapas que envolvem participantes são instruções para uma rodada futura. A coleta de acervos é independente. O piloto de uso depende das provas de conta, recuperação e acessibilidade e da revisão das condições de distribuição. As funções abaixo indicam quem deve validar cada resultado.

[Medições do PR #84](verificacao-84.md) atualizam SM-58, SM-59 e SM-61. As três tarefas permanecem em validação pelas condições externas.

## 1. Iniciar as coletas em paralelo

| Tarefas | Responsável | Evidência para encerrar |
| --- | --- | --- |
| SM-01 | Pesquisa | [Entrevistas](../research/segmentos.md) com quatro docentes, quatro músicos ou arranjadores e quatro ex-usuários do Encore. Anonimizar 12 relatos e conferir uso semanal em pelo menos três docentes. Se a hipótese falhar, revisar o público antes do piloto. |
| SM-44, SM-45 | Intercâmbio e músico revisor | Obter autorização e referência independente para pelo menos 20 obras distintas por formato e versão. Conferir letra, articulação e quiáltera aninhada no [Encore](../research/enc.md) e compassos 200, 201 e final no [Finale](../research/musx.md). Sem acervo, manter leitura direta desligada e oferecer conversão assistida via MusicXML/MXL. |
| SM-61 | Responsáveis pela distribuição | Conferir [avisos e origem](fontkit.md), atribuições, dados Unicode, oferta de fontes e direito de distribuição. Registrar parecer sobre a revisão exata antes de distribuir. O inventário automático verifica correspondência com o lockfile. |

## 2. Homologar conta e entregas na mesma rodada

Usar dois titulares de teste, dois aparelhos e uma pasta autorizada do Drive. Registrar revisão, ambiente e resultado por cenário, sem publicar tokens, IDs de conta ou arquivos privados.

| Tarefas | Responsável | Evidência para encerrar |
| --- | --- | --- |
| SM-22, SM-29 | QA de conta | Cancelar o primeiro login, concluir o segundo e verificar a biblioteca sem permissão Drive. Negar o Drive, salvar na conta, baixar localmente e reconectar apenas com drive.file. |
| SM-31, SM-32, SM-33, SM-56 | QA de entrega | Reabrir o .solano em outro aparelho e comparar IDs e partes. Expirar o acesso após envio, retomar sem duplicar, preservar edição externa. Conferir PDF, MIDI e MP3 da mesma revisão sem renderizar novamente. [Roteiro](drive-retomada.md). |
| SM-64 | Engenharia e QA | [Verificar o salvamento opcional](execucao-autonoma.md) com e sem rede, pasta removida, token expirado, conflito e troca de titular. Confirmar ausência de duplicação no Drive real. |
| SM-60 | Operação e QA | Executar I01 a I05 e I11 com interrupção de rede. Restaurar em ambiente separado com referência por titular. Registrar retenção, perda e duração observadas frente às metas acordadas. [Recuperação](recuperacao-operacional.md). |

## 3. Validar música, acesso e infraestrutura

| Tarefas | Responsável | Evidência para encerrar |
| --- | --- | --- |
| SM-36, SM-39, SM-54 | Revisão musical | Conferir [66 perfis](perfis.md), transposição e substituição sonora. Ouvir as seis partes, conferir solo, cauda e fim. Em controlador físico inserir nota 60, soltar, reconectar e negar acesso. Confirmar digitação e teclado virtual. |
| SM-57 | QA e músicos | Repetir [cinco percursos](acessibilidade.md) com NVDA, VoiceOver e TalkBack, teclado, toque sem arraste e zoom de 200%. Registrar foco, anúncio, contraste e retorno após erros. |
| SM-58 | QA de desempenho | Rodar [30 pares por configuração](desempenho.md) em notebook de 8 GB e telefone de 4 GB. Exigir p95 de abertura até 4 s e 7 s e de inserção até 100 ms e 150 ms, respectivamente. |
| SM-59 | Operação e músico | Ouvir cinco minutos sem cortes, medir 30 renderizações de três minutos e p95 de MP3 fora da fila até 90 s. Aplicar fatura e tarifas reais, incluindo armazenamento, à [medição](audio.md). |

## 4. Conduzir o piloto e deliberar

SM-08 e SM-62 ficam com pesquisa de produto. Após SM-01, SM-57, SM-60 e autorização para o ambiente, usar uma rodada distinta com quatro iniciantes, quatro professores e quatro arranjadores. Medir a primeira nota em até 90 s, redução de tempo em pelo menos três docentes e conclusão sem ajuda em pelo menos dez participantes. Seguir a [ficha privada](../research/piloto.md). Registrar falhas sem substituir participantes.

Reabrir SM-63 somente com novas evidências. Os formatos legados podem ficar fora do piloto conforme a delimitação da ata. Para cada pendência registrar data, versão, dispositivo, resultado, perda observada, responsável e referência privada da prova. Publicar apenas o resumo anonimizado. Nenhum teste sintético autoriza a abertura do serviço.

## Conferência local dos acervos

Uma ficha por formato e versão, com códigos anônimos. Exemplo de lote vazio para verificar o bloqueio.

```json
{"kind":"enc","version":"desconhecida","controls":[]}
```

Cada item de controls contém control (código), authorized, reference, reviewed e equal (booleanos), e covered (lista de controles verificados). Usar os nomes definidos em [legacy.ts](../../tools/qa/legacy.ts). Manter a ficha fora do repositório. O comando lê apenas os metadados pela entrada padrão.

```sh
node --import tsx tools/qa/acervo.ts < "$FICHA_PRIVADA"
```

Saída 1 indica ficha inválida, 2 indica evidência insuficiente e 0 permite encaminhar o lote para revisão humana. O resumo não inclui os códigos e nunca habilita leitura direta.

## Evidências de execução em 30/12/2026

[Revisão técnica](https://github.com/dellanio/solanomusic/commit/cf947cb2bad2250f394224913da672684a801db9). O contrato de mixagem e a reabertura do rascunho falharam antes das correções. Os testes agora confirmam rejeição com 422 e reconhecimento do envio antigo sem alterar sua chave. A geração de novas operações continua usando UUID aleatório.

| Prova | Resultado local |
| --- | --- |
| TypeScript e compilação | Verificação de tipos e builds do editor e impressão aprovados. |
| Suíte geral com Auth, Firestore e fontes do codificador | 1.253 aprovados. O único caso condicionado à etapa de recuperação passou separadamente em origem e destino isolados. |
| Chromium 158 | 33 casos de acesso, MIDI, recuperação local, conflito e formatos legados aprovados. |
| Conta e continuidade | 16 casos aprovados em grupos com Firebase CLI 15.40.0 e Firestore 1.22.0. Na execução conjunta houve falhas de página e de processo. As repetições finais de I02, I03 e envio MP3 usaram dependências locais do mesmo lockfile para reduzir o uso de memória temporária. A estabilidade da execução conjunta continua pendente. |
| Pesquisa e acervos | O cálculo do piloto e a conferência de lote vazio devolveram código 2. Nenhuma entrevista, sessão ou obra autorizada foi adicionada. |

A decisão de lançamento permanece inalterada. Para repetir os testes de conta usar o projeto sintético demo-solano. Conservar as provas de homologação real separadas dos resultados de emuladores.
