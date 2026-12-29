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

```sh
npm run check
npm run build
node_modules/.bin/vitest run tests/web/guest-conflict.browser.test.ts tests/web/guest-recovery.browser.test.ts
```

A comparação detecta gravações já observáveis na outra aba. O navegador não oferece uma transação única para comparar e substituir uma chave de localStorage. Ainda pode haver interposição entre a última leitura e a escrita. A prova não estabelece exclusão mútua, não cobre a perda de energia e não altera os fluxos de autenticação ou Drive. A [decisão do piloto](decisao.md) continua **não liberar**.
