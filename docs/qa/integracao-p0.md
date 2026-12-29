# SolanoMusic · Integração da prévia 0.6.0-alpha.1

**29 de dezembro de 2026** · [PR #41](https://github.com/dellanio/solanomusic/pull/41) · [Progresso de 01 a 63](progresso.md) · [Decisão de lançamento](decisao.md)

A versão consolida o editor, a biblioteca, o ensaio e a entrega de arquivos. A decisão é manter o piloto fechado. Todas as amostras de execução são sintéticas. Os arquivos de aferição e capturas completos ficam nos artefatos temporários das execuções do GitHub.

## Como experimentar

1. Crie uma partitura de flauta e use **Instrumentos** para incluir clarinete em Si bemol. Alterne entre a grade e a parte. Confira um Ré4 escrito do clarinete em som real. Abra a segunda paleta para escolher sinais sem sair de Notas. As duas paletas conservam oito abas. Há [171 comandos de escrita](../editor.md) com os 160 anteriores.
2. Em **Mixagem**, experimente isolar uma parte para estudar. Antes de baixar áudio, confira se escolheu o conjunto ou a mistura de estudo. Em **Página**, ajuste as quebras da parte e volte à grade para conferir se a nota continua vinculada.
3. Abra **Exportar**. Confira o escopo, o nome e a revisão. A fila usa uma cópia fixa da obra. Mantenha também um projeto editável em `.solano`. Guarde a cópia antes de trocar de perfil do navegador.
4. Para voltar à obra, abra a biblioteca ou o arquivo local. **Entrar nesta aba** funciona com o [retorno do Google configurado](retorno-google.md). O Drive tem autorização separada. Ao escolher uma [pasta](destino-drive.md), confira o compartilhamento do destino. Trocar de pasta exige nova conferência. Se a resposta se perder, retome o pedido na pasta em que ele foi criado.
5. Na [importação](integridade-importacao.md), veja os avisos e baixe o original. Abra a cópia somente após conferir as diferenças. MusicXML e MXL têm leitura e escrita. MIDI aceita tipos 0 e 1 e exporta tipo 1. PDF e MP3 são saídas. Os leitores diretos de [Encore](../research/enc.md) e [Finale](../research/musx.md) estão indisponíveis, com zero de 20 amostras autorizadas por versão.

[Dueto no computador](telas/dueto-1440.jpg) · [Tablet](telas/dueto-768.jpg) · [Bandeja do celular](telas/dueto-360-aberto.jpg) · [Retorno em 1440 px](telas/retorno-google-1440.png) · [Retorno em 360 px](telas/retorno-google-360.png)

## O que foi verificado

A matriz ampliada mediu a [revisão 7edac2f7](https://github.com/dellanio/solanomusic/commit/7edac2f776be41fd00e102e577bda4ccd5f38b81). A primeira prova de imagem detectou que o início da varredura da fila podia encerrar o servidor sem credencial. Com a correção, [a imagem isolada passou](https://github.com/dellanio/solanomusic/actions/runs/52504646877/job/162435039680) sem publicar o serviço. A revisão seguinte incluiu o retorno do login e o preparo dos leitores de QA no Orca. Use a revisão específica de cada ensaio ao comparar resultados.

O [teste dos 66 perfis](https://github.com/dellanio/solanomusic/actions/runs/52504123679/job/162433262957) passou em 66 de 66 controles de edição, reabertura, desenho e arquivo. A revisão musical tem zero de 66 pareceres. [Os 128 candidatos restantes](perfis.md) pertencem à expansão. A [prova complementar de navegadores](https://github.com/dellanio/solanomusic/actions/runs/52504123679/job/162433263097) amplia a cobertura para Firefox e WebKit. As janelas de 360, 768, 1024 e 1440 px e o espaço reduzido equivalente a 200% complementam os [testes de teclado](foco-musical.md). A verificação manual de zoom, contraste, leitor de tela e toque em aparelhos de referência está pendente.

### Regressões de escrita

Os [casos M01 a M11](musicais.md) foram exercitados no aplicativo. Os resultados abaixo descrevem as amostras automatizadas.

| ID | Verificação e limite |
| --- | --- |
| M01 | Semínima no tempo três entre pausas. Um desfazer recuperou o compasso vazio. |
| M02 | Anacruse de 1/16 conservou o 4/4 impresso e os ataques internos. |
| M03 | Ocultar e reexibir a pausa da segunda voz manteve a primeira voz e o identificador. |
| M04 | Prolongamento com um ataque e expressão com dois após reabrir. |
| M05 | Cópia da tercina manteve razão e altura real. Recorte parcial exigiu escolha. |
| M06 | Nota propagada à grade e quebra da parte independente. Restaurar a posição preservou os eventos. |
| M07 | [TAB](cordas.md) conservou som ou posição conforme a escolha. Digitação impossível foi localizada. Apenas um ataque por nota. |
| M08 | Ré4 do clarinete em Si bemol soou Dó4. As duas vistas produziram MIDI 60. |
| M09 | [Chimbal](percussao.md) com duas cabeças na mesma linha. Prévia sem gravar e mapa conservado ao reabrir. |
| M10 | Duas casas e salto para Coda tiveram a mesma ordem no ensaio e no arquivo. [Coda ausente](contexto-de-saltos.md) bloqueou a execução ambígua. |
| M11 | [Duas estrofes](coro.md) conservaram voz, hifens, melismas e âncoras ao repaginar a amostra. |

### Regressões de integração

| ID | Evidência técnica | Validação restante |
| --- | --- | --- |
| I01 | Firebase local e [retorno simulado](retorno-google.md). Recusar o Drive preservou conta e download. | Consentimento real e domínio HTTPS. |
| I02 | [Rascunho confiável](continuidade-de-conta.md) sobreviveu ao fechamento sem rede e sincronizou uma vez. | Aparelhos físicos e rede de campo. |
| I03 | Duas abas preservaram o conflito e permitiram comparar e guardar outra cópia. | Repetir no serviço contratado. |
| I04 | [Drive de teste](destino-drive.md) retomou o pedido sem duplicar os bytes. A interface distinguiu alteração local, conta r18 e Drive r16. | Expiração real durante PDF, MP3 e MIDI. |
| I05 | Nos emuladores, a outra conta não obteve rascunho, arquivo, tarefa ou metadados. | Duas identidades reais autorizadas. |
| I06 | [MuPDF e Poppler](impressao-i06.md) conferiram dez páginas da r18, incluindo as partes do ZIP, texto e cabeças. | Papel físico e repertório diverso. |
| I07 | [Solo do sax](audio.md) separado das seis partes do MP3 completo. Há sinal nos seis intervalos de controle. | Avaliação auditiva de timbres. |
| I08 | [LMMS e Rosegarden](https://github.com/dellanio/solanomusic/actions/runs/52504123679/job/162433263154), Mido e Java Sound. MIDI tipo 1 com 960 pulsos, faixas nomeadas, som real e bateria no canal 10. | LMMS conserva o último programa do clarinete e não atesta o canal original da bateria. Conferir troca de programa no ensaio. |
| I09 | [MusicXML e MXL](https://github.com/dellanio/solanomusic/actions/runs/52504123679/job/162433263158) preservaram ornamento, tercina e compasso seguinte. O relatório protege o original. | Verovio 6.5.0 divergiu em TAB com capotraste e em rampa de andamento. [Casos registrados](musicxml.md). |
| I10 | Ausência de timbre avisada antes de gerar. Alternativa depende de confirmação. | Conferir equivalência musical com instrumentistas. |
| I11 | [Outro contexto de navegador](recuperacao.md) reabriu o projeto. Restaurar r2 gerou r6 e restaurar r5 gerou r7. | Outro aparelho e restauração no ambiente de operação. |

### Desempenho na integração contínua

Obra de 12 pautas, 120 compassos e 10 mil eventos. Cada linha tem 30 amostras válidas. Os tempos são p95 em milissegundos. A largura identifica o espaço de exibição do Chromium no executor.

| Largura e condição | Abrir | Inserir | Gravar localmente | Metas na mesma ordem |
| --- | ---: | ---: | ---: | --- |
| [1440 px](https://github.com/dellanio/solanomusic/actions/runs/52504123679/job/162433263011) primeiro acesso | 765,3 | 53,9 | 15,7 | 4000 / 100 / 250 |
| 1440 px recarga | 710,5 | 57,1 | 15,5 | 4000 / 100 / 250 |
| [360 px](https://github.com/dellanio/solanomusic/actions/runs/52504123679/job/162433262963) primeiro acesso | 659,2 | 49,8 | 19,5 | 7000 / 150 / 250 |
| 360 px recarga | 610,3 | 53,1 | 17,8 | 7000 / 150 / 250 |

- [Sincronização](https://github.com/dellanio/solanomusic/actions/runs/52504123679/job/162433263198) com emuladores, 10 Mbit/s e 80 ms, 30 amostras por condição. Confirmação p95 automática de 1.654,5 e 1.586,5 ms, manual de 763,5 e 719,3 ms, em primeiro acesso e recarga. Meta de 5.000 ms. Maior p95 local de 197,3 ms.
- [MP3 de três minutos](https://github.com/dellanio/solanomusic/actions/runs/52504123679/job/162433262941) com 1 vCPU e 2 GiB, sem rede. Em 30 entregas, p50 de 12,108 s, p95 de 12,306 s e máximo de 12,310 s, fora da fila. A meta é de 90 s. Fila p95 de 0,215 ms. Estéreo, 44,1 kHz, 192 kbit/s. O consumo observado de CPU por minuto foi de 3,974 s. O custo faturado depende de tarifas e infraestrutura reais.
- [Áudio leve sem rede](https://github.com/dellanio/solanomusic/actions/runs/52504123679/job/162433263136) por cinco minutos. O navegador registrou 10 mil ataques, 10 mil encerramentos, nenhum agendamento atrasado e pico de 9.433.444 bytes de memória JavaScript. O MP3 decodificado durou 180,297 s, incluindo cauda prevista de 0,25 s. Só a escuta em equipamento real pode confirmar a ausência de cortes perceptíveis.
- [Histórico local](resposta-pauta.md) com p95 de inserção de 144 ms na recarga a 1440 px, acima da meta. A série interrompida com 24 pares a 360 px ficou de fora. A comparação exige novos ensaios em hardware de referência.
- Tempo até a primeira nota sem ajuda, com meta de 90 s, ainda sem participantes. Entrevistas e piloto têm zero de 12 participantes cada.

### Distribuição

A [recompilação do codificador](https://github.com/dellanio/solanomusic/actions/runs/52504123679/job/162433263061) passou. A [auditoria de origem do fontkit](https://github.com/dellanio/solanomusic/actions/runs/52504123679/job/162433263176) terminou com código 2. O JavaScript foi reproduzido, mas o pacote completo diverge em metadados, tipos e tabelas. O analisador fica restrito à compilação. A imagem e os HTMLs foram verificados separadamente. A [pendência de atribuição](fontkit.md) permanece registrada.

## Duração da automação

Na [verificação intermediária](https://github.com/dellanio/solanomusic/actions/runs/52504646877/job/162435039557), o limite de 12 minutos interrompeu a leitura de vetores depois de concluídas a validação da conta e a restauração dos dados. O [fluxo de integração](../../.github/workflows/core.yml) passou a reservar até 25 minutos para o trabalho principal e a executar a inspeção detalhada I06 após a geração de `pdf.json`. Os limites de desempenho do produto permanecem iguais.

## Repetição local

Com Node 24.24.0, Python 3.12, Java 21, Chromium e Poppler, o setup limpo instalou também o leitor MIDI. O plano gerado manteve 63 entradas e 22 regressões e a conferência verificou 75 páginas. A verificação estática e os dois builds passaram. O conjunto isolado teve 1.055 testes aprovados e cinco ignorados nessa execução. Em separado, passaram 216 testes web, um de layout, um de referência, dois de reabertura e 16 com os emuladores. Os grupos têm propósitos diferentes e não são uma contagem de cenários únicos.

```sh
python3 tools/orca_setup.py
python3 tools/documentacao/plano.py
python3 tools/documentacao/verificar_plano.py
.venv/bin/python tools/documentacao/gerar.py --conferir
node --import tsx tools/qa/midi.ts
.venv/bin/python tools/qa/midi.py
npm run check
npm run build
npm run test:web
npm run test:layout
npm run test:reference
npx vitest run tools/qa/scale-local.browser.test.ts
npx --yes firebase-tools@15.40.0 emulators:exec --project demo-solano --only auth,firestore 'npm run test:emulators'
.venv/bin/python tools/qa/pdf.py
.venv/bin/python tools/qa/pdf_fonts.py
.venv/bin/python tests/acceptance/impressao.py
```

O último comando depende do inventário criado por `tools/qa/pdf.py` e dos arquivos da prova web. Em ambientes que restringem o canal IPC da CLI do tsx, o carregamento com `node --import tsx` executa a mesma fonte diretamente.
