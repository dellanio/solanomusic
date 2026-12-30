# Edição pendente em duas abas e prova sob demanda

**29 de dezembro de 2026 · [PR #60](https://github.com/dellanio/solanomusic/pull/60)** sobre o #59. Testes com partituras geradas para verificação, sem contas ou arquivos pessoais. A revisão [42daffe0](https://github.com/dellanio/solanomusic/commit/42daffe01744b4fee5b9f71b579b3c386195641c) reúne as correções.

## Como recuperar a edição local

Se uma segunda aba alterar a partitura ou a enviar à lixeira, a primeira separa a edição em memória. Abra **Minhas partituras → Biblioteca**. Use **Salvar edição pendente** para guardar a cópia com outro identificador. Se faltar espaço, use **Baixar edição em memória** e confira o arquivo editável antes de fechar. Baixar o arquivo mantém o aviso de edição pendente até a gravação local. Favoritar ou organizar a obra preserva o vínculo.

A cópia conserva a música. O sufixo cabe no limite de 1.024 unidades UTF-16 sem cortar o par de um símbolo musical. O nome do original permanece intacto. A proteção responde aos eventos de armazenamento entre abas da mesma origem. Gravações simultâneas antes da entrega desses eventos ainda exigem coordenação entre escritores.

[Celular em 360 × 800](telas/conflito-360.png) · [Computador em 1440 × 960](telas/conflito-1440.png)

## Falhas reproduzidas e verificações

| Cenário | Resultado observado após a correção |
| --- | --- |
| Renomear em B e criar outra obra em A | A troca aguarda a gravação. Depois de salvar, recarregar e criar, as duas versões anteriores continuam na biblioteca. |
| Favoritar e enviar à lixeira em B | Só a lixeira separa a edição. Salvar a cópia e restaurar o original resulta em duas obras. |
| Título de 1.024 unidades com clave no limite | A cópia passa pelo leitor do projeto e reabre com título válido. |
| Biblioteca em tela pequena | A ação por toque grava a cópia e atualiza a lista. |
| Abrir arquivo nativo durante a pendência | O leitor aguarda a gravação e prossegue com o arquivo escolhido. Há três obras distintas ao final. |
| Falha de cota injetada no teste | O aviso continua ativo. O download foi lido de volta com o título editado e as partes originais. |
| Restaurar com dez marcos locais | A recusa mantém os dez registros, inclusive o mais antigo, sem alterar os bytes do histórico. |
| Salvar com Enter na biblioteca ou durante a criação | O foco permanece visível na confirmação ou no campo de título, respectivamente. |
| Abrir exemplo após outra obra salva | O exemplo indica que é preciso salvar até a gravação explícita. |

Os seis testes de [conflito](../../tests/web/guest-conflict.browser.test.ts) e os quatro de [recuperação](../../tests/web/guest-recovery.browser.test.ts) passaram no Chromium local com o código de [42daffe0](https://github.com/dellanio/solanomusic/commit/42daffe01744b4fee5b9f71b579b3c386195641c). A prova de cota força a exceção do navegador. Não mede o limite de um aparelho físico.

## Impressão e edição

Em [0eef8f89](https://github.com/dellanio/solanomusic/commit/0eef8f89cd9cac08c6d930f49fdf65d32a6de3f3), a tela compacta monta apenas as páginas editáveis. As configurações e a impressão compartilham a prova da mesma revisão. Na grade de quatro colunas, o editor pode reaproveitar a prova se ela mantiver todas as partes e compassos acessíveis. As [contagens](../../tests/web/page-views.test.ts) falharam antes da correção nas duas larguras compactas e nas vistas com filtros de impressão. Os quatro casos passaram após a mudança.

O [teste em 360 px](../../tests/web/page-views.browser.test.ts) escreve uma nota no dueto, confere a indicação de uma folha A4, alterna de duas páginas de edição para uma de estudo e volta sem alterar a revisão. A redução das chamadas não comprova por si só o p95 de inserção. As séries de 30 pares e os resultados de integração ficam no [PR #60](https://github.com/dellanio/solanomusic/pull/60).

### Integridade da medição

Na primeira coleta local em 1440 px, a 9ª recarga mostrou que o navegador executou novamente o preparo da obra. O ensaio recusou a série com nove aberturas e oito recargas válidas. O par incompleto não foi substituído. Na série independente de 360 px, foram 30 pares, com p95 de inserção de 67,0 ms na abertura e 116,2 ms na recarga. Essa execução usou a compilação de 0eef8f89.

O [teste de regressão](../../tests/web/performance-open.browser.test.ts) reproduziu a reinicialização ao limpar o armazenamento de sessão entre a primeira gravação e a recarga. A causa da perda do marcador na execução original continua desconhecida. Em [f380562a](https://github.com/dellanio/solanomusic/commit/f380562a8bf4074fc387ace07b10677e551e2131), o preparador é removido antes da recarga. O observador continua ativo e verifica que a nota vem da revisão gravada. Uma nova execução começa na primeira rodada.

## Reprodução

```sh
npm run check
npm run build
node_modules/.bin/vitest run --maxWorkers=2 tests/web/guest-conflict.browser.test.ts tests/web/guest-recovery.browser.test.ts tests/web/page-views.browser.test.ts tests/web/performance-open.browser.test.ts
npm run test:layout
npm run test:reference
node --import tsx tools/qa/performance.ts
```

Permanecem pendentes os leitores de tela e aparelhos de referência, a homologação de contas e o piloto. A decisão de lançamento permanece **não liberar**.
