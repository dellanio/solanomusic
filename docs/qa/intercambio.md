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
