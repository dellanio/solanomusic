# SM-53 · Conjuntos MIDI sincronizados

## Escolha do músico

Em **Exportar → Áudio e MIDI**, selecione a grade ou uma parte e, se necessário, os compassos de início e fim. Até 15 vozes melódicas com notas no percurso escolhido, **Baixar MIDI** entrega o arquivo tipo 1 habitual. Uma voz só com pausas nesse trecho não precisa de canal. A bateria usa o canal 10.

Quando faltam canais, o painel informa a quantidade de vozes e de arquivos. Marque **Separar os conjuntos MIDI em ZIP** para liberar o download ou o envio ao Drive. Alterar parte, exercício, percurso ou trecho pede uma nova escolha. Reduzir a seleção até caber em um arquivo volta a oferecer o MIDI comum.

Cada arquivo começa no pulso zero e contém o mesmo mapa de andamentos e fórmulas. Ao abrir os conjuntos em uma estação de áudio, alinhe-os no mesmo início e encaminhe cada conjunto a uma porta ou instrumento virtual independente. Canais podem ter o mesmo número em arquivos diferentes.

## Organização

A divisão segue a ordem da grade. Se uma parte cabe inteira em um novo conjunto, todas as suas vozes passam juntas para ele. Uma parte com mais de 15 vozes melódicas ativas exige divisão interna e recebe aviso específico. Vozes de uma mesma parte mantêm o nome da pista. A percussão aparece uma única vez. A grade completa define a ordem e o tempo antes da divisão, inclusive quando o sinal de retorno está em uma parte omitida. As mudanças de timbre acompanham a voz correspondente.

O [gerador](../../src/core/play/midi.ts) produz MIDI tipo 1 em som real com 960 pulsos por semínima. O [empacotador](../../src/workers/export/midi.ts) usa revisão, ordem e quantidade nos nomes, como `01 de 02 - r18.mid`. A data interna do ZIP é fixa. A mesma revisão e seleção produzem os mesmos bytes nas tentativas de entrega.

Na [API](../../src/api/jobs/contracts.ts), `format` permanece `midi`. O cliente só envia `options.midiGroups` com valor booleano verdadeiro após a escolha. Omissão e falso equivalem ao pedido convencional. Se faltam canais, o pedido sem autorização recebe HTTP 422. O resultado comum conserva `audio/midi` e a extensão `.mid`. O lote usa `application/zip` e `.zip`. Para mudar a escolha, faça um novo pedido com outro `operationId`.

## Reprodução local

Na raiz do repositório, use Bash, Node.js 24, Chromium e JDK 21. Defina `CHROME_PATH` quando necessário.

```sh
npm ci --ignore-scripts --no-fund --no-audit
npm run check
npm run build
npx vitest run --maxWorkers=2 tests/workers/export/midi.test.ts tests/api/jobs/start.test.ts tests/web/cloudExports.test.ts tests/web/drive/artifact.test.ts tests/web/midi-groups.browser.test.ts -t SM-53
java tests/workers/export/MidiGroups.java build/qa/midi-grupos.zip
```

O [teste de navegador](../../tests/web/midi-groups.browser.test.ts) gera o ZIP e as imagens `build/qa/midi-em-zip-360.png` e `build/qa/midi-em-zip-1440.png`. O [leitor Java](../../tests/workers/export/MidiGroups.java) verifica o download do navegador com as bibliotecas ZIP e MIDI do JDK, sem depender do leitor da aplicação.

## Resultados da amostra sintética

A [grade de controle](../../tests/workers/export/midi-fixture.ts) tem três compassos e usa apenas 15 vozes melódicas no primeiro. A quarta voz do piano entra no segundo, chegando a 16. A bateria contém o sinal de retorno e duas mudanças de andamento.

| Verificação | Resultado local |
| --- | --- |
| Primeiro compasso isolado | MIDI de 396 bytes, CRC32 1463638694, igual à referência de `2cb52e95` |
| Obra inteira | ZIP com dois MIDI de 719 e 354 bytes. Os bytes coincidem com os subconjuntos exportados separadamente |
| Leitura do JDK | 12 e 4 canais melódicos, 19.200 pulsos em cada arquivo, cinco eventos de andamento iguais, 83 ataques encerrados e cinco golpes no canal 10 |
| Revisão e reenvio | O servidor mínimo e o processador em worker entregaram a revisão 1 depois da gravação da revisão 2. A repetição no Drive simulado fez um único envio de bytes |
| Caso de uma única parte | As 16 vozes de quatro pautas ficaram em dois MIDI com o mesmo nome de pista, sem usar o canal 10 |

No ambiente com Node.js 24.24.0 e Chromium 158.0.8127.0, o comando geral passou nos 692 testes executados. Três provas de emuladores de conta e banco ficaram fora. A compilação e os 81 testes de navegador passaram. A repetição focada passou nos 11 casos SM-53 e conferiu o ZIP pelo JDK e as capturas. Em 360 px, o axe registrou 21 regras aprovadas e nenhuma violação. O contraste do texto de mistura ficou inconclusivo enquanto o texto estava parcialmente encoberto. Com a mistura visível, a segunda medição não deixou itens inconclusivos.

As provas usam dados sintéticos e simulam OAuth e HTTP do Drive. Esta verificação não cobre o Drive de uma conta real, a escuta humana nem a importação deste ZIP em estações de áudio.
