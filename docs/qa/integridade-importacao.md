# Conferir uma importação sem perder a obra aberta

Use **Minhas partituras** e **Importar MusicXML, MXL ou MIDI**. O editor lê o arquivo no dispositivo e mostra uma prévia. Confira as diferenças, baixe o relatório se desejar e use **Abrir cópia** para criar outra obra. **Cancelar** ou **Esc** fecha a prévia. O botão **Baixar original** entrega os bytes recebidos, inclusive quando a leitura falha.

## Conferência antes de abrir

Em **Comparar contagens**, escolha uma parte e um compasso ou use **Próxima diferença**. A tabela mostra a quantidade lida e a obtida. **Mostrar compasso** abre a primeira pauta afetada quando há um exemplo detalhado. Se mais de uma pauta tiver diferenças, cada exemplo tem seu próprio atalho de revisão.

O atalho **Próximo aviso** inclui barras com diferenças de interpretação que preservam as contagens. Cada barra guarda em `notices` até quatro mensagens distintas, com até 320 caracteres cada, e indica quando há mais. A amostra local continua disponível depois de a lista geral atingir o limite.

Em **Mapa de percussão**, confira as teclas e a posição gráfica dos golpes na pauta selecionada. Se duas teclas disputam uma linha e cabeça, a cópia pode manter o som sem associar o segundo golpe a essa posição. O relatório registra o nome, a tecla de origem, a tecla obtida e o vínculo em `percussionMap`, inclusive nas apojaturas. O mapa é de consulta. Se o arquivo omitir o destino MIDI, a leitura para com 422 e identifica o compasso. Corrija a atribuição no arquivo de origem.

Em MusicXML e MXL, conte as notas do acorde individualmente e as apojaturas em **Ornamentos**. A ligadura de duração conta na barra em que começa, inclusive quando termina na barra seguinte. O editor pode criar vozes com pausas ocultas para completar o compasso. Os valores de início e duração são frações de uma semibreve. As alturas estão em som real, pelo número MIDI.

O relatório JSON preserva as contagens de cada barra em `parts[].measures[]`. Os campos `checks` e `differences` registram verificações musicais, como a posição de um ornamento ou o fim de uma ligadura. Também se podem comparar diretamente `source` e `result`. Cada parte tem até 16 exemplos em `issues`. O campo `omitted` conta os detalhes que excederam esse limite. A comparação e a navegação continuam abrangendo as outras barras. O número de compasso é a posição na sequência, começando por 1, mesmo quando a edição impressa usa outra numeração.

Uma contagem de origem igual a zero só demonstra que o leitor não encontrou aquele elemento. Compare com a edição anterior para verificar se o arquivo de entrada já chegou incompleto. Na API, `readXml(bytes, referencia)` aceita contagens externas verificadas. A interface mostra os dados do arquivo recebido e da cópia.

**Ouvir compasso** usa o sintetizador local para uma execução linear da parte selecionada, incluindo as duas mãos do piano. A audição começa no limite da barra, com o andamento vigente. Uma continuação ligada pode soar como ataque ao ouvir apenas a segunda barra. A troca de pauta ou compasso, a mudança de grade e o fechamento da prévia encerram o som. Acima de 512 notas na barra da parte, a prévia leve limita a polifonia a 24 sons simultâneos. O teste observa a abertura e o fechamento do contexto Web Audio. A qualidade dos alto-falantes e dos timbres pede avaliação de escuta.

## Comparar alternativas no MIDI

As grades retas dividem a semibreve em 8, 16 ou 32 partes. As ternárias usam 12 ou 24. A tabela exibe a quantidade de notas ajustadas e a soma dos deslocamentos absolutos de início e fim em pulsos do arquivo. A troca de grade relê os mesmos bytes. A prévia mantém uma pauta por canal de cada faixa até a escolha de uma divisão de mãos.

O corte é a primeira altura da mão direita. Notas mais graves vão para a mão esquerda. A regra é comum aos canais melódicos, vale apenas quando há notas dos dois lados e deixa intacto o canal 10. Os cruzamentos entre mãos e a intenção de escrita exigem revisão. Distribuição das vozes, grafia de acordes, pedal e paginação não são recuperados de modo confiável pelo MIDI.

A linha **Ataques MIDI** permite comparar as entradas antes e depois de unir as ligaduras. A linha **Notas escritas** inclui os fragmentos que ocupam compassos diferentes. O traço indica que o arquivo de execução não contém uma contagem diretamente comparável. O relatório também registra a grade e o corte escolhidos, os canais divididos e, nos exemplos, o compasso de origem e o de destino. As barras usam os limites estimados na conversão. Os inícios contam pulsos desde o começo da faixa.

## Como repetir as provas

Os controles têm origem sintética. Cada teste monta os dados necessários em memória. A prova de navegador abre o editor compilado em disco, desliga a rede, verifica os arquivos baixados e compara a biblioteca antes e depois do cancelamento. Nenhuma gravação ou partitura de aluno participa do ensaio.

```sh
npx vitest run tests/workers/import tests/workers/xml tests/workers/midi
npm run build
npx vitest run --maxWorkers=2 tests/web/import*.browser.test.ts tests/web/accessibility.browser.test.ts tests/web/rehearsal.browser.test.ts
```

| Controle | Resultado esperado |
| --- | --- |
| MXL na cota exata | Abrir apenas a raiz declarada pelo manifesto e contar o anexo. Alterar os bytes extraídos durante o teste deve deixar o arquivo original intacto. |
| Um byte ou uma entrada acima da cota | Interromper com 413. O total expandido inclui a raiz, o manifesto e o anexo. |
| Raiz ausente | Interromper com 422 mesmo que o pacote contenha outra partitura válida. |
| I09 com voz paralela | As duas notas de ornamento antecedem o primeiro ataque da tercina. O segundo evento é uma pausa. A outra voz e o compasso seguinte continuam inteiros. |
| Estruturas misturadas | Interromper com 422 se o arquivo combinar as organizações por parte e por compasso, trouxer notas fora do contêiner ou atribuir duas vozes ou razões à mesma nota. |
| MIDI de tipo 0 e 1 | Comparar as cinco grades e os canais. A grade de 1/12 preserva os três ataques sem erro. Uma pausa final de um pulso muda e deve ser sinalizada, mesmo com ataques e liberações exatos. |
| MIDI com indicações simultâneas | Repetições idênticas não exigem alerta. Havendo conflito, o aviso mostra o compasso e o último valor que prevaleceu. |
| Quantidade de faixas | Aceitar 256 faixas curtas no controle, recusar 257 com 413 e identificar uma faixa incompleta com 422. |
| Controle de duas mãos | Em 96 pulsos por semínima, a grade 1/12 move um ataque de 383 para 384 e mantém o fim em 416. O desvio total é 1 pulso. Em 1/16, seis notas mudam e o desvio total é 57 pulsos. O baixo ligado preserva um ataque. |
| Variações de grade e altura | Os dois tipos de MIDI, cinco grades, quatro instantes ao redor da barra e seis opções de divisão somam 240 leituras. Cada uma preserva os sete ataques e as alturas, inclusive os dois golpes do canal 10. |
| Reabertura de XML e MXL | Cada formato percorre 215 compassos de parte em seis exemplos de ornamentos, letra em duas vozes, TAB, bateria, conjunto e marcos distantes. Conferir totais e diferenças locais, além dos avisos de compatibilidade. |

## Sequência I09

O mesmo controle circula em MusicXML 4.0 organizado por parte e 3.1 organizado por compasso. Cada versão entra como XML simples e como raiz de MXL. A prova reabre a exportação em cada formato. Os valores são frações de uma semibreve, medidas a partir da barra esquerda.

| Posição na primeira voz | Início | Duração |
| --- | --- | --- |
| Primeiro ataque com duas notas de ornamento | 0 | 1/12 |
| Pausa dentro da tercina | 1/12 | 1/12 |
| Último ataque da tercina | 1/6 | 1/12 |
| Primeira nota da barra seguinte | 0 | 1 |

A segunda voz traz uma pausa inteira em cada compasso. O teste confere que os três eventos pertencem ao mesmo grupo e que nenhuma âncora mudou. A [conferência em leitores externos](musicxml.md) descreve os limites de fidelidade que uma reabertura no próprio editor não revela.

## Como interpretar uma interrupção

O botão **Baixar relatório** também fica disponível quando a leitura é interrompida. O arquivo diagnóstico guarda o código, a mensagem e o tamanho em bytes. Uma mensagem pode citar o nome da parte e sua posição. Confira os dados antes de compartilhar. O diagnóstico e o original ficam separados da biblioteca. Nenhum projeto parcial é aberto.

- **408** indica o prazo de 15 segundos da leitura em segundo plano. Abra um trecho menor ou tente novamente.
- **413** indica excesso de recursos. O limite de entrada é 8 MiB. Um MXL pode ter até 64 membros e 8 MiB no total após a descompressão. Uma grade musical expandida também pode atingir o limite de objetos.
- **422** indica uma estrutura inválida ou uma representação incompatível. Confira o formato, o trecho indicado e o arquivo original antes de tentar outra exportação.

## Capturas e evidências

O ensaio em Chromium grava sete imagens adicionais em `build/qa`. São `importacao-grades-360.png`, `importacao-maos-360.png`, `importacao-audicao-360.png`, `importacao-divergencias-360.png`, `importacao-interrompida-360.png`, `importacao-mapa-360.png` e `importacao-comparacao-desktop.png`. As seis primeiras usam 360 × 800 e a última usa 1366 × 1080.

Na [prova inicial da revisão](https://github.com/dellanio/solanomusic/actions/runs/52294070016/job/161724449785), os 12 casos novos falharam antes da implementação de contagens locais e divisão de mãos. A [execução com a interface](https://github.com/dellanio/solanomusic/actions/runs/52295778452/job/161730099568) confirmou a revisão, a audição e a restauração do foco após a troca de grade. A [conferência externa dos arquivos gerados](https://github.com/dellanio/solanomusic/actions/runs/52295778452/job/161730100133) passou na revisão com a interface. Os avisos da TAB no Verovio permanecem documentados na [comparação em leitores externos](musicxml.md).

Na [primeira execução](https://github.com/dellanio/solanomusic/actions/runs/52279310484/job/161675342970), as cinco provas de cota e os dois percursos válidos de I09 passaram. Seis estruturas incorretas de XML ainda permitiam criar uma cópia. O navegador ofereceu abrir o MXL mesmo após omitir uma pausa solta. Nos dois tipos de MIDI, a conversão deixou de avisar sobre mudanças na pausa final e indicações conflitantes.

Na [execução com as correções](https://github.com/dellanio/solanomusic/actions/runs/52280440855/job/161679140580), os 18 casos de importação e a prova de integridade no Chrome passaram. O programa interrompe a abertura das estruturas ambíguas e informa a posição e os valores escolhidos no MIDI. Nessa execução houve uma falha independente de foco, resolvida na [verificação da aula offline](aula-offline.md).
