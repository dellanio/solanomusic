# I08 · Ler o mesmo MIDI em duas estações de áudio

O ensaio abre o SMF com dois aplicativos reais no Ubuntu 24.04 e pede que cada um grave o próprio projeto. A leitura de `controle.mmp` e `controle.rg` confere o que ficou salvo. A execução não requer placa de som, banco de instrumentos, conta de usuário externa ou repertório de terceiros. Ela não mede reprodução acústica, latência, síntese, escuta humana ou compatibilidade com outras versões.

## Como reproduzir

Use uma cópia limpa da revisão com Node 24, Docker para Linux e um usuário comum com acesso ao Docker. Na raiz do repositório, gere as duas vistas da amostra sintética e execute a inspeção.

```sh
npm ci --ignore-scripts --engine-strict --no-audit --no-fund
npx --no-install tsx tools/qa/midi.ts
bash tools/qa/estacoes/verificar.sh
```

O diretório `build/qa/estacoes` precisa estar livre antes de começar. Para repetir, preserve a execução anterior em outro diretório. Os testes de contrato rodam com `npx --no-install vitest run tests/workers/midi/estacoes.test.ts` e exigem só Python 3 com biblioteca padrão além das dependências do repositório.

No Actions o título do commit deve conter `[validar-estacoes]`. O job tem limite de dez minutos. A instalação da imagem pode consumir até cinco. O contêiner recebe até 130 segundos, dois núcleos, 2 GiB de memória e uma tela Xvfb. O contêiner recebe o diretório vazio de saída e acesso de leitura ao arquivo `ensaio.mid`. A construção obtém os pacotes do Ubuntu. A execução ocorre sem rede, com diretório pessoal efêmero e sem credenciais. O artefato `estacoes-de-audio` guarda o MIDI, os arquivos de projeto e o diagnóstico durante 14 dias.

## Como conferir o resultado

1. `midi.ts` exporta o controle na vista de escrita e na de concerto. O script recusa vistas com bytes distintos. Mido lê a referência diretamente do SMF tipo 1 a 960 pulsos por semínima. Além da pista de regência, as seis partes contêm 35 pares de ataque e liberação. A bateria usa seis ataques da chave 38 no canal 10. Os cinco pontos de andamento e a troca de 4/4 para 3/4 cobrem a repetição. A verificação independente por Mido e JDK em `tools/qa/midi.py` também cobre dinâmica e programas.
2. O [LMMS](https://manpages.ubuntu.com/manpages/noble/man1/lmms.1.html) recebe o arquivo via `--import`, com drivers de áudio e MIDI inativos. A automação fecha o aviso de SoundFont e solicita um projeto sem compressão. Se for preciso usar a cópia de recuperação criada na mesma sessão, `savedAs` a identifica. O leitor soma posição do padrão e da nota, converte de 48 para 960 pulsos e soma 12 à chave do LMMS. As curvas de andamento e fórmula são vinculadas pelos identificadores dos parâmetros do cabeçalho. O canal de entrada do teclado da estação não representa o canal de origem do SMF.
3. O [Rosegarden](https://packages.ubuntu.com/noble/rosegarden) recebe o arquivo na linha de comando sem o sequenciador de áudio. O processo grava o projeto pela opção de salvar como. O leitor descompacta o XML e combina pista, instrumento, posição do segmento, instante absoluto, deslocamentos e durações. Após um acorde, o relógio avança pela menor duração positiva. O canal registrado no instrumento corresponde à configuração salva do projeto.
4. `estacoes.json` registra as versões dos pacotes, os resumos SHA-256, os nomes, as notas, os andamentos em microssegundos por semínima e as fórmulas. Cada nota informa início, fim, altura MIDI, nome da pista e canal de 1 a 16 ou `null`. A comparação conta repetições de eventos idênticos. Em `differences`, `missing` indica itens da fonte ausentes no projeto e `extra` informa os exclusivos da estação. Uma alteração do nome afeta o vínculo por pista, sem confundir a análise de altura e tempo. O fim de uma nota vem da duração salva no projeto. Nenhum leitor infere a nota a partir do que o controle esperava.

O job falha se faltar um projeto válido com notas. Uma execução que consegue gravar ambos ainda pode mostrar diferenças (`changed`) ou campos não verificáveis (`unknown`). A leitura de cada um desses campos é necessária para avaliar a fidelidade de I08. As versões e o resultado ficam documentados por execução abaixo.

## Observações da execução

A [execução 52287756935](https://github.com/dellanio/solanomusic/actions/runs/52287756935/job/161703424627) gerou o [registro de comparação](resultado.json) a partir de um SMF com SHA-256 `415a128dea13febcde073b971a89ab6536eff34ad68cdfc5c5dae1c88a17497d`. Os projetos completos foram arquivados pelo job. A documentação conserva os dados extraídos sem incluir os executáveis ou projetos das estações no repositório.

| Verificação | MIDI da amostra | LMMS 1.2.2+dfsg1-6build7 | Rosegarden 1:22.12.1-2build3 |
|---|---|---|---|
| Pistas com notas | 6 | 7, com duas chamadas Piano | 7, com duas chamadas Piano |
| Ataques com altura e pulso corretos | 35 | 35 | 35 |
| Pares de início e fim com altura correta | 35 | 35 | 35 |
| Andamentos em microssegundos por semínima | 5 | 5 iguais | 5 iguais |
| Fórmulas de compasso | 2 | 2 iguais | 2 iguais |
| Percussão | 6 golpes de chave 38 no canal 10 | 6 golpes, banco 128, canal de origem indisponível | 6 golpes no canal 10, marcado para percussão |

As duas estações distribuíram o piano em duas pistas com o mesmo nome, uma com seis notas e outra com uma. Ao reunir as duas pelo nome, as 35 notas aparecem no instrumento esperado e nos pulsos exatos. O XML do LMMS contém o valor fixo de programa 72 no clarinete. O SMF pede o 71 inicialmente e o 72 no pulso 15.360. O [importador do LMMS 1.2.2](https://github.com/LMMS/lmms/blob/v1.2.2/plugins/MidiImport/MidiImport.cpp#L462-L470) atribui o programa ao instrumento, sem criar uma curva temporal para essa mudança. Essa diferença impede assegurar o mesmo timbre ao longo de todo o trecho.

O Rosegarden solicitou a codificação dos nomes na importação. A [primeira rodada](https://github.com/dellanio/solanomusic/actions/runs/52286928487/job/161700611135) interrompeu a prova nesse diálogo e comprovou a necessidade de ajustar a raiz XML do LMMS. Na [rodada seguinte](https://github.com/dellanio/solanomusic/actions/runs/52287298855/job/161701886039) o LMMS já gravava o projeto legível. A seleção de UTF-8 preserva os caracteres de bemol em “Clarinete em Si♭” e “Sax alto em Mi♭”. No projeto salvo, as 35 notas coincidem com as da referência também por canal. O piano usa os canais 4 e 5. A análise do Rosegarden não avaliou mudanças de programa.
