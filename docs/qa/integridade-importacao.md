# Conferir uma importação sem perder a obra aberta

Use **Minhas partituras** e **Importar MusicXML, MXL ou MIDI**. O editor lê o arquivo no dispositivo e mostra uma prévia. Confira as diferenças, baixe o relatório se desejar e use **Abrir cópia** para criar outra obra. **Cancelar** ou **Esc** fecha a prévia. O botão **Baixar original** entrega os bytes recebidos, inclusive quando a leitura falha.

## Como repetir as provas

Os controles têm origem sintética. Cada teste monta os dados necessários em memória. A prova de navegador abre o editor compilado em disco, desliga a rede, verifica os arquivos baixados e compara a biblioteca antes e depois do cancelamento. Nenhuma gravação ou partitura de aluno participa do ensaio.

```sh
npx vitest run tests/workers/import tests/workers/xml tests/workers/midi
npm run build
npx vitest run tests/web/import.browser.test.ts tests/web/import-integrity.browser.test.ts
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

- **408** indica o prazo de 15 segundos da leitura em segundo plano. Abra um trecho menor ou tente novamente.
- **413** indica excesso de recursos. O limite de entrada é 8 MiB. Um MXL pode ter até 64 membros e 8 MiB no total após a descompressão. Uma grade musical expandida também pode atingir o limite de objetos.
- **422** indica uma estrutura inválida ou uma representação incompatível. Confira o formato, o trecho indicado e o arquivo original antes de tentar outra exportação.

## Evidências

Na [primeira execução](https://github.com/dellanio/solanomusic/actions/runs/52279310484/job/161675342970), as cinco provas de cota e os dois percursos válidos de I09 passaram. Seis estruturas incorretas de XML ainda permitiam criar uma cópia. O navegador ofereceu abrir o MXL mesmo após omitir uma pausa solta. Nos dois tipos de MIDI, a conversão deixou de avisar sobre mudanças na pausa final e indicações conflitantes.

Na [execução com as correções](https://github.com/dellanio/solanomusic/actions/runs/52280440855/job/161679140580), os 18 casos de importação e a prova de integridade no Chrome passaram. O programa interrompe a abertura das estruturas ambíguas e informa a posição e os valores escolhidos no MIDI. Nessa execução houve uma falha independente de foco, resolvida na [verificação da aula offline](aula-offline.md).
