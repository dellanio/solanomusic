# SM-12 e SM-57 · Escrever um dueto pelo celular e pelo teclado

[Revisão da bandeja](https://github.com/dellanio/solanomusic/commit/d0798c921f4f8fe077f46edd9f7211fb6b55db60) · [PR #56](https://github.com/dellanio/solanomusic/pull/56) · [Teste de navegador](../../tests/web/palette-viewport.browser.test.ts)

Em uma grade com flauta e clarinete em Si bemol, a primeira linha de figuras ficava cortada no celular. Em 360 × 800 px, as nove durações agora ficam inteiras sem rolagem inicial. Os dois botões de entrada ocupam a coluna esquerda. A estrela e o nome da ferramenta compartilham a linha de ações. A primeira pauta e a do clarinete continuam à vista.

| Antes em 360 × 800 | Depois em 360 × 800 |
| --- | --- |
| ![As figuras somem no limite da bandeja](telas/bandeja-dueto-antes-360.png) | ![Notas e pausas ao lado de nove figuras inteiras](telas/bandeja-dueto-360.png) |

Outras capturas da grade de ensaio em [768 px](telas/bandeja-dueto-768.png), [1024 px](telas/bandeja-dueto-1024.png) e [1440 px](telas/bandeja-dueto-1440.png). Todos os projetos das capturas são sintéticos.

## Reprodução e verificações

1. Abrir a grade de duas partes em 360 × 800. Conferir oito abas e tocar em Pausas e Colcheia. O teste mede alvos de pelo menos 44 px nos dois eixos, verifica o centro com `elementFromPoint` e confere que não há rolagem horizontal. Em 320 × 720 e 360 × 680 exige a primeira linha de cinco figuras. Em 360 × 800 e 390 × 844 exige todas as nove.
2. Em Posição da paleta, escolher Mais espaço para a pauta. Antes, as duas opções deixavam 346 px para a área de trabalho na grade. Depois, a área passa de 346 para 386 px em 360 × 800. Voltar ao tamanho original preserva a colcheia e o modo de pausa.
3. Focar a colcheia e acionar a estrela. Alternar entre 1440, 768, 1024, 360 e 1440 px. O mesmo botão mantém o foco e o estado marcado.
4. Com o foco na colcheia, pressionar Alt + Enter. O favorito muda sem trocar a duração ativa. Abrir Favoritos com Alt + 8 e remover o item pelo mesmo atalho. Ao esvaziar a lista, o foco volta à aba. A região de estado identifica a ação e o símbolo. O teste compara o projeto antes e depois.
5. Executar `npm run check`, `npm run build`, os testes de navegador e as provas de diagramação e referência. No ambiente local com fontes do codificador, passaram 1.163 testes de unidade e integração, com cinco ignorados. Passaram também 39 testes de navegador em 11 arquivos, um de diagramação e um de referência.

As falhas foram reproduzidas antes dos ajustes de layout e teclado. A revisão independente repetiu o percurso em Chromium, incluindo a busca. Ainda falta validar leitores de tela, teclado virtual e orientação no aparelho físico. A revisão seguinte cobre a rotação para a horizontal.

## Escrita em paisagem

No [PR #58](https://github.com/dellanio/solanomusic/pull/58), a [revisão 212f8ecc](https://github.com/dellanio/solanomusic/commit/212f8ecc32a1e53bf840de4b734c12d5ff797302) mantém o mesmo botão de favorito na linha de ações. A lupa, o menu de posição e o fechamento continuam ao lado. A aba de favoritos e a busca usam suas próprias estrelas.

**Antes em 800 × 360 px** • Faltava a estrela ao girar. Só a primeira linha de durações aparecia por inteiro.

![Bandeja anterior em paisagem](telas/giro-escrita-antes-800.png)

**Depois em 800 × 360 px** • A pauta permanece visível acima das nove durações e dos cinco acidentes. O compasso, tempo e voz continuam disponíveis no canto inferior esquerdo.

![Estrela e duas linhas de símbolos em paisagem](telas/giro-escrita-800.png)

O [ensaio de rotação](../../tests/web/acesso-rotacao.browser.test.ts) conferiu o cursor e os alvos em [11 tamanhos de janela](medicoes/giro-escrita.json) com Chromium. Compare [360 × 800](telas/giro-escrita-360.png), [512 × 384](telas/giro-escrita-512.png) e [1024 × 768](telas/giro-escrita-1024.png). O cursor fica à vista, o menor alvo medido tem 44 px e a janela inteira não exige rolagem horizontal. A bandeja permite rolagem própria em telas estreitas.

O [teste da paleta](../../tests/web/palette-viewport.browser.test.ts) reproduziu a perda de foco da estrela na mudança para 800 × 360 e o corte de 11 px da primeira linha em 568 × 320. Depois da mudança, verificou os dois modos de entrada e as nove durações sem rolagem inicial em 568, 640, 720 e 800 px. Também conferiu a última figura na bandeja curta em 800 e 568 px e a busca por “fermata” ao alternar entre 568 × 320 e 360 × 800. Ao fechar a busca, a duração escolhida continuava selecionada e o projeto permaneceu intacto.

A revisão local passou em 1.168 testes com cinco ignorados, 41 testes de navegador relacionados, diagramação e referência. A execução usou as fontes verificadas do codificador. O teste em aparelho real com o teclado virtual aberto e leitor de tela ainda está pendente.

## SM-58 · Referência de desempenho anterior à mudança

Os registros abaixo pertencem à [base do PR #55](https://github.com/dellanio/solanomusic/commit/83f45fb76c303ea0eea79e78509765d86c1171c7). Decorrem de ensaios distintos sobre uma obra de 12 pautas, 120 compassos e 10 mil eventos, com 30 primeiros acessos e 30 recargas em cada largura por ambiente. A métrica é o p95 da confirmação até a nota visível. Os arquivos locais identificam o HTML medido por SHA-256.

| Largura e registros locais | Primeiro acesso local | Recarga local | Primeiro acesso no Actions | Recarga no Actions |
| --- | ---: | ---: | ---: | ---: |
| [360 px](medicoes/pauta-local-83f45fb7/performance-360.json) | 71,5 ms | 62,2 ms | [40,8 ms](https://github.com/dellanio/solanomusic/actions/runs/52545770697/job/162574958266) | 46,7 ms |
| [1440 px](medicoes/pauta-local-83f45fb7/performance-1440.json) | 115,1 ms | 117,7 ms | [49,2 ms](https://github.com/dellanio/solanomusic/actions/runs/52545770697/job/162574958271) | 54,8 ms |

Em 1440 px, 3 dos 30 primeiros acessos e 4 das 30 recargas locais ultrapassaram 100 ms. As séries do Actions atenderam às metas de laboratório. Os dois ambientes usam navegadores automatizados. A homologação em notebook e telefone físicos continua pendente.
