# SM-37 · Cordas duplas e ordens

Uma ordem pode reunir uma corda principal e uma segunda corda em uníssono ou oitava. A [TAB](../../src/core/instruments/tab.ts) conserva uma linha por ordem. As cordas compartilham a casa. A nota escrita e a TAB usam o mesmo ataque, a mesma duração e a altura de referência da corda principal no MIDI.

## Como conferir

1. Abra **Afinação e TAB** em um violão com a sexta corda em Mi2, MIDI 40, e uma nota na casa 3. Abra **Cordas duplas e ordens** e escolha **Par uma oitava acima** na sexta ordem.
2. A prévia indica 40 + 52 nas cordas soltas. Na casa 3, `coursePitches` deve retornar 43 e 55. O arquivo MIDI deve conservar a nota 43 e uma única entrada por ataque. Para um par em uníssono, as duas alturas físicas são iguais.
3. Confirme, reabra a obra e confira que a sexta ordem continua na mesma linha e na casa 3. Uma segunda parte que usava o mesmo instrumento precisa continuar com a afinação antiga.
4. Para o caso M07, mude a sexta ordem para MIDI 38. **Manter altura e ajustar a casa** leva a nota 43 à casa 5. **Manter posição e alterar o som** conserva a casa 3 e produz 41. Confira também o efeito do capotraste nas duas cordas.
5. Como prova de limite, use uma ordem sintética em MIDI 110 com uma nota na casa 9. O par uma oitava acima caberia com a corda solta, mas a casa 9 levaria a segunda altura a 131. O editor deve recusar toda a alteração, mantendo o instrumento e as notas anteriores.

## Dados salvos e limites

[O painel](../../src/web/ensemble/Courses.tsx) conserva o seletor de corda do acorde e acrescenta um controle por ordem. Cada elemento de `pairs` representa o intervalo da segunda corda em relação à primeira, em semitons. O valor `null` indica corda simples, 0 indica uníssono e ±12 indica oitava. A ausência do campo também representa todas as cordas simples. Formulários anteriores sem controles de pares preservam as escolhas existentes.

A alteração conjunta de afinação, capotraste e pares verifica o estado final em uma cópia da parte. A segunda corda de uma ordem removida na mesma edição deixa de restringir a nova afinação. A conferência alcança as posições salvas de notas e acordes, inclusive em outras vozes da parte. Uma seleção incompleta de ordens ou qualquer altura física fora de MIDI 0–127 impede a alteração.

Uma variante pessoal permanece ligada à obra. A posição continua exigindo conferência pelo instrumentista. O som reproduz a nota de referência. A prova automática não avalia a ressonância do par, a facilidade de digitação nem todas as combinações de ordem e capotraste.

## Evidência

A [primeira execução](https://github.com/dellanio/solanomusic/actions/runs/52252532882/job/161586961671) registrou as quatro falhas por ausência da operação e uma falha por falta dos controles no navegador.

Na [rodada integrada](https://github.com/dellanio/solanomusic/actions/runs/52253877382/job/161591281723) de 28 de dezembro de 2026, passaram as quatro provas de ordens e a prova de navegador. O exame automatizado do painel em 360 px aprovou 19 regras sem registrar violações. O contraste ficou para revisão manual. A rodada passou nos 45 testes de navegador. As quatro suítes de exercícios SM-20 ainda tinham falhas.

As [provas de ordens](../../tests/web/courses.test.ts) comparam os arquivos MIDI em bytes, verificam a reabertura do projeto e as mudanças simultâneas de afinação e pares. A [prova de navegador](../../tests/web/courses.browser.test.ts) registra a tela em `build/qa/ordens-360.png`.

Para repetir em Node.js 24 com Chrome disponível, execute na raiz do repositório. Quando necessário, indique o executável em `CHROME_PATH`.

```sh
npm ci --ignore-scripts --no-fund --no-audit
npx vitest run tests/core/instruments/tab.test.ts tests/web/tab.test.ts tests/web/courses.test.ts
npm run build
npx vitest run tests/web/tab.browser.test.ts tests/web/courses.browser.test.ts
```
