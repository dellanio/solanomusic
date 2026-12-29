# SM-14 e SM-57 · Corrigir uma busca sem apagar a nota

**29 de dezembro de 2026 · [PR #68](https://github.com/dellanio/solanomusic/pull/68)** · [Falha de edição](https://github.com/dellanio/solanomusic/commit/e756097b38b075b1824102e9c77236aa084e1e55) · [Teclado](https://github.com/dellanio/solanomusic/commit/77b575dd00d52598e0eb8dd450f53021a54bd9aa) · [Apresentação](https://github.com/dellanio/solanomusic/commit/ecd9b6abbaec7cd7824da53184365038e538a84b) · [Retorno do foco](https://github.com/dellanio/solanomusic/commit/fc51a376eccf9818dcfb79956d21f8f775841068)

## Proteção da partitura

Selecione uma nota, abra a busca com Ctrl + K, escreva “adagio” e pressione ↓. Antes da correção, Delete ou Backspace com o foco no resultado chegava à pauta. A nota de teste de altura MIDI 65 virava pausa e a revisão mudava. A correção devolve o foco ao campo e mantém o termo. A tecla seguinte funciona dentro do campo. Esc sai da pesquisa e permite apagar a nota com Delete.

Uma [segunda reprodução](https://github.com/dellanio/solanomusic/commit/9013ddb7fd01cd281d4e5febf8e1d00342e05c5f) encontrou outro caminho de edição involuntária. Após escrever “ad” e focar um resultado, Shift + A acrescentava a altura MIDI 69 ao evento selecionado. A tecla G na estrela abria uma prévia de altura. A [correção da digitação](https://github.com/dellanio/solanomusic/commit/546f91c325921236650efac21185c59f8fe67b3a) permite terminar “adAgio” a partir dessas duas posições, preservando inclusive a revisão. O teste também confirma que Espaço continua alternando o favorito.

| Tecla na busca | Efeito esperado |
| --- | --- |
| ↓ no campo | Focar o primeiro comando |
| ↑ ou ↓ na lista | Avançar ou voltar na mesma coluna. Subir da primeira linha retorna ao campo |
| → sobre o comando | Focar a estrela daquela linha |
| ← sobre a estrela | Focar o comando daquela linha |
| Letras e números no comando ou na estrela | Acrescentar ao termo e focar o campo de pesquisa |
| Alt + Enter no comando | Alternar o favorito sem escrever na pauta |
| Delete ou Backspace fora do campo, dentro da paleta em busca | Retomar a pesquisa sem mudar a partitura ou o termo. Fechar o menu de posição se estiver aberto |

A conferência anterior encontrou o campo sob o menu de posição em 360 e 1440 px. O novo teste verifica o elemento ativo e se o centro dele está descoberto. Também confirma que Backspace dentro do campo altera “adagio” para “adagi”.

## Resultados e contraste

Na reprodução inicial, 13 comandos repetiam o próprio nome no espaço do símbolo e oito prévias de texto quebravam em mais de uma linha. Agora a lista omite só a prévia redundante. “al Coda” continua aparecendo ao lado de “Ir para a coda”. A grade das abas mantém seus símbolos originais.

Em 568 × 320 px com **Mais espaço para a pauta**, a lista dispunha de 53 px de altura. O foco de “Adagio” ultrapassava a borda em 7 px, inclusive em Favoritos. Após a correção, a linha e o contorno couberam na área visível. A geometria da área de trabalho permaneceu igual antes e depois da abertura da busca.

A [suíte de navegador](../../tests/web/busca-legivel.browser.test.ts) verifica a ordem e a presença do catálogo completo em 1440, 1024, 768, 360, 512 e 480 px. A conferência das cores computadas compara os textos de resultado, escopos, atalhos e glifos de texto com os fundos sólidos da lista. As combinações medidas passaram do mínimo de 4,5 para 1. Uma contraprova local temporária com texto cinza `#EEEEEE` sobre branco falhou com 1,16 para 1, conforme esperado.

[Computador](telas/busca-legivel-1440.png) · [Celular](telas/busca-legivel-360.png) · [Bandeja compacta](telas/busca-compacta-568.png)

## Reprodução

```sh
npm run build
node_modules/.bin/vitest run tests/web/busca-legivel.browser.test.ts
```

As sete verificações usam Chromium com projetos de demonstração, teclado e dimensões de tela controladas. Ainda faltam leitores de tela e dispositivos físicos. A medição de cores não cobre todos os ícones vetoriais, sobreposições, contornos ou estados de toda a interface. O relatório de acessibilidade do axe permanece independente.
