# SM-24, SM-26 e SM-57 · Consulta da biblioteca de visitante

**29 de dezembro de 2026** · [PR #63](https://github.com/dellanio/solanomusic/pull/63) sobre o [PR #62](https://github.com/dellanio/solanomusic/pull/62). A numeração dos PRs é independente das tarefas do plano.

## O que mudou

1. **Abrir e continuar** · [e2830f4d](https://github.com/dellanio/solanomusic/commit/e2830f4d3fe4b003184e6826e4c2ac32bec73747). Ao clicar em uma obra, a biblioteca verifica a revisão e só grava a chave de seleção se ela mudar. A outra aba pode continuar editando a partitura. Se a troca da seleção falhar por falta de espaço, ambas as obras e a seleção anterior permanecem no navegador.
2. **Conferir a ficha** · [7e8f6293](https://github.com/dellanio/solanomusic/commit/7e8f629342c72c253060ee20b76d57e3d5ad6fb4). Título, revisão e data iguais não garantem conteúdo igual. As ações conferem o texto armazenado contra a consulta que originou a ficha. O catálogo associa esses dados em memória e remove do cache as obras ausentes na próxima consulta. Nenhuma cópia adicional fica no armazenamento local. O teste de cartão compacto continua sem descomprimir a obra para obter a miniatura.
3. **Mostrar o conflito** · [845d8ccb](https://github.com/dellanio/solanomusic/commit/845d8ccb5eec156e1f5d6aec1e19d98aa0d416d3). A biblioteca atualiza as fichas, fecha a confirmação obsoleta e leva o foco ao aviso. A ação recusada não é repetida. No modo visitante, “Continuar” corresponde à obra aberta quando ela está no catálogo. Se estiver fora dele, o rótulo permanece na mais recente. A ordem da lista continua sendo a última edição.

## Verificação local

| Caso | Antes | Depois |
| --- | --- | --- |
| Abrir A depois de criar B em outra aba | O texto armazenado de A mudou sem edição | A permaneceu idêntica. Recarregar retomou A. A edição seguinte na primeira aba usou o ID original e notificou a segunda. |
| Clicar em abrir, renomear, excluir ou organizar após a troca da obra com mesmo título, horário e revisão | As quatro ações aceitaram a ficha antiga | As quatro foram recusadas. A nova consulta mostrou a autoria atual. |
| Restaurar ou descartar com confirmação anterior à troca | As duas ações foram aceitas | As duas foram recusadas e os marcos e as partituras permaneceram intactos. |
| Reabrir a biblioteca após consultar a obra mais antiga | A primeira correção deixou “Continuar” em B | O teste encontrou “Continuar” em A. |
| Confirmar pela tecla Enter na ficha de outra obra já alterada | O alerta ficou fora da área visível nas duas larguras | O foco e os dois extremos do alerta ficaram à vista. Sumiram a ficha antiga e a confirmação. A lixeira ficou intacta. |

Capturas do Chromium em [360 px](telas/consulta-360.png) e [1440 px](telas/consulta-1440.png). Na reprodução por clique, o topo do aviso passou de −337 para 193 px e de −339,4 para 207,6 px, respectivamente. As duas obras de teste permaneceram salvas.

```sh
npm run build
node_modules/.bin/vitest run tests/web/library-local.test.ts tests/web/history-recovery.test.ts tests/web/guest-conflict.browser.test.ts tests/web/guest-recovery.browser.test.ts
```

## Limites

As verificações cobrem alterações já disponíveis na última leitura e ações vinculadas à ficha exibida. O armazenamento local não oferece uma operação única para comparar e gravar. A [restrição de concorrência](revisao-local.md) permanece. Estas provas não validam descarte por prazo diante de adulteração dos dados, Google Drive, leitores de tela nem dispositivos físicos. Os resultados da suíte completa ficam no [PR #63](https://github.com/dellanio/solanomusic/pull/63).
