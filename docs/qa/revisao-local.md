# SM-26 e SM-27 · Gravação antes do aviso de outra aba

**29 de dezembro de 2026** · [PR #62](https://github.com/dellanio/solanomusic/pull/62) sobre o #61. Complemento à [recuperação da edição pendente](edicao-pendente.md).

## Risco observado

Duas abas de visitante abriram a mesma obra. O aviso de alteração da segunda não chegou à primeira antes da gravação. O caminho anterior permitia substituir a segunda edição ou recriar, no identificador anterior, a partitura removida. A [primeira execução](https://github.com/dellanio/solanomusic/actions/runs/52564180388) contém os testes anteriores à correção.

Uma reprodução isolada com as funções de gravação e um armazenamento em memória manteve o mesmo horário e número de revisão. A versão anterior substituiu o conteúdo concorrente e recriou a chave removida. A versão corrigida recusou as duas escritas, permitiu repetir após uma falha de cota e preservou a edição alheia que chegou durante a compressão. Esse ensaio isolado não mede o desempenho do navegador.

## Comportamento

A [correção](https://github.com/dellanio/solanomusic/commit/841b850d088ec4390aa7aa6bc1970140bb4cca08) associa a cada leitura independente o último texto confirmado. Consultar a biblioteca ou abrir a mesma partitura em outra aba não atualiza essa referência. O editor a compartilha entre as edições da mesma sessão, incluindo desfazer e refazer. A informação fica em memória, fora do arquivo musical e sem duplicar os dados no armazenamento do navegador.

- Antes de gravar, o editor verifica a lixeira e compara o conteúdo da chave com a versão carregada. A verificação é repetida a cada tentativa de compactação.
- Se a alteração for detectada durante a gravação, o editor cria uma cópia com outro identificador e tenta salvá-la. Uma falha deixa a cópia pendente para recuperação na biblioteca. Desfazer não pode voltar à chave da outra aba.
- Se a alteração for detectada na biblioteca, a edição local é separada antes de prosseguir com a ação. Um pedido de exclusão antigo precisa ser revisto.
- A gravação dos marcos verifica a base musical antes de substituir os registros. Uma recusa preserva os dez marcos anteriores.

## Desfazer como primeira ação

Na revisão intermediária, um primeiro comando de desfazer ainda podia apagar o histórico de refazer. Uma prova isolada das funções de edição com duas posições encontrou zero entradas disponíveis para refazer. A [correção do histórico](https://github.com/dellanio/solanomusic/commit/e2c1c0855035b269630a180e58133a1e1ed7a57e) remapeia as duas pilhas para a nova obra. A mesma sequência preservou a entrada e voltou à edição correta, com o identificador da cópia e o cursor correspondente. O histórico continua em memória enquanto a obra está aberta.

A [medição intermediária](https://github.com/dellanio/solanomusic/actions/runs/52566425159) tem 30 pares por largura e não inclui o remapeamento posterior. O p95 da nota na abertura e na recarga foi de 52,7 e 63,0 ms em 1440 px, e de 42,2 e 47,7 ms em 360 px. São telas emuladas no Actions. Os resultados da ponta ficam no PR.

## Provas e limites

Os [testes de armazenamento](../../tests/web/library-local.test.ts) cobrem JSON, compactação com e sem miniatura, nova chave, exclusão, leitura do catálogo, histórico cheio e nova tentativa após erro de cota. Os [testes no Chromium](../../tests/web/guest-conflict.browser.test.ts) usam duas páginas na mesma origem e impedem a entrega do aviso em uma delas. As gravações permanecem reais. O resultado da revisão integrada fica no [PR #62](https://github.com/dellanio/solanomusic/pull/62).

### Comparação no Chromium

Na primeira versão dos testes, o editor recebia o aviso antes que o teste conseguisse retê-lo. Dois cenários falharam no Actions. O [ajuste do teste](https://github.com/dellanio/solanomusic/commit/cc12fd0a4d0ac995101951ec08b8f2ec3551526f) instala o interceptador antes da montagem do editor e verifica a chave e o título registrados. O cenário com aviso entregue continua exercitando o fluxo normal.

Rodamos os mesmos quatro casos contra os dois arquivos compilados. As sequências cobrem gravação antes do aviso, exclusão pela biblioteca e o primeiro desfazer seguido de refazer com ou sem entrega do aviso.

| Revisão | SHA-256 de dist/index.html | Resultado |
| --- | --- | --- |
| #61 | `f173e113da6e7520234a2d463040574cc84bdae24c450faf81485d734705e57e` | 4 falhas |
| #62 | `29ebe0d990079819dbad8db8546d065ea02a825877b575d3aa0a956fbc8fc001` | 4 aprovações |

As capturas em [1440 px](telas/revisao-local-1440.png) e [360 px](telas/revisao-local-360.png) mostram a cópia e a confirmação da gravação após conflito na partitura de teste. Foram feitas no Chromium com duas abas locais. As larguras emuladas não substituem a avaliação em aparelhos reais.

```sh
npm run check
npm run build
node_modules/.bin/vitest run tests/web/guest-conflict.browser.test.ts tests/web/guest-recovery.browser.test.ts
```

A comparação detecta gravações já observáveis na outra aba. O navegador não oferece uma transação única para comparar e substituir uma chave de localStorage. Ainda pode haver interposição entre a última leitura e a escrita. A prova não estabelece exclusão mútua, não cobre a perda de energia e não altera os fluxos de autenticação ou Drive. A [decisão do piloto](decisao.md) continua **não liberar**.
