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
| bateria | Notas de caixa, aro, chimbal e bumbo em duas vozes. A apojatura tem chave do kit e cabeça própria. |
| conjunto | Seis partes e sete pautas, incluindo as duas do piano. O clarinete em Si♭ escreve Ré4 e o sax alto em Mi♭ escreve Lá4 para soar Dó4 em ambos. |

O XSD valida a estrutura da partitura e o manifesto interno do MXL. A prova também verifica o tipo MIME, o primeiro item do arquivo compactado e a igualdade entre o documento raiz do MXL e o MusicXML correspondente. O [Verovio](https://book.verovio.org/toolkit-reference/toolkit-methods.html) abre cada arquivo diretamente, desenha a primeira página e gera MEI e MIDI em memória. A prova compara compassos, pautas, vozes e sinais. O Mido lê os ataques em pulsos e as chaves MIDI que o leitor produziu.

## Ler o resultado

O job **Conferir MusicXML e MXL em leitores independentes** guarda `prova-interchange`. A pasta `build/qa/xml` contém os controles e dois relatórios.

- `reabertura.json` reúne contagens de referência, resultados da ida e volta e avisos do exportador.
- `auditoria.json` registra a revisão testada, versões das bibliotecas, hashes, resultados por verificação e diferenças detectadas no leitor. Cada ataque em `attacks` traz pulso, chave MIDI e canal. O campo `ppq` indica os pulsos por semínima.

Os campos `readerDifferences` e `tabComparison` precisam de revisão mesmo com a verificação automatizada aprovada. O teste cobre os controles indicados. A revisão de apresentação e audição em outros editores continua necessária.

## Como conferir o violão

O ensaio fixa as posições 4/10, 1/0 e 2/8. As cordas soltas relevantes são Ré3, Mi4 e Si3. Sem capotraste, o acorde soa nas chaves 60, 64 e 67. Com o capotraste na segunda casa, as três notas sobem dois semitons. A oitava escrita do violão altera apenas a grafia.

O MusicXML informa a [afinação aberta](https://www.w3.org/2021/06/musicxml40/musicxml-reference/elements/staff-tuning/), o [capotraste](https://www.w3.org/2021/06/musicxml40/musicxml-reference/elements/capo/) e a [transposição da altura escrita](https://www.w3.org/2021/06/musicxml40/musicxml-reference/elements/transpose/) em campos distintos. A primeira corda corresponde à linha superior. A numeração de linhas começa embaixo. No controle de seis cordas, a linha superior adicional recebe [`print-object="no"`](https://www.w3.org/2021/06/musicxml40/musicxml-reference/elements/line-detail/) para manter as cinco linhas da pauta em clave de Sol. A volta ao editor recupera tanto a posição de cada nota quanto o número de linhas visíveis.

A referência do leitor externo é a versão fixada no CI. A [importação de MusicXML do Verovio 6.5.0](https://github.com/rism-digital/verovio/blob/version-6.5.0/src/iomusxmlinput.cpp#L1640-L1713) interpreta a afinação de pauta como TAB. O [cálculo do MIDI](https://github.com/rism-digital/verovio/blob/version-6.5.0/src/note.cpp) usa a posição da corda e o intervalo de transposição. A prova usa quatro combinações para separar os efeitos do capotraste e da oitava.

## Resultado da prova de 28/12/2026

O [primeiro ciclo](https://github.com/dellanio/solanomusic/actions/runs/52238383837/job/161541953597) encontrou linhas incompatíveis e a afinação 55, 59, 63 no acorde de controle sem capotraste. A [nova leitura](https://github.com/dellanio/solanomusic/actions/runs/52238722854/job/161543025497) após corrigir a numeração das cordas conferiu 12 arquivos XML e MXL e os ataques tardios de uma obra de 203 compassos. Consultar [reabertura no editor](medicoes/xml-52238722854/reabertura.json) e [esquema e leitor externo](medicoes/xml-52238722854/auditoria.json).

| Controle | MIDI esperado | MIDI observado no Verovio 6.5.0 |
| --- | --- | --- |
| Afinação básica | 60, 64, 67 | 60, 64, 67 |
| Oitava escrita | 60, 64, 67 | 48, 52, 55 |
| Capotraste na segunda casa | 62, 66, 69 | 60, 64, 67 |
| Oitava e capotraste | 62, 66, 69 | 48, 52, 55 |

As posições de corda e casa coincidem nos quatro casos. O programa preserva a distinção entre o som real, a transposição escrita e a posição no braço. A exportação avisa o músico para conferir o resultado no aplicativo de destino. O teste monitora explicitamente as três diferenças conhecidas e falha se aparecer outra. Manter a reprodução de TAB com capotraste ou oitava em revisão até confirmar em mais leitores.
