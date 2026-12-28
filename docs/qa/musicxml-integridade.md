# MusicXML e MXL – integridade da cópia

Esta prova complementa [a conferência com leitores independentes](musicxml.md) para SM-46, SM-47 e SM-49. Todos os arquivos são controles sintéticos. Os testes comparam os bytes da entrada antes e depois da leitura, inclusive quando a conversão é interrompida. Nenhum arquivo de usuário foi utilizado.

## Repetir as provas de comportamento

Na raiz do projeto com as dependências instaladas, execute

```sh
npx vitest run tests/workers/xml/source-integrity.test.ts tests/workers/xml/missing-data.test.ts tests/workers/xml/visual-sound.test.ts
npx vitest run tests/workers/xml tests/workers/import
npm run typecheck
```

Os três arquivos novos cobrem 40 casos. A execução local passou nos 211 testes de importação e MusicXML. A suíte geral sem navegador passou em 750 testes e pulou três. O ensaio da interface e a retenção do original no dispositivo têm cobertura separada. O que se confere aqui é a integridade dos bytes recebidos pelo leitor.

## Versões e eventos

| Entrada | Conferência |
| --- | --- |
| 3.1 e 4.0, `score-partwise` e `score-timewise` | Há dois compassos e dois grupos de atributos no mesmo instante. A armadura escrita de Ré maior precede a transposição de −2 semitons. A cópia mantém Dó maior em som real, cifra C, nota MIDI 60 no início de cada compasso e duração de uma semibreve. |
| XML direto e MXL com raiz em subpasta | O manifesto identifica o documento válido mesmo com um XML alheio na raiz. Cada entrada volta aos dois formatos em 4.0. A saída escrita mantém Ré maior e cifra D. |
| Duas pautas | O segundo grupo de atributos declara as pautas. O recuo devolve o cursor ao início para a outra mão. Permanecem duas vozes, duas notas e duas pausas em dois compassos. |
| Estrutura ambígua ou incompleta | Notas e indicações fora de posição, alturas contraditórias, divisões duplicadas e âncoras ambíguas interrompem a conversão com código 422. O arquivo original continua íntegro. |

Na verificação local adicional, o lxml 6.2.1 aceitou os dois documentos 3.1 segundo os [esquemas 3.1 do grupo de MusicXML do W3C](https://github.com/w3c-cg/musicxml/tree/8bbe8e50606bf99317a86e9e1637618d6bdd1997/schema). O SHA-256 de `musicxml.xsd` foi `49ae9e34e04ba5b72004687994f70d598323eb3353eadb62faedcc9e9dc4bd7f`. As dependências XML e XLink foram resolvidas localmente. Os [esquemas 4.0](https://github.com/w3c-cg/musicxml/tree/799e2defb2ece0ae7bafe08dcbcac25b2c631d53/schema) aceitaram os dois documentos 4.0, os cinco casos de deslocamento abaixo e as nove saídas em 4.0. Nos nove MXL de saída, o manifesto passou pelo XSD e a raiz descompactada coincidiu com o XML correspondente.

A etapa adicional de validação dos controles de entrada foi manual. O verificador automatizado de [MusicXML e MXL](musicxml.md) mantém os onze controles de saída em 4.0. A leitura no editor limita a estrutura e o tamanho dos dados sem resolver esquemas nem referências pela rede.

## Posição escrita e execução

O controle contém duas mínimas e seis divisões por semínima. A indicação começa antes da primeira nota. O [deslocamento de impressão](https://www.w3.org/2021/06/musicxml40/musicxml-reference/elements/offset/) de 12 divisões coloca o texto na segunda nota. O [deslocamento próprio do som](https://www.w3.org/2021/06/musicxml40/musicxml-reference/elements/sound/) tem precedência.

| Deslocamento da indicação | Deslocamento do som | Nota do texto | Nota do sinal Fine | Andamento inicial de 127 |
| --- | --- | --- | --- | --- |
| 12, padrão | Ausente | 2 | 1 | Mantido |
| 12, `sound="no"` | Ausente | 2 | 1 | Mantido |
| 12, `sound="yes"` | Ausente | 2 | 2 | Revisar |
| 12, `sound="yes"` | 0 | 2 | 1 | Mantido |
| Ausente | 12 | 1 | 2 | Revisar |

Uma mudança no meio do compasso recebe aviso. Antecipá-la para a primeira nota alteraria a execução. Uma indicação de som com deslocamento negativo também pode alcançar o início. Se o som não informa um andamento utilizável, a leitura procura o valor e a posição do metrônomo escrito.

Quando o desenho e o som de um Segno ou de uma Coda divergem, o salto conserva um único destino na posição sonora. A cópia sinaliza a diferença gráfica. Uma variação gradual só é recuperada se terminar no limite efetivo do compasso, inclusive na anacruse. Em uma barra incompleta que exige pausa de preenchimento, a indicação curta permanece como texto e recebe aviso.

## TAB e limites de interpretação

- Uma clave TAB sem afinação exige revisão. A cópia conserva as alturas na clave de Sol. O leitor não presume uma afinação.
- Na TAB com afinação, a cópia conserva as digitações disponíveis. Se faltarem posições, o relatório pede conferência. Quando a origem tem zero posições e a cópia também, a falta de uma referência anterior impede afirmar que houve perda.
- As notas de ornamento conservam as alturas. A TAB não tem um campo de digitação individual para esses ornamentos, e os dois sentidos de conversão geram aviso.

A repetição com Verovio 6.5.0 e Mido 1.3.3 encontrou os mesmos resultados no XML direto e no MXL. Nos controles de violão com transposição e capotraste, com e sem diagrama, o Verovio tocou 48, 52 e 55 em vez das chaves MIDI 62, 66 e 69. Na desaceleração, reproduziu 8,000 s diante da referência de 7,433 s. Os avisos orientam a ouvir a cópia e revisar a execução no programa de destino. Esses resultados se referem aos controles e versões indicados.
