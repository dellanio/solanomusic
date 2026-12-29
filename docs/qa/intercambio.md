# Arquivos para edição e ensaio

## Entrada segura

Em **Biblioteca**, escolha **Importar MusicXML, MXL ou MIDI**. Abrir um arquivo nativo também usa o leitor isolado. A autorização do Drive e o login são independentes da leitura local. O navegador lê uma cópia de até 8 MiB. Cada análise tem prazo de 15 segundos. Fechar o diálogo e mudar a quantização encerram o processo em curso.

MusicXML e MXL exibem a primeira pauta, a versão e as contagens de dados presentes na origem e recuperados na cópia. A ausência de cifras na entrada não basta para afirmar perda. O músico pode percorrer os compassos, examinar os avisos, baixar o original e o relatório, cancelar ou abrir outra obra. Um arquivo sem extensão só é aceito pelo leitor nativo com manifesto íntegro. O arquivo selecionado permanece no aparelho. Ao confirmar uma cópia, o editor aplica o salvamento local ou da conta ativa.

![Prévia de MXL no computador](telas/importacao-partitura.jpg)

O MIDI mostra resolução, faixas, canais, percussão e opções de grade. Selecione uma para medir a quantidade de ajustes e o desvio total antes de abrir. Um arquivo de execução não determina sozinho a grafia musical pretendida.

![Prévia de MIDI em 360 px](telas/importacao-midi-360.jpg)

## Conferência automatizada

A [execução 52231729487](https://github.com/dellanio/solanomusic/actions/runs/52231729487/job/161520882638) registra os testes de leitura e as imagens acima. As duas prévias abriram em Chrome sem rede. Os testes verificam bytes do original, arquivo de relatório, contagens, cancelamento, limite de tamanho, estrutura inválida, mensagem de indisponibilidade de formatos proprietários e interrupção por prazo. O teste de prazo suspende a mensagem do leitor e adianta o relógio do navegador. Ele verifica o cancelamento e não mede a velocidade do parser.

| Cobertura | Resultado observado |
| --- | --- |
| MusicXML e MXL | 43 testes em `tests/workers/xml` com os controles sintéticos. |
| MIDI 0 e 1 | 12 testes de leitura em `tests/workers/midi`. |
| Navegador | 4 testes de importação em `tests/web/import.browser.test.ts`. |
| Exportação MIDI | Mido 1.3.3 e Java Sound compararam 98 eventos, 35 ataques e 35 liberações. As vistas escrita e real produziram os mesmos 593 bytes. |

O ensaio MIDI contém cinco mudanças ou indicações de andamento, compassos 4/4 e 3/4, seis partes, faixa de controle, 960 pulsos por semínima e bateria no canal 10. A duração foi de 15,333336 s. [Resultado dos dois leitores](medicoes/midi-ci-52231216768.json). O teste não certifica duas estações de áudio. A escuta, a revisão editorial em outros editores e a comparação por versão de arquivos legados continuam pendentes.

## Folha de exercícios em MIDI e áudio

Ao ouvir a folha inteira, cada exercício começa com seu próprio andamento e sua própria forma. A primeira barra de cada bloco parte do tempo local zero. Um ritornelo sem início explícito volta ao início do exercício. Ligaduras, programas e dinâmicas terminam no limite do bloco. Uma quebra de sistema ou de página não interrompe a música.

A pausa entre exercícios dura um segundo, inclusive quando se altera a velocidade de estudo. Ao ouvir apenas um exercício, ele começa sem pausa e conserva suas repetições. O teste de áudio em [44.100 Hz](../../tests/workers/audio/exercises.test.ts) verifica o silêncio das 44.100 amostras de cada canal antes da compressão. A cauda de 250 ms ocorre uma vez no fim da sequência. A duração do MP3 inclui o arredondamento aos quadros do codificador.

O MIDI representa a pausa com duas semínimas a 120 por minuto, 1.920 pulsos a 960 por semínima. A faixa de controle indica 2/4 no intervalo e retoma a fórmula do exercício seguinte. O primeiro tempo após cada anacruse recebe sua própria indicação de fórmula. Isso mantém a posição dos ataques em leitores que reconstroem as barras. A grade, o PDF e o metrônomo de estudo conservam apenas os compassos escritos. Na reabertura do MIDI a pausa aparece como um compasso de silêncio. Para manter os exercícios editáveis de forma independente, guarde o projeto `.solano`.

A [conferência da folha](https://github.com/dellanio/solanomusic/actions/runs/52256481374/job/161599727381) usou dois exercícios de piano, com ritornelo em cada um e uma anacruse de semínima no segundo. Mido 1.3.3 e Java Sound concordaram nos 29 eventos, incluindo oito ataques e oito liberações. A duração total foi 17,25 s.

| Ponto de conferência | Pulso MIDI |
| --- | ---: |
| Fim do primeiro exercício, início da pausa de 2/4 | 15.360 |
| Ataque da primeira anacruse, de volta ao 4/4 | 17.280 |
| Primeiro tempo depois da anacruse | 18.240 |
| Anacruse repetida | 22.080 |
| Primeiro tempo depois da repetição | 23.040 |
| Fim da folha | 26.880 |

Para repetir a prova, execute `npx tsx tools/qa/midi.ts` e `.venv/bin/python tools/qa/midi.py` com Mido 1.3.3 e o JDK 21. A propriedade `exercises` de `build/qa/midi.json` registra os eventos e a pausa observada.

## SM-53 · Leitura em duas estações

O [ensaio com LMMS e Rosegarden](../../tools/qa/estacoes/README.md) registra os dados lidos dos dois projetos nativos e os limites encontrados. As 35 alturas, os pares de ataque e fim, cinco andamentos e duas fórmulas coincidem. Ambas dividem o piano em duas pistas. O Rosegarden conserva o canal de percussão. O projeto do LMMS informa o banco de bateria, sem comprovar o canal de entrada. A mudança de programa do clarinete exige revisão antes de utilizar o arquivo nessa estação.
