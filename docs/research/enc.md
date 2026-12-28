# SM-44 · Migração de acervos do Encore

**Decisão em 28/12/2026 — leitura direta desativada.** A pessoa conserva o original e exporta uma cópia MusicXML ou MXL no ambiente de origem quando essa opção existe. A importação do SolanoMusic cria uma obra distinta após a conferência. Se houver apenas MIDI, informar antes da criação que o arquivo não certifica a presença de letra, articulação, grafia ou diagramação.

## Recorte por versão

| Fonte | Exemplos particulares autorizados com referência | Cobertura verificada | Destino |
|---|---:|---|---|
| Encore 5.3, versão a confirmar no aplicativo de origem | 0 de 20 | Nenhuma conversão real | Pesquisa |
| Demais versões identificadas | 0 por versão | Sem extrapolar a partir de 5.3 | Pesquisa |
| Versão desconhecida | 0 | Indeterminada | Orientação de migração |

O [Enc2MusicXML 0.7](https://github.com/lvinken/Enc2MusicXML/tree/9a67f256fe73a5a167d38392e0c652cf5bc62910) é um candidato externo sob GPL v3 ou posterior. A documentação indica suporte parcial à escrita de MusicXML, sem letras, sem quiálteras aninhadas e com omissão de certas articulações. A licença de Qt e a forma de integração também exigiriam análise. O código e o executável não fazem parte da aplicação.

## Controles e comunicação ao músico

| Controle | Conferência por pauta | Sinalização se a origem não puder ser comprovada |
|---|---|---|
| Melodia curta com pausa e uma voz | Compassos, ataques, alturas reais, durações e início de cada evento | Revisar com o PDF ou a contagem do autor |
| Coro com duas estrofes | Sílabas, hífens, melismas, voz e nota de ancoragem | Letra não verificável |
| Acento regular e articulação específica | Símbolo e alvo de cada sinal | Conferir articulações |
| Subdivisão dentro de outra | Razão de cada grupo e início do compasso seguinte | Quiáltera aninhada fora da cobertura |
| Conjunto e obra longa | Mudanças de clave e tonalidade, vozes, cifras, transposição, repetições e percussão | Apontar parte e compasso afetados |

## Evidência produzida e protocolo para o acervo

[O teste do comparador](../../tools/qa/legacy.test.ts) retira letra e acento de uma cópia sintética sem alterar o total de notas. A divergência é localizada na parte 1, pauta 1, compasso 1. O relatório não inclui a letra. [Execução de controle](https://github.com/dellanio/solanomusic/actions/runs/52235054781) com três testes do comparador aprovados. O mesmo fluxo de CI registrou falhas independentes de TAB. O experimento não usou arquivos de terceiros.

1. Obter autorização e referência manual ou PDF. Registrar pseudônimo do caso, versão de origem, sistema e revisão do conversor. Nunca colocar o acervo no GitHub.
2. Guardar o original somente para leitura em local privado. Usar uma área temporária isolada, sem saída de rede, com cotas de memória, CPU, duração e tamanho expandido. Não executar conversores sobre arquivos de origem desconhecida no servidor web.
3. Quando houver duas exportações autorizadas, comparar os dados representáveis em processo isolado com `npx --no-install tsx tools/qa/compare-legacy.ts referencia.musicxml candidata.mxl`. Código de saída 0 indica igualdade no subconjunto observado, 1 indica divergência ou alerta, 2 indica entrada indisponível ou inválida. Elementos descartados pelos dois leitores exigem conferência externa.
4. Descartar as cópias temporárias e publicar apenas contagens e localização dos problemas. Repetir em 20 ou mais exemplos distintos da **mesma versão**, cobrindo todos os controles. Critérios mínimos de 100% de equivalência de compassos, ataques, alturas, durações e vozes, zero perdas silenciosas e revisão humana. O comparador nunca ativa suporte sozinho.

A [matriz de Finale](musx.md) tem avaliação independente. A ausência de acervo bloqueia a promessa de leitura direta. A via de intercâmbio P0 continua sendo MusicXML/MXL.
