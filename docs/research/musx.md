# SM-45 · Acervos do Finale

**Decisão em 28/12/2026 — leitura direta de .musx desativada.** O percurso disponível no P0 começa com MusicXML ou MXL exportado pelo titular. O arquivo .mus antigo tem outro formato e fica fora deste estudo.

## Referências e recorte

Foram examinadas as descrições de [Denigma](https://github.com/openmusx/denigma/tree/38230faed0f64e4727daa10aeb0eb99d4115c867) e [musxdom](https://github.com/openmusx/musxdom/tree/ab1f77e83ffcd698827de51a5968cb0bddd7a500). Ambos indicam licença MIT. O primeiro descreve uma saída MusicXML e relatórios de lacunas. O segundo modela os dados de notação do EnigmaXML. O SolanoMusic não embarca esses projetos. Confirmar termos dos componentes exatos antes de qualquer distribuição.

| Formato e versão de origem | Referência do titular | Amostra apta | Decisão |
|---|---|---:|---|
| .musx de versão identificada, uma série independente por versão | MusicXML e PDF ou contagem manual | 0 de 20 por versão | Sem promessa de leitura |
| .musx sem versão confirmada | Ausente | 0 | Manter somente orientação |
| .mus | Fora da amostragem | 0 | Sem leitura |

## Controle de limite

A [prova automatizada](../../tools/qa/legacy.test.ts) usa duas representações sintéticas de 207 compassos. Uma cópia mantém 207 notas na segunda parte mesmo com três divergências. O leitor localiza exatamente os três compassos, demonstrando por que o total de notas sozinho é insuficiente.

| Posição na parte 2, pauta 1 | Alteração introduzida | Resultado esperado e obtido |
|---|---|---|
| 200 | Uma alteração de altura | Divergência de evento |
| 201 | Outra voz, outro ataque | Máximo de duas vozes em vez de uma |
| Último, 207 | Pausa no lugar do ataque final | Divergência na barra final |

[CI do comparador](https://github.com/dellanio/solanomusic/actions/runs/52235054781) com três testes específicos aprovados. Outras suítes dessa execução tiveram falhas de TAB. **Nenhum arquivo .musx foi convertido ou homologado.**

## Prova necessária por versão

Usar o [protocolo de isolamento e preservação](enc.md#evidência-produzida-e-protocolo-para-o-acervo) e, com autorização, comparar uma exportação do titular com a saída independente sob avaliação. Conferir relatórios do conversor, página de referência e contagens por parte, pauta e voz. Inspecionar todas as barras, com atenção a 200, 201 e à última. Incluir arquivos curtos e longos, cifras, coro, letras, transposição, percussão, repetições e vozes. Não inferir ausência na origem a partir de um XML sem determinado elemento.

A função `assessVersion` em [legacy.ts](../../tools/qa/legacy.ts) exige casos distintos, autorização, referência, igualdade, revisão e cobertura antes da revisão de liberação. Mesmo com 20 ou mais casos, qualquer perda silenciosa ou divergência em compassos, ataques, alturas, durações e vozes bloqueia a combinação. Uma versão nova reabre o ensaio. O código de decisão nunca ativa um leitor por conta própria.
