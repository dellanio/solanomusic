# Verificação local de MusicXML e MXL

A prova usa pequenos controles sintéticos do repositório. Ela não aceita arquivos de entrada, nem precisa de credenciais, dados de conta ou documentos do músico. A geração e a leitura são locais. O produto continua usando os leitores no navegador. Verovio, lxml e Mido são dependências de teste em Python.

## Reproduzir

Use a versão de Node do projeto e Python 3.12 no Linux. Na raiz do repositório, execute os comandos abaixo.

```sh
npm ci
python3 -m venv .venv
.venv/bin/python -m pip install --only-binary=:all: lxml==6.2.1 verovio==6.5.0 mido==1.3.3
.venv/bin/python tools/qa/xml_audit.py --prepare
npx vitest run tests/workers/xml
npx tsx tools/qa/xml.ts
.venv/bin/python tools/qa/xml_audit.py
```

O preparo obtém os quatro esquemas da [versão 4.0 mantida pelo grupo de MusicXML do W3C](https://github.com/w3c-cg/musicxml/tree/799e2defb2ece0ae7bafe08dcbcac25b2c631d53/schema). Em caso de indisponibilidade, ele consulta o mesmo arquivo pela API de conteúdo do GitHub. O script verifica os SHA-256 e mantém os arquivos em `build/xml-xsd`, fora dos artefatos de prova. A leitura com lxml resolve apenas os módulos locais de XML e XLink. As referências externas de documentos ficam desativadas.

## Controles

O gerador escreve uma versão MusicXML 4.0 e uma versão MXL de cada controle. Mudar da vista escrita para a de concerto deve gerar os mesmos bytes. A reabertura própria usa `readXml`. A conferência externa define a linha do tempo esperada em Python, sem usar o conversor do editor para calcular os valores de referência.

| Controle | O que verificar |
| --- | --- |
| marcos | F04 com 203 compassos. Apenas os compassos 200, 201 e 203 têm ataques, respectivamente nas chaves 53, 55 e 57. |
| ornamentos | Uma nota de ornamento precede três colcheias em tercina. Trinado, mordente e grupeto atravessam a leitura. O ataque de Dó5 abre o segundo compasso em quatro semínimas exatas. |
| versos | Duas vozes, sílaba separada por pausa, duas estrofes, melisma, duas ligaduras de expressão simultâneas e uma de duração. |
| cordas | Violão, capotraste na segunda casa e acorde com posições 4/10, 1/0 e 2/8. A ordem de cada par é corda e casa relativa ao capotraste. |
| diagrama | Cifra com seis cordas, seis indicações de dedo e uma pestana entre as cordas 6 e 1. Deve manter os três ataques do acorde. |
| quintina | Grupo de cinco semicolcheias no tempo de quatro, incluindo uma pausa. A letra tem uma elisão e duas estrofes em idiomas distintos. |
| bateria | Notas de caixa, aro, chimbal e bumbo em duas vozes. A apojatura tem chave do kit e cabeça própria. |
| forma | Ritornelo com duas casas, retorno ao Segno e salto para a Coda. O roteiro dos nove compassos deve produzir onze ataques. |
| andamento | Três compassos em 4/4. A semínima pontuada a 80 equivale à mínima a 60. O segundo compasso desacelera até a mínima a 40. |
| cruzamento | Piano com duas vozes. A nota aguda passa para a pauta inferior na segunda barra, ligada à nota anterior. A mão esquerda tem um ataque por barra. |
| conjunto | Seis partes e sete pautas, incluindo as duas do piano. O clarinete em Si♭ escreve Ré4 e o sax alto em Mi♭ escreve Lá4 para soar Dó4 em ambos. A cifra C/G de concerto aparece como D/A e A/E, respectivamente. |

O XSD valida a estrutura da partitura e o manifesto interno do MXL. A prova também verifica o tipo MIME, o primeiro item do arquivo compactado e a igualdade entre o documento raiz do MXL e o MusicXML correspondente. O [Verovio](https://book.verovio.org/toolkit-reference/toolkit-methods.html) abre cada arquivo diretamente, desenha a primeira página e gera MEI e MIDI em memória. A prova compara compassos, pautas, vozes e sinais. O Mido lê os ataques em pulsos e as chaves MIDI que o leitor produziu.

## Ler o resultado

O job **Conferir MusicXML e MXL em leitores independentes** guarda `prova-interchange`. A pasta `build/qa/xml` contém os controles e três relatórios.

- `reabertura.json` reúne contagens de referência, resultados da ida e volta e avisos do exportador.
- `diferencas.json` guarda a leitura inicial e a reabertura dos dois exemplos de perda e deslocamento conhecidos.
- `auditoria.json` registra a revisão testada, versões das bibliotecas, hashes, resultados por verificação e diferenças detectadas no leitor. Cada ataque em `attacks` traz pulso, chave MIDI e canal. O campo `ppq` indica os pulsos por semínima.

Os campos `readerDifferences` e `tabComparison` precisam de revisão mesmo com a verificação automatizada aprovada. O teste cobre os controles indicados. A revisão de apresentação e audição em outros editores continua necessária.

## Como conferir o violão

O ensaio fixa as posições 4/10, 1/0 e 2/8. As cordas soltas relevantes são Ré3, Mi4 e Si3. Sem capotraste, o acorde soa nas chaves 60, 64 e 67. Com o capotraste na segunda casa, as três notas sobem dois semitons. A oitava escrita do violão altera apenas a grafia.

O MusicXML informa a [afinação aberta](https://www.w3.org/2021/06/musicxml40/musicxml-reference/elements/staff-tuning/), o [capotraste](https://www.w3.org/2021/06/musicxml40/musicxml-reference/elements/capo/) e a [transposição da altura escrita](https://www.w3.org/2021/06/musicxml40/musicxml-reference/elements/transpose/) em campos distintos. A primeira corda corresponde à linha superior. A numeração de linhas começa embaixo. No controle de seis cordas, a linha superior adicional recebe [`print-object="no"`](https://www.w3.org/2021/06/musicxml40/musicxml-reference/elements/line-detail/) para manter as cinco linhas da pauta em clave de Sol. A volta ao editor recupera tanto a posição de cada nota quanto o número de linhas visíveis.

A referência do leitor externo é a versão fixada no CI. A [importação de MusicXML do Verovio 6.5.0](https://github.com/rism-digital/verovio/blob/version-6.5.0/src/iomusxmlinput.cpp#L1640-L1713) interpreta a afinação de pauta como TAB. O [cálculo do MIDI](https://github.com/rism-digital/verovio/blob/version-6.5.0/src/note.cpp) usa a posição da corda e o intervalo de transposição. A prova usa quatro combinações para separar os efeitos do capotraste e da oitava.

A [execução de referência](https://github.com/dellanio/solanomusic/actions/runs/52238722854/job/161543025497) mostrou as seguintes chaves. As posições de corda e casa chegaram na mesma ordem em todas as variantes.

| Variante | Som esperado | MIDI do Verovio 6.5.0 |
| --- | --- | --- |
| Sem oitava escrita e sem capotraste | 60, 64, 67 | 60, 64, 67 |
| Apenas oitava escrita | 60, 64, 67 | 48, 52, 55 |
| Apenas capotraste na segunda casa | 62, 66, 69 | 60, 64, 67 |
| Ambos | 62, 66, 69 | 48, 52, 55 |

Por isso a exportação pede conferência do som da TAB no destino. A auditoria verifica primeiro a altura escrita e a altura real do arquivo. Para o leitor externo aceita o resultado correto ou a divergência descrita acima. Qualquer outro desvio de altura nesses quatro controles faz a prova falhar.

Nos ensaios F04, os 203 compassos resultaram em três ataques nos pulsos 95520, 96000 e 96960 a 120 pulsos por semínima. No ensaio I09 a segunda barra começou no pulso 480, após a apojatura e a tercina.

## Armadura da grade e grafia de instrumentos em Si♭

O controle `score-timewise` 3.1 em `tests/workers/xml/import.test.ts` declara dois sustenidos, Ré maior escrito, e [transposição cromática](https://www.w3.org/2021/06/musicxml40/musicxml-reference/elements/transpose/) de −2. A armadura guardada na grade é Dó maior em som real. As notas escritas Ré4 e Mi4 soam Dó4 e Ré4, chaves MIDI 60 e 62. A leitura considera o intervalo mesmo quando a indicação `transpose` aparece depois de `key` no compasso.

Ao exportar em 4.0, o controle volta a ter dois sustenidos e deslocamento de −2. A reabertura do XML e do MXL confere novamente a armadura e as duas vozes em som real. A vista de concerto não altera esse cálculo.

## Quiálteras, letras e diagramas

Na quintina cada evento ocupa 1/20 da semibreve, com entradas sucessivas nos pulsos 0, 24, 48, 72 e 96 a 120 pulsos por semínima. A posição 48 é uma pausa. O grupo termina no pulso 120 e o segundo compasso começa em 480. O controle combina `time-modification`, unidade escrita e sinais de início e fim de quiáltera. Grupos mistos, incompletos ou sem unidade compatível conservam as durações e recebem um aviso. A execução percentual e a união manual de hastes também geram avisos ao exportar.

A letra usa `xml:lang` em cada trecho de texto. A elisão separa dois trechos da mesma sílaba cantada. Se o idioma da mesma estrofe mudar dentro de uma voz no compasso, a importação preserva o primeiro e registra o conflito.

O diagrama usa a afinação e o capotraste da pauta. A [pestana](https://www.w3.org/2021/06/musicxml40/musicxml-reference/elements/barre/) começa na corda grave e termina na aguda. Não há novos ataques derivados de casas ou nomes de cifra. Uma afinação independente ou uma pestana sem dedos identificáveis nas extremidades exige revisão. Nesses casos o aviso descreve o que foi omitido.

## Nova conferência dos oito casos em dois formatos

Na [primeira prova](https://github.com/dellanio/solanomusic/actions/runs/52242558805/job/161555165152) o diagrama não sobreviveu e a barra posterior à quintina começou no pulso 690. A [repetição com a correção](https://github.com/dellanio/solanomusic/actions/runs/52243158768/job/161557068675) conferiu oito exemplos em XML e MXL. Há 16 [registros de reabertura](medicoes/xml-52243158768/reabertura.json) e um [relatório de esquema, execução e comparação](medicoes/xml-52243158768/auditoria.json). A quintina voltou a deixar o próximo início em 480. A divergência de reprodução de TAB com capotraste e transposição de oitava no Verovio 6.5.0 continua documentada. O controle avalia os deslocamentos em separado e conserva os quatro pares esperado e observado.

## Ordem das casas e andamento gradual

No controle M10, a chave MIDI de cada ataque identifica o compasso. A ordem esperada é 1, 2, 3, 1, 4, 5, 6, 7, 5, 6, 9. A primeira casa inclui os compassos 2 e 3. A segunda abrange o compasso 4. O D.S. do compasso 7 retorna ao Segno do 5. Ao fim do 6, na segunda passagem, o salto leva ao 9.

Na [primeira leitura](https://github.com/dellanio/solanomusic/actions/runs/52250267355/job/161579679624), o Segno e a Coda tinham a mesma referência. O [leitor do Verovio 6.5.0](https://github.com/rism-digital/verovio/blob/version-6.5.0/src/iomusxmlinput.cpp#L1323-L1334) reúne ambos os destinos no mesmo índice. O salto para a Coda voltou ao Segno e houve quinze ataques. Com referências distintas, a [nova leitura](https://github.com/dellanio/solanomusic/actions/runs/52251047293/job/161582164128) produziu os onze ataques esperados, de 480 em 480 pulsos, em XML e MXL.

O [metrônomo escrito](https://www.w3.org/2021/06/musicxml40/musicxml-reference/elements/metronome/) mantém a figura, o ponto e a quantidade de batidas. O atributo [tempo de sound](https://www.w3.org/2021/06/musicxml40/musicxml-reference/elements/sound/) sempre usa semínimas por minuto. Para a mudança gradual há um sinal de texto no início e um metrônomo ao fim da barra. Os identificadores de direção `SMgradual-P1-2-start` e `SMgradual-P1-2-end` permitem reconhecer esse par no segundo compasso da primeira parte. A reabertura só recupera a curva se a unidade e as posições forem compatíveis.

A referência de duração dos três compassos é `2 + 6 × ln(1,5) + 3`, aproximadamente 7,433 segundos. O MIDI do editor precisa ficar a menos de um milissegundo desse valor. A execução com Verovio 6.5.0 levou 8 segundos. O leitor trocou de 120 para 80 semínimas por minuto de uma só vez no início do compasso 2. A auditoria registra a diferença e aceita esse caso específico apenas com a troca no pulso previsto. Outros desvios de andamento, de ataque ou de destino de salto exigem nova verificação.

## Conferência separada do documento e do arquivo compactado

Na [prova com os dois formatos](https://github.com/dellanio/solanomusic/actions/runs/52255897358/job/161597785551), o Verovio 6.5.0 abriu cada um dos dez controles duas vezes. A primeira leitura usou o MusicXML. A segunda recebeu diretamente o MXL. Foram 62 pares de ataque e liberação por formato. As posições, as alturas, os canais, os andamentos e os sinais medidos coincidiram nos dois formatos. As três variantes adicionais de capotraste e oitava também deram o mesmo resultado nos dois formatos.

Em `auditoria.json`, cada controle registra `verovio` para a entrada em MusicXML e `verovioMxl` para a entrada compactada. Cada item de `spans` informa pulso de ataque, pulso de liberação, chave MIDI e canal. O campo `formatDifferences` lista divergências entre as leituras. A prova falha em caso de diferença, de liberação sem ataque ou de nota sem fim.

A igualdade entre formatos não garante que o leitor execute todos os sinais como o editor. As divergências documentadas de oitava, capotraste e desaceleração aparecem nos dois formatos. O campo `readerDifferences` compara a interpretação externa ao resultado esperado.

As indicações `new-system` e `new-page` de [print](https://www.w3.org/2021/06/musicxml40/musicxml-reference/elements/print/) são quebras gráficas. Elas não iniciam exercícios nem introduzem silêncio. Ao exportar a grade, as quebras ficam alinhadas entre as partes. Ao exportar uma parte avulsa, vale sua própria distribuição. Para transferir uma folha com trechos independentes, gere um arquivo por exercício.

## Mão de origem e pauta impressa

O controle `cruzamento` usa a voz 1 para a mão direita e a 5 para a esquerda. O campo `staff` passa de 1 para 2 na segunda nota da voz 1. A voz permanece a mesma e conserva a ligação com a primeira nota. O atributo `id` da nota identifica a pauta de origem e permite recuperar a troca mesmo quando toda a barra está escrita na outra pauta.

Na [prova com onze controles](https://github.com/dellanio/solanomusic/actions/runs/52259520555/job/161609663002), o Verovio abriu as duas pautas em ambos os formatos e registrou uma única ligadura. A chave MIDI 72 começou no pulso 0 e terminou em 959. A barra intermediária caiu em 480. A outra mão tocou as chaves 48 e 50 nos pulsos 0 e 480. O total dos onze controles foi de 65 pares de ataque e liberação por formato.

Ao importar uma edição externa, confira a mão de origem se outro editor tiver substituído os identificadores. Uma voz contínua entre pautas admite uma interpretação com aviso. Um recuo ou avanço interrompe essa inferência. Se o acorde estiver repartido entre as duas pautas, a cópia reúne as alturas na pauta da nota principal e registra o ajuste.

## Conferir a conversão antes de abrir a cópia

1. Na prévia de importação, abra **Comparar contagens**. Em **Parte da comparação**, escolha o instrumento.
2. Confira os totais da origem e da cópia para notas, pausas visíveis, vozes, cifras, letra, dinâmica, ligaduras de duração, TAB e percussão. Uma contagem zero na origem depende de referência anterior para comprovar que algo se perdeu.
3. Em **Conferência musical**, leia as posições e durações em frações da semibreve. As alturas usam chaves MIDI em som real. A apojatura tem posição e altura, sem ocupar tempo na barra.
4. Para uma diferença localizada, use **Revisar compasso**. A prévia mostra até 16 amostras por parte. Os totais incluem também as demais diferenças. Guarde o original e o relatório antes de decidir se vai criar a cópia.

A [prova no navegador a 360 px](https://github.com/dellanio/solanomusic/actions/runs/52259520555/job/161609662889) detectou uma apojatura que saiu do início do segundo compasso e passou para 1/4 na segunda parte. As contagens globais permaneceram iguais. A indicação levou o foco ao trecho da segunda parte.

## Alertas verificáveis e limites da cópia

A [primeira leitura dos casos com diferenças](https://github.com/dellanio/solanomusic/actions/runs/52261252208/job/161615390406) revelou duas falhas. A exportação omitia a dependência dos identificadores para recuperar a mão original. A importação unia notas da mesma altura quando só a primeira trazia o início da ligadura de duração. Esse comportamento suprimia um ataque.

Na [repetição da prova](https://github.com/dellanio/solanomusic/actions/runs/52262676869/job/161620150960), as verificações passaram nas 16 partes dos onze controles e nos dois casos com diferenças previstas. O teste de cada parte confere contagens de origem e resultado com a sequência de referência, além de ler os sinais no próprio XML. O script exige os avisos de capotraste e transposição, variação gradual e troca de pauta nos exemplos correspondentes.

Em `deslocamento.musicxml` e `deslocamento.mxl`, a posição da apojatura muda de 0/1 para 1/4. Em `ligadura.musicxml` e `ligadura.mxl`, o arquivo traz uma ligação sem fim e a cópia preserva os dois ataques. Ambos os exemplos têm dois compassos. Ao reexportar a cópia e abri-la de novo, a prova exige que não apareçam diferenças adicionais.

O projeto conserva uma configuração de cordas e capotraste por instrumento. Uma mudança de capotraste dentro da obra interrompe a leitura com indicação de parte e compasso. Isso evita que posições já lidas passem a produzir outra altura. A abreviação do instrumento pode ter até 40 caracteres. Grupos de partes, nomes locais de voz, apresentação especial de acidentes, hastes ocultas, alterações de dispositivo MIDI e algumas configurações de entrada da percussão recebem avisos de compatibilidade.

Para uma ligadura de duração, a revisão procura os dois extremos na mesma voz e altura, inclusive entre compassos. Uma ligação parcial de acorde exige conferência, pois o modelo vincula todas as alturas em comum entre as duas notas. Para uma ligadura de expressão, a representação atual liga notas vizinhas. Se a extremidade estiver mais adiante, confira a frase no documento original.

## Localizar uma diferença de sinais

A comparação usa as contagens de cifras, sílabas de letra, dinâmicas e posições de TAB de cada pauta em cada compasso. Para as ligaduras de expressão e de duração, também registra a voz. O verificador procura cada início e cada fim. Uma ponta sem par aparece no local em que foi encontrada, mesmo que as alturas e as durações das notas tenham permanecido iguais.

Em `report.parts`, `checks.links` mostra quantas verificações de sinais foram feitas e quantas divergiram. Os itens de `issues` com `kind` igual a `links` trazem o sinal em `field`, a pauta em `staff`, o compasso em `measure` e, para a ligadura, a voz em `voice`. As posições começam em 1. Os campos `source` e `result` trazem as contagens na origem e na cópia. Esses totais não comparam a grafia de cada sílaba nem a interpretação expressiva do leitor.

A [prova de reabertura](https://github.com/dellanio/solanomusic/actions/runs/52264303428/job/161625494534) confere essa localização no XML e no MXL. No [teste de navegador](https://github.com/dellanio/solanomusic/actions/runs/52264303428/job/161625494906), a ligação incompleta fica no compasso 2 da pauta inferior do piano. O botão **Revisar compasso 2 da parte 1** mostra a segunda pauta. Baixar o relatório e cancelar a revisão mantém a obra local.

## Cifra de concerto e cifra escrita

O controle de conjunto traz C/G em som real para os dois sopros. A [cifra em MusicXML](https://www.w3.org/2021/06/musicxml40/musicxml-reference/elements/harmony/) acompanha a grafia da parte. O [intervalo de transposição](https://www.w3.org/2021/06/musicxml40/musicxml-reference/elements/transpose/) recupera o som real na leitura. O [Verovio 6.5.0](https://github.com/rism-digital/verovio/blob/version-6.5.0/src/iomusxmlinput.cpp#L2972-L3025) monta o texto da cifra com os valores escritos da raiz, qualidade e baixo.

Na [primeira prova de cifras](https://github.com/dellanio/solanomusic/actions/runs/52265274354/job/161628657531), o leitor mostrou C/G nas duas partes. A [nova leitura](https://github.com/dellanio/solanomusic/actions/runs/52265984509/job/161631008071) mostrou D/A no clarinete em Si♭ e A/E no sax alto em Mi♭. O piano manteve C. Os sete ataques do conjunto permaneceram iguais. O campo `chords` registra os textos encontrados no MEI pelo leitor em cada formato.

Quando o intervalo por si só deixa ambígua a grafia original, o atributo `id` de `harmony` guarda uma referência à raiz e ao baixo. Por exemplo, Eb/Bb na parte em Si♭ vira F/C. A transposição inversa também permitiria D#/A#. Ao reabrir, o editor só recupera a referência se ela ainda produzir a cifra escrita no arquivo. Uma mudança feita em outro editor tem prioridade. Se esse editor remover o identificador, confira a grafia enarmônica.

## Diagnósticos na reabertura

Na [leitura inicial](https://github.com/dellanio/solanomusic/actions/runs/52269246187/job/161641826994), a conferência acusou falta de aviso no violão, no diagrama e na variação gradual. Na [nova passagem em XML e MXL](https://github.com/dellanio/solanomusic/actions/runs/52271121259/job/161648130944), os onze controles passaram com as três diferenças previstas. O roteiro exige que a escrita e a reabertura indiquem a parte e o compasso. O campo `SM_XML REVISAR` registra o efeito no Verovio 6.5.0 mesmo quando a cópia editável preserva o som.

- Para conferir o violão, compare a altura real da corda solta mais o capotraste e a casa com a altura MIDI da nota. Se elas divergirem, a cópia mantém o som da nota. O aviso indica as duas alturas e a posição descartada. Se o leitor externo aplicar a transposição novamente ou ignorar o capotraste, compare com o MIDI gerado pelo SolanoMusic.
- Para conferir uma variação gradual, compare o metrônomo inicial, a unidade e o destino. A curva usa o andamento da grade, inclusive quando outra parte traz a indicação anterior. A folha corrida reapresenta o andamento inicial no começo de cada exercício. A pausa de um segundo exige execução no SolanoMusic, áudio ou MIDI.
- A indicação `rit.` ou `accel.` fica como texto se outro programa apagar as referências do par de metrônomos. Isso também acontece quando o sentido da variação diverge do valor final. Confira o andamento antes de ouvir a cópia.

### Conferir o texto cantado

O campo `SM_XML ESTROFES` lista as sílabas extraídas do MEI. Confira a posição de cada sílaba na palavra, o número da estrofe e o idioma. No controle com quintina, a elisão liga duas sílabas em português do Brasil e o segundo verso começa em francês. Nos dois controles vocais, o leitor indica o melisma de “Luz”.

A leitura considera o [idioma padrão da letra](https://www.w3.org/2021/06/musicxml40/musicxml-reference/elements/lyric-language/) e prioriza o idioma indicado diretamente no texto. Cada voz do compasso admite um idioma por estrofe. Se houver dois na mesma estrofe, confira o aviso e a primeira indicação preservada. Estrofes com identificação textual recebem posição numérica fixa na voz, mesmo quando só uma delas aparece na nota. Rótulos, letras ocultas e quebras de linha ou parágrafo exigem revisão. O aviso de melisma identifica a estrofe cuja [extensão](https://www.w3.org/2021/06/musicxml40/musicxml-reference/elements/extend/) ficou incompleta, inclusive entre compassos.

## Oito vozes por pauta e leitura independente

Em 29/12/2026, três casos reproduziram a recusa da quinta voz. O leitor agora aceita oito identificadores distintos por pauta, mesmo que os números sejam descontínuos. A nona voz gera diagnóstico. No piano, as vozes antigas continuam em 1–4 e 5–8. As novas ficam em 9–12 e 13–16, respectivamente. A mão de origem de uma nota cruzada é conferida contra o marcador e a pauta de exibição.

A numeração das ligaduras de expressão é independente da voz. Uma ligadura encerrada libera seu número para reúso. Uma 17ª ligação aberta simultaneamente na mesma parte interrompe a escrita com diagnóstico, evitando o número inválido no esquema 4.0.

Os [casos de exportação](../../tests/workers/xml/export.test.ts) cobrem duas vozes, texto, letras, cifra, TAB, percussão, âncoras e arquivos por exercício. Os [novos controles](../../tests/workers/xml/eight-voices.test.ts) incluem duas mãos com oito vozes cada. Passaram os 185 testes do diretório e os 12 controles em XML e MXL na auditoria com esquema. Verovio 6.5.0 registrou 32 ataques, 16 ligaduras e 4 sílabas no piano.

### Segundo leitor opcional

Execute a partir da raiz. O ambiente isolado é exclusivo para a conferência e não integra a aplicação.

```sh
node --import tsx tools/qa/xml.ts
python3 -m venv build/leitor
build/leitor/bin/pip install music21==9.7.1
build/leitor/bin/python tools/qa/xml_segundo_leitor.py
```

Nos dois formatos, music21 9.7.1 confirmou as alturas, durações e pautas de exibição dos 32 ataques, incluindo quatro cruzamentos, e os extremos das 16 ligaduras. A mão de origem editável é verificada separadamente na reimportação pelo SolanoMusic.

| Controle | SolanoMusic | Verovio 6.5.0 | music21 9.7.1 |
| --- | --- | --- | --- |
| Violão com capotraste, MIDI real | 62/66/69 | 48/52/55 | 62/66/69 |
| Rampa, tempo até o fim da última nota | 7,433 s | 8,000 s | 7,000 s |

A comparação de music21 usa a conversão para altura real e o mapa temporal, sem síntese. O leitor mantém os marcos de andamento, mas a duração diverge. Os avisos permanecem na escrita e na leitura. Para entregar a execução exata, confira o MIDI ou áudio do SolanoMusic. A aceitação da tarefa cobre a preservação dos eventos na volta e a sinalização das diferenças, sem promessa de reprodução idêntica em todos os leitores.

### Localizar o exercício que precisa de correção

Na folha completa, os números de compasso reiniciam em cada arquivo do ZIP. A exportação identifica o exercício antes do aviso ou erro. Se dois exercícios tiverem a mesma limitação na mesma posição, os dois avisos permanecem visíveis.

A [prova no navegador](../../tests/web/xml-limits.browser.test.ts) coloca MIDI 0 no segundo exercício de baixo sintetizado. O editor identifica o exercício, instrumento, compasso, pauta e voz. A operação não baixa um ZIP incompleto. Ao escolher **Baixar .solano**, a cópia reabre com a nota original e os dois exercícios intactos. A verificação usa MXL em [360 px](telas/limite-xml-360.png) e MusicXML em [1440 px](telas/limite-xml-1440.png).

A suíte de intercâmbio ampliada reúne 253 testes. Os [casos dos 66 perfis](perfis.md) incluem os três limites de oitava. Os [testes por exercício](../../tests/workers/xml/exercises.test.ts) verificam também a preservação do código de erro.
