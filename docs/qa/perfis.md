# Perfis de instrumentos, TAB e percussão

**28 de dezembro de 2026 · Perfis v1 · SM-36, SM-37 e SM-38**

O [catálogo de planejamento](../../tools/documentacao/catalogo.json) reúne 194 candidatos em 24 famílias. O núcleo fornece 66 perfis P0 e mantém os 128 P1 em um índice de planejamento. As fichas abaixo registram propostas de escrita, extensão e reprodução. **A homologação musical de cada ficha continua pendente.** Nenhum perfil declara uma amostra própria aprovada.

## Como conferir

1. Abra um projeto com o instrumento e verifique nome, abreviação, linhas e clave na tela e na parte impressa. Confira a nota mais grave e a mais aguda com um instrumentista.
2. Alterne escrita e som real. O intervalo da ficha indica quantos semitons e passos diatônicos somar à altura real para obter a escrita. No clarinete, o MIDI 60 corresponde ao Dó4 real e ao Ré4 escrito. O som e o número MIDI devem permanecer estáveis.
3. Compare o timbre sintetizado com a descrição do instrumento. O programa General MIDI sugere uma substituição para a saída MIDI e usa a numeração de 0 a 127. Para instrumentos sem altura definida, as chaves correspondem aos golpes do mapa.
4. Salve o projeto editável e reabra a cópia. Compare o perfil, as posições e as técnicas. Em uma segunda cópia, altere os dados pessoais e confira se o modelo original permanece intacto.
5. Anote a data, o ambiente e o resultado de tela, parte, altura e áudio antes de mudar o estado da ficha. Registre separadamente a decisão sobre o timbre.

## Contratos do núcleo

| Recurso | Comportamento |
| --- | --- |
| [Perfil](../../src/core/instruments/profile.ts) | `instrumentSchema` e `validateProfile(value)` verificam os campos sem completar uma obra antiga com os padrões atuais. Os três campos obrigatórios são `id`, `name` e `writtenOffset`. Os campos opcionais preservam a região, a variante, os nomes alternativos e as claves. Dados desconhecidos ou incoerentes impedem o cadastro. |
| Busca e cópias | `profile(key)` cria uma cópia pelo ID, nome ou apelido. `searchProfiles(query)` pesquisa os perfis iniciais sem exigir acentos. `catalog` lista os P0. `candidates` inclui também os P1, que ainda não geram uma ficha de escrita. O ID antigo `tenor` identifica o saxofone. O nome `Tenor` identifica a voz. `voice` e `vocal` preservam a voz genérica de obras anteriores. |
| Extensão | `checkRange(instrument, midi)` indica `inside` na faixa sugerida, `warning` fora dela e `outside` além dos limites absolutos. `low` e `high` precisam estar entre `absoluteLow` e `absoluteHigh`. O diagnóstico deixa a decisão musical a cargo do usuário. |
| Som | `soundFallback(instrument)` informa a síntese aproximada ou a condição de somente notação (`sound: "none"`). A extensão sugerida orienta a revisão. Alturas MIDI fora de 0 a 127 são inválidas. |
| [TAB](../../src/core/instruments/tab.ts) | `tabPitch(instrument, tab)` calcula a altura real. `positions(instrument, midi)` lista todas as digitações possíveis na ordem física. `setTab(instrument, note, tab)` grava a posição na nota existente. A casa 0 é a corda solta com o capotraste atual. |
| Afinação | `retune(instrument, notes, string, pitch, mode)` e `changeCapo(instrument, notes, capo, mode)` recebem todas as notas afetadas na cópia de trabalho. `pitch` mantém a altura na corda escolhida. `position` mantém a casa. Uma posição impossível cancela a alteração inteira. Passe as notas de todas as pautas que usam o perfil. Para alterar apenas uma parte, use uma cópia com outro ID. |
| Acordes | `setExtraTab(instrument, note, index, tab)` edita a posição da altura adicional com índice a partir de zero. `null` desvincula sem mudar o som. `validateTab(instrument, note)` confere alturas, tamanho de `extraTabs` e uso exclusivo de cada corda no acorde. |
| Ordens | `pairs` acompanha `strings`. Cada valor representa a segunda corda em relação à primeira. Aceita uníssono (0), oitava (12 ou −12) ou corda simples (`null`). `coursePitches(instrument, tab)` devolve as alturas físicas. A TAB e a pauta compartilham um evento sonoro. |
| [Percussão](../../src/core/instruments/kit.ts) | `resolveHit(instrument, line, head)` procura a técnica por posição e cabeça. `hitById(instrument, id)` recupera a técnica salva. A linha 1 é a inferior. `setHit(instrument, note, id)` atualiza a nota existente. `previewHit(instrument, id, play)` entrega uma única chave MIDI ao tocador, sem receber a obra. |
| Teclas | `hitByInput(instrument, input)` procura a tecla de entrada. Quando a técnica não tem remapeamento, usa o número de saída. A técnica propõe uma voz de 1 a 8 e uma haste. O comando de inserção escolhe a voz antes de criar a nota. `setHit` aplica a haste quando definida. |

## Provas automatizadas

Execute `npx vitest run tests/core/instruments` e depois `npm run check` na raiz. A [primeira execução](https://github.com/dellanio/solanomusic/actions/runs/52227149988) registrou 18 falhas de perfil, sete de TAB e cinco de percussão antes da implementação. A [execução seguinte](https://github.com/dellanio/solanomusic/actions/runs/52227817409) confirmou essas 30 provas e a verificação de tipos no Ubuntu. Outras tarefas ainda tinham testes em desenvolvimento. A [prova adicional](https://github.com/dellanio/solanomusic/actions/runs/52228042879) registrou seis falhas de variantes antes da extensão dos módulos.

Na [verificação dos quatro arquivos de teste](https://github.com/dellanio/solanomusic/actions/runs/52228749299), as 36 provas de instrumentos passaram no Ubuntu com Node.js 24.24.0. A mesma execução registrou cinco falhas nas suítes de importação MIDI e de ida e volta MusicXML. Os resultados a seguir se referem ao núcleo de instrumentos.

| Prova | O que observar |
| --- | --- |
| [SM-36](../../tests/core/instruments/profile.test.ts) | Reabertura do conjunto F02 com os 66 perfis e, em outra cópia, com um cadastro pessoal sem áudio. Conferir as famílias e prioridades dos 194 candidatos. |
| [SM-37 e M07](../../tests/core/instruments/tab.test.ts) | A sexta corda do violão passa de MIDI 40 para 38. Na casa 3, manter posição produz 41. Manter a altura 43 leva à casa 5. O contador de ataques reconhece uma só nota após reabrir. |
| [SM-38 e M09](../../tests/core/instruments/kit.test.ts) | Na mesma linha, a cabeça X ativa o chimbal fechado (42) e CX ativa o aberto (46). O mapa pessoal sobrevive à reabertura. Os 18 mapas P0 têm 58 técnicas no total. |
| [Variantes](../../tests/core/instruments/variants.test.ts) | Conferir intervalos de escrita, avisos de extensão, nomes alternativos, ordens duplas, capotraste em acordes e remapeamento da entrada sem mudar o som de saída. |

## Edição, tela, PDF e MIDI dos 66 perfis P0

Em 28 de dezembro de 2026, a [prova final](https://github.com/dellanio/solanomusic/actions/runs/52245769684/job/161565365704) confirmou os 66 casos nos cinco controles. As colunas dos arquivos TSV identificam o perfil, as quatro alturas ou chaves de golpe, o resultado por operação e o estado da revisão musical. O resultado abaixo corresponde ao trabalho específico de perfis em cada execução.

| Execução e medição | Edição e reabertura | Tela | PDF escrito | PDF real | MIDI |
| --- | ---: | ---: | ---: | ---: | ---: |
| [Antes do ajuste](medicoes/perfis-52243667537/perfis-p0.tsv) · `d853b1b` | 66 | 66 | 55 | 55 | 66 |
| [Após o ajuste](https://github.com/dellanio/solanomusic/actions/runs/52245563882/job/161564707783) · `b3b2618` | 66 | 66 | 66 | 66 | 66 |
| [Com leitura dos pixels da tela](medicoes/perfis-52245769684/perfis-p0.tsv) · `38a0a79` | 66 | 66 | 66 | 66 | 66 |

### Por que onze PDFs de cada vista falharam na primeira leitura

Em oboé, clarinete, fagote, saxofones soprano, alto e tenor, trompete, trompa, trombone, eufônio e tuba, a [primeira medição](https://github.com/dellanio/solanomusic/actions/runs/52243667537/job/161558693025) encontrou o contorno da cabeça entre 2,28 e 3,51 pontos à direita do centro calculado. A posição vertical coincidia. O agrupamento SVG da cabeça incluía o acidente à esquerda. Medir o grupo inteiro deslocava o centro usado pela seleção e pela TAB.

A [prova comparativa](../../tests/web/anchor-head.browser.test.ts) usa um sustenido, uma repetição sem sinal, um bequadro e outro sustenido. Antes da correção, o [teste no navegador](https://github.com/dellanio/solanomusic/actions/runs/52245109587/job/161563257105) mediu desvios de −6,48 e −4,86 unidades SVG com os sinais. O desvio sem sinal foi inferior a 0,001. Em [engraveSvg.ts](../../src/web/engraveSvg.ts), o cálculo passou a medir o glifo da cabeça, com o grupo como alternativa quando o glifo está ausente. Na [nova comparação](https://github.com/dellanio/solanomusic/actions/runs/52245769684/job/161565365514), os quatro centros de seleção e TAB ficaram a menos de 0,001 unidade das cabeças. Os limites do leitor de PDF permanecem em 1,5 ponto na horizontal e 1,2 na vertical.

### Dados verificados

- O [teste do editor](../../tests/qa/perfis.browser.test.ts) lê as fichas abaixo e compara nomes e IDs com o catálogo P0. Confere clave, linhas, pauta dupla, intervalos cromático e diatônico, extensões, programa melódico ou percussão. Testa a classificação dos extremos e das duas alturas imediatamente externas.
- Cada obra sintética tem um compasso e quatro semínimas, na ordem grave absoluto, grave sugerido, agudo sugerido e agudo absoluto. Extremos coincidentes se repetem. Para a percussão sem altura definida são as chaves extremas do mapa. O teste usa o comando de edição, verifica a imutabilidade do estado anterior e confere a revisão 4 após gravar e reabrir os bytes do arquivo `.solano`. Na pauta dupla, os dois primeiros ataques ficam na pauta inferior. Na TAB, cada posição deve produzir a altura original.
- Para cada vista, o Chrome sem rede abre a obra e o serviço de impressão gera a parte. O teste confere identificação, quantidade de pautas, posição diatônica calculada a partir da altura e da clave, ou linha do golpe, e casas de TAB na tela e na prova. Na rodada final, o [leitor independente](../../tests/qa/perfis.py) procura tinta nas duas metades de cada cabeça nas 132 capturas de 1440 × 1080, excluindo a faixa central da linha da pauta.
- O PyMuPDF abre os 132 PDFs A4, confere página única, título, instrumento, indicação de som real e ausência de imagens raster. Para cada cabeça, procura contorno preenchido na posição prevista e pelo menos oito amostras escuras na rasterização ampliada.
- O MIDI deve permanecer idêntico em bytes ao alternar a vista. O Mido lê 66 arquivos de formato 1, confere regência e faixa da parte, nome, programa melódico ou canal 10, quatro ataques nas chaves e tempos esperados, liberações e duração total.

### Limites e revisão musical

A comparação usa as extensões propostas nas fichas e uma obra em Dó maior de concerto. Ainda é preciso validar com músicos a extensão, as variantes regionais, a escrita nas demais tonalidades, a praticabilidade das digitações, todas as técnicas de percussão e o timbre por escuta. A leitura das cabeças identifica presença e posição. A legibilidade, a grafia completa dos acidentes, a qualidade da impressão e a interação manual nos dispositivos exigem revisão própria. A prova cobre o comando de edição e a renderização em navegador, sem simular todas as entradas por toque, teclado ou instrumento externo. Os 128 candidatos P1 ficam fora dessa medição. Todas as fichas mantêm a revisão musical pendente.

### Como repetir

Na raiz do repositório, com Node.js 24, Python 3 e Chrome disponível, use os mesmos comandos do ensaio. Se o executável estiver em outro local, defina `CHROME_PATH`. A última etapa escreve `build/qa/perfis-p0.tsv`.

```sh
npm ci --ignore-scripts --no-fund --no-audit
python3 -m venv .venv
.venv/bin/python -m pip install pymupdf==1.26.6 mido==1.3.3
npm run build
npx vitest run tests/web/anchor-head.browser.test.ts
npx vitest run tests/qa/perfis.browser.test.ts
.venv/bin/python tests/qa/perfis.py
```

## MusicXML e MXL dos 66 perfis

Em 29/12/2026, a [prova de intercâmbio](../../tests/workers/xml/profiles.test.ts) passou nos 66 perfis e nos dois formatos. O teste usa as [mesmas fichas e a edição nativa](../../tests/qa/perfis-controle.ts) do ensaio de tela. Confere nome, clave, linhas, transposição cromática e diatônica, programa melódico, início, duração, som real, cabeça e posição na TAB, por pauta e voz. Para repetir, rode `npx vitest run tests/workers/xml/profiles.test.ts`.

- Na primeira execução, 44 fichas produziram zero negativo na transposição lida. O sinal se perdia na gravação em JSON, sem diferença de altura. A importação agora normaliza o zero antes de comparar ou persistir.
- Os três sintetizadores têm MIDI 0 no limite inferior. A altura escrita Dó−1 não cabe nas oitavas 0 a 9 do MusicXML 4.0. A prova exige a recusa com instrumento, compasso, pauta, voz e altura, preservando o projeto. Apenas na cópia de teste, troca-se o primeiro ataque por MIDI 12 e repetem-se os dois formatos, mantendo inclusive o MIDI 127.
- Os outros 63 perfis usam os extremos das fichas sem ajustes. Não houve mudança no catálogo ou na extensão dos sintetizadores. Para preservar toda a extensão, entregue o arquivo .solano.

Este ensaio técnico é independente dos pareceres dos instrumentistas e das [diferenças de reprodução em leitores externos](musicxml.md).

## Conferências complementares

O roteiro segue as seções **Letra, cifras e notação instrumental**, **Como oferecer qualquer instrumento** e **O que muda ao trocar de tonalidade** da [especificação editável](../../tools/documentacao/conteudo.txt). Para aprovar o fluxo de ponta a ponta, confira também os seguintes comportamentos na integração.

- Na criação e na troca de instrumentos, permitir o cadastro de uma variante pessoal, salvar a cópia e manter o original. Verificar o aviso de extensão antes de confirmar.
- Em um instrumento transpositor, conferir armadura, nota e cifra nas vistas escrita e real, inclusive na impressão. Uma troca de vista precisa manter o MIDI real.
- Na troca de instrumento de um mesmo músico durante a obra, conferir o período de uso de cada perfil e alertar sobre sobreposições. O perfil isolado não guarda a agenda do intérprete.
- Em um acorde, conferir digitações manuais, pestanas, abafamentos e a diagramação específica de cada ordem. Os vínculos da TAB não codificam por si sós um diagrama de acorde.
- Nos instrumentos de percussão, testar teclado e painel de toque, voz e haste, reabertura dos mapas e substitutos sonoros. A identificação de uma tecla MIDI não comprova a fidelidade do timbre.
- Na busca, no mixer e na saída de áudio, identificar a síntese ou o perfil de somente notação. Uma amostra própria exigirá uma fonte licenciada e aprovação separada.

## Fichas de conferência

Cada linha corresponde a um perfil de [catalog.ts](../../src/core/instruments/catalog.ts). A primeira clave é a padrão. “Dupla” registra duas pautas no perfil. O intervalo mostra semitons e passos diatônicos, nessa ordem. A faixa mostra a extensão sugerida e a absoluta em MIDI real. Na percussão sem altura definida, a faixa mostra as chaves extremas do mapa.

Nas cordas, a primeira altura representa a corda ou ordem 1. A afinação inicial usa capotraste 0. O ukulele usa Sol reentrante. O bandolim usa quatro pares em uníssono. Para a viola caipira, a afinação proposta de Cebolão em Mi usa duas ordens em uníssono e três em oitava. O som sintetizado representa a referência melódica de cada ordem. As duas cordas físicas ainda não têm modelagem acústica independente.

### Vozes solistas e corais

Conferir claves, oitavas e separação das vozes em pautas compartilhadas.

| Perfil e ID | Claves e linhas | Intervalo | Sugerida / absoluta | Programa ou mapa | Revisão |
| --- | --- | ---: | --- | --- | --- |
| Soprano (`soprano`) | Sol, 5 | 0 / 0 | 60–84 / 57–88 | 52 | Pendente |
| Mezzo-soprano (`mezzo`) | Sol, 5 | 0 / 0 | 57–81 / 53–84 | 52 | Pendente |
| Contralto (`contralto`) | Sol, 5 | 0 / 0 | 53–77 / 50–81 | 52 | Pendente |
| Tenor (`vocal-tenor`) | Sol, 5 | +12 / +7 | 48–72 / 45–77 | 52 | Pendente |
| Barítono (`baritone`) | Fá, 5 | 0 / 0 | 43–67 / 40–72 | 52 | Pendente |
| Baixo vocal (`vocal-bass`) | Fá, 5 | 0 / 0 | 40–64 / 36–67 | 52 | Pendente |

### Teclas e foles

Revisar cruzamento entre pautas, pedais e convenções dos baixos do acordeon.

| Perfil e ID | Claves e linhas | Intervalo | Sugerida / absoluta | Programa ou mapa | Revisão |
| --- | --- | ---: | --- | --- | --- |
| Piano (`piano`) | Sol e Fá, 5 · dupla | 0 / 0 | 21–108 / 21–108 | 0 | Pendente |
| Piano elétrico (`electric-piano`) | Sol e Fá, 5 · dupla | 0 / 0 | 28–100 / 28–100 | 4 | Pendente |
| Órgão eletrônico (`organ`) | Sol e Fá, 5 · dupla | 0 / 0 | 36–96 / 36–96 | 16 | Pendente |
| Teclado arranjador (`keyboard`) | Sol e Fá, 5 · dupla | 0 / 0 | 36–96 / 36–96 | 0 | Pendente |
| Acordeon de piano (`accordion`) | Sol e Fá, 5 · dupla | 0 / 0 | 41–89 / 41–89 | 21 | Pendente |

### Madeiras e saxofones

Testar oitavas, armaduras transpostas e trocas de instrumento pelo mesmo músico.

| Perfil e ID | Claves e linhas | Intervalo | Sugerida / absoluta | Programa ou mapa | Revisão |
| --- | --- | ---: | --- | --- | --- |
| Flauta doce soprano (`recorder`) | Sol, 5 | -12 / -7 | 72–98 / 72–98 | 74 | Pendente |
| Flauta transversal (`flute`) | Sol, 5 | 0 / 0 | 60–96 / 59–98 | 73 | Pendente |
| Flautim (`piccolo`) | Sol, 5 | -12 / -7 | 74–108 / 74–110 | 72 | Pendente |
| Oboé (`oboe`) | Sol, 5 | 0 / 0 | 58–91 / 58–93 | 68 | Pendente |
| Clarinete em Si bemol (`clarinet`) | Sol, 5 | +2 / +1 | 50–94 / 50–96 | 71 | Pendente |
| Fagote (`bassoon`) | Fá e Dó na 4ª, 5 | 0 / 0 | 34–75 / 34–79 | 70 | Pendente |
| Saxofone soprano (`soprano-sax`) | Sol, 5 | +2 / +1 | 56–88 / 56–88 | 64 | Pendente |
| Saxofone alto (`alto`) | Sol, 5 | +9 / +5 | 49–81 / 49–81 | 65 | Pendente |
| Saxofone tenor (`tenor`) | Sol, 5 | +14 / +8 | 44–76 / 44–76 | 66 | Pendente |
| Saxofone barítono (`baritone-sax`) | Sol, 5 | +21 / +12 | 36–69 / 36–69 | 67 | Pendente |

### Metais de banda e orquestra

Conferir as convenções de leitura de bandas e orquestras para cada parte.

| Perfil e ID | Claves e linhas | Intervalo | Sugerida / absoluta | Programa ou mapa | Revisão |
| --- | --- | ---: | --- | --- | --- |
| Trompete em Si bemol (`trumpet`) | Sol, 5 | +2 / +1 | 52–82 / 52–86 | 56 | Pendente |
| Trompa em Fá (`horn`) | Sol e Fá, 5 | +7 / +4 | 35–77 / 34–81 | 60 | Pendente |
| Trombone tenor (`trombone`) | Fá e Dó na 4ª e Dó na 3ª, 5 | 0 / 0 | 40–72 / 34–77 | 57 | Pendente |
| Eufônio (`euphonium`) | Fá e Sol, 5 | 0 / 0 | 34–70 / 28–77 | 57 | Pendente |
| Tuba (`tuba`) | Fá, 5 | 0 / 0 | 28–58 / 22–65 | 58 | Pendente |

### Cordas de arco

Revisar claves, oitavas, harmônicos e alternância entre arco e pizzicato.

| Perfil e ID | Claves e linhas | Intervalo | Sugerida / absoluta | Programa ou mapa | Revisão |
| --- | --- | ---: | --- | --- | --- |
| Violino (`violin`) | Sol, 5 | 0 / 0 | 55–100 / 55–105 | 40 | Pendente |
| Viola de arco (`viola`) | Dó na 3ª e Sol, 5 | 0 / 0 | 48–88 / 48–93 | 41 | Pendente |
| Violoncelo (`cello`) | Fá e Dó na 4ª e Sol, 5 | 0 / 0 | 36–81 / 36–88 | 42 | Pendente |
| Contrabaixo acústico (`bass`) | Fá e Dó na 4ª e Sol, 5 | +12 / +7 | 28–67 / 24–74 | 43 | Pendente |

### Cordas populares e brasileiras

Conferir ordens duplas, afinações regionais, capotraste e posições possíveis.

| Perfil e ID | Claves e linhas | Intervalo | Sugerida / absoluta | Programa ou mapa | Revisão |
| --- | --- | ---: | --- | --- | --- |
| Violão de seis cordas (`guitar`) | Sol, 5 | +12 / +7 | 40–83 / 40–83 | 24 · cordas 64, 59, 55, 50, 45, 40 · 19 casas | Pendente |
| Violão de sete cordas (`guitar7`) | Sol, 5 | +12 / +7 | 36–83 / 36–83 | 24 · cordas 64, 59, 55, 50, 45, 40, 36 · 19 casas | Pendente |
| Violão tenor (`tenor-guitar`) | Sol, 5 | 0 / 0 | 48–88 / 48–88 | 24 · cordas 69, 62, 55, 48 · 19 casas | Pendente |
| Guitarra elétrica (`electric-guitar`) | Sol, 5 | +12 / +7 | 40–86 / 40–86 | 27 · cordas 64, 59, 55, 50, 45, 40 · 22 casas | Pendente |
| Baixo elétrico de quatro cordas (`bass4`) | Fá, 5 | +12 / +7 | 28–67 / 28–67 | 33 · cordas 43, 38, 33, 28 · 24 casas | Pendente |
| Baixo elétrico de cinco cordas (`bass5`) | Fá, 5 | +12 / +7 | 23–67 / 23–67 | 33 · cordas 43, 38, 33, 28, 23 · 24 casas | Pendente |
| Ukulele (`ukulele`) | Sol, 5 | 0 / 0 | 60–84 / 60–84 | 24 · cordas 69, 64, 60, 67 · 15 casas | Pendente |
| Cavaquinho (`cavaquinho`) | Sol, 5 | 0 / 0 | 62–88 / 62–88 | 24 · cordas 74, 71, 67, 62 · 14 casas | Pendente |
| Bandolim (`bandolim`) | Sol, 5 | 0 / 0 | 55–95 / 55–95 | 25 · cordas 76, 69, 62, 55 · 19 casas | Pendente |
| Viola caipira (`viola-caipira`) | Sol, 5 | +12 / +7 | 47–83 / 47–83 | 25 · cordas 64, 59, 56, 52, 47 · 19 casas | Pendente |

### Bateria

Testar chimbal aberto e fechado, aros, pedais e mapas de entrada MIDI.

| Perfil e ID | Claves e linhas | Intervalo | Sugerida / absoluta | Programa ou mapa | Revisão |
| --- | --- | ---: | --- | --- | --- |
| Bateria acústica (`kit`) | Percussão, 5 | 0 / 0 | 36–51 / 36–51 | Bumbo 36, Chimbal de pedal 44, Surdo 41, Tom grave 45, Caixa 38, Aro da caixa 37, Tom agudo 50, Prato de condução 51, Chimbal fechado 42, Chimbal aberto 46, Prato de ataque 49 | Pendente |
| Bateria eletrônica (`electronic-kit`) | Percussão, 5 | 0 / 0 | 35–51 / 35–51 | Bumbo 35, Chimbal de pedal 44, Surdo 41, Tom grave 45, Caixa 40, Aro da caixa 37, Tom agudo 50, Prato de condução 51, Chimbal fechado 42, Chimbal aberto 46, Prato de ataque 49 | Pendente |

### Percussão brasileira

Validar golpes, abafamentos e convenções de escrita com percussionistas brasileiros.

| Perfil e ID | Claves e linhas | Intervalo | Sugerida / absoluta | Programa ou mapa | Revisão |
| --- | --- | ---: | --- | --- | --- |
| Pandeiro (`pandeiro`) | Percussão, 1 | 0 / 0 | 54–64 / 54–64 | Polegar 64, Tapa 62, Platinelas 54 | Pendente |
| Surdo (`surdo`) | Percussão, 1 | 0 / 0 | 37–43 / 37–43 | Aberto 41, Abafado 43, Aro 37 | Pendente |
| Tamborim (`tamborim`) | Percussão, 1 | 0 / 0 | 62–65 / 62–65 | Centro 65, Abafado 62 | Pendente |
| Repinique (`repinique`) | Percussão, 1 | 0 / 0 | 37–63 / 37–63 | Centro 50, Aro 37, Mão 63 | Pendente |
| Zabumba (`zabumba`) | Percussão, 1 | 0 / 0 | 36–37 / 36–37 | Maceta 36, Bacalhau 37 | Pendente |
| Triângulo (`triangle`) | Percussão, 1 | 0 / 0 | 80–81 / 80–81 | Aberto 81, Abafado 80 | Pendente |
| Agogô (`agogo`) | Percussão, 1 | 0 / 0 | 67–68 / 67–68 | Campana grave 68, Campana aguda 67 | Pendente |
| Ganzá (`ganza`) | Percussão, 1 | 0 / 0 | 69–70 / 69–70 | Ida 70, Volta 69 | Pendente |
| Cuíca (`cuica`) | Percussão, 1 | 0 / 0 | 78–79 / 78–79 | Aberta 79, Abafada 78 | Pendente |
| Reco-reco (`reco-reco`) | Percussão, 1 | 0 / 0 | 73–74 / 73–74 | Raspado longo 74, Raspado curto 73 | Pendente |
| Tantã (`tanta`) | Percussão, 1 | 0 / 0 | 41–62 / 41–62 | Grave 41, Tapa 62 | Pendente |
| Atabaque (`atabaque`) | Percussão, 1 | 0 / 0 | 62–64 / 62–64 | Aberto 64, Tapa 62, Borda 63 | Pendente |

### Percussão de banda e orquestra

Checar baquetas, rulos, abafamentos e distinção entre pratos.

| Perfil e ID | Claves e linhas | Intervalo | Sugerida / absoluta | Programa ou mapa | Revisão |
| --- | --- | ---: | --- | --- | --- |
| Caixa-clara (`snare`) | Percussão, 1 | 0 / 0 | 37–38 / 37–38 | Centro 38, Aro 37 | Pendente |
| Bumbo sinfônico (`bass-drum`) | Percussão, 1 | 0 / 0 | 35–36 / 35–36 | Aberto 35, Abafado 36 | Pendente |
| Pratos de choque (`cymbals`) | Percussão, 1 | 0 / 0 | 49–57 / 49–57 | Choque 49, Abafado 57 | Pendente |
| Prato suspenso (`suspended-cymbal`) | Percussão, 1 | 0 / 0 | 53–57 / 53–57 | Borda 57, Cúpula 53 | Pendente |

### Percussão de altura definida

Checar oitavas, afinação dos tímpanos e pedal do vibrafone.

| Perfil e ID | Claves e linhas | Intervalo | Sugerida / absoluta | Programa ou mapa | Revisão |
| --- | --- | ---: | --- | --- | --- |
| Tímpanos (`timpani`) | Fá, 5 | 0 / 0 | 38–57 / 38–57 | 47 | Pendente |
| Xilofone (`xylophone`) | Sol, 5 | -12 / -7 | 65–108 / 65–108 | 13 | Pendente |
| Marimba (`marimba`) | Sol e Fá, 5 · dupla | 0 / 0 | 36–96 / 36–96 | 12 | Pendente |
| Vibrafone (`vibraphone`) | Sol, 5 | 0 / 0 | 53–89 / 53–89 | 11 | Pendente |
| Glockenspiel (`glockenspiel`) | Sol, 5 | -24 / -14 | 79–108 / 79–108 | 9 | Pendente |

### Síntese e produção musical

Distinguir nome da parte, timbre sintetizado e programa MIDI de substituição.

| Perfil e ID | Claves e linhas | Intervalo | Sugerida / absoluta | Programa ou mapa | Revisão |
| --- | --- | ---: | --- | --- | --- |
| Sintetizador solista (`synth-lead`) | Sol, 5 | 0 / 0 | 36–96 / 0–127 | 80 | Pendente |
| Baixo sintetizado (`synth-bass`) | Fá, 5 | 0 / 0 | 24–64 / 0–127 | 38 | Pendente |
| Sintetizador de ambiência (`synth-pad`) | Sol, 5 | 0 / 0 | 36–96 / 0–127 | 89 | Pendente |
