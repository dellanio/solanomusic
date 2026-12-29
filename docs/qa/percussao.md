# SM-38 · Mapas pessoais de percussão

A [especificação](../../tools/documentacao/conteudo.txt) pede que as técnicas de uma peça possam ocupar a mesma linha, com cabeças e sons distintos. O caso M09 também exige que a pré-escuta preserve a partitura e que o mapa sobreviva à reabertura.

## Como conferir

1. Crie uma bateria e abra **Mapa de percussão**. Confira a legenda. Na bateria acústica, o chimbal fechado ocupa a linha 5 com cabeça em cruz e saída 42. O aberto ocupa a mesma linha com cruz em círculo e saída 46. A linha 1 é a inferior.
2. Escolha uma técnica. **Pré-escutar golpe** aciona o som da seleção atual. Os botões da legenda tocam as técnicas salvas. Confira que a revisão da obra continua igual. A referência usa o mesmo ataque sintetizado de até 140 ms da reprodução. A frequência termina na chave de saída. O ataque e o timbre de uma peça real ainda precisam de avaliação musical.
3. Para escrever uma nota, escolha **Escrever golpe** e confirme. A voz do mapa é usada quando definida. A escolha **Voz ativa** usa a voz da seleção. A entrada pelo teclado MIDI também considera a tecla de entrada cadastrada. Sem remapeamento, a tecla segue o número de saída.
4. Para personalizar, escolha **Editar técnica**. No chimbal aberto, experimente cabeça quadrada, entrada 59, saída 55, voz 3 e haste para baixo. Teste também a entrada 42, reservada ao chimbal fechado. O conflito precisa ser resolvido antes de salvar.
5. Se já houver golpes ligados à técnica, confirme a alteração de linha, cabeça ou som. Os golpes existentes conservam a voz e a haste da escrita original. As novas entradas usam a voz e a haste definidas no mapa. Uma alteração posterior dos campos invalida o consentimento anterior.
6. Salve e reabra a obra. Confira a técnica personalizada, a posição das notas existentes e a legenda da outra bateria que antes compartilhava o perfil. **Desfazer** após uma ação retorna à revisão anterior.
7. Experimente também um cadastro de percussão com uma linha e sem mapa. Adicione uma primeira técnica e confirme. Só devem existir pausas, inclusive na voz criada para a futura entrada. Reabra o painel, escolha **Escrever golpe** e confirme para inserir a primeira nota.

## Regras de edição

O [núcleo](../../src/core/instruments/percussion.ts) oferece `previewKit` e `saveKit`. Ambos recebem o projeto, a parte e uma alteração. A prévia valida uma cópia do perfil. A gravação recebe uma confirmação adicional quando a edição afeta golpes vinculados. A [interface](../../src/web/ensemble/Percussion.tsx) usa apenas a parte ativa e mantém o comando anterior de escrever golpes. A revisão pertence ao editor.

- Cada técnica tem identificador próprio, nome, linha, cabeça, chave MIDI de saída e, opcionalmente, tecla de entrada, voz de 1 a 8 e haste. O mapa aceita até 128 técnicas. O instrumento define o número de linhas.
- Uma tecla de entrada resolve uma técnica. Na mesma linha, duas técnicas precisam diferir tanto na cabeça quanto na saída MIDI. A saída pode aparecer em linhas diferentes quando as entradas são distintas.
- Alterar a chave de som atualiza a nota vinculada e os limites do mapa. O núcleo rejeita uma mudança que quebre uma ligadura de prolongamento. Retirar uma técnica em uso ou a última técnica também exige resolver o conflito antes de prosseguir.
- A edição gera uma variante pessoal na obra. As demais partes conservam o perfil anterior. A ligação com a técnica, o identificador da nota, o instante, a duração e o texto permanecem na mesma voz. A legenda fica no painel de edição. Notas sem identificação de técnica mantêm os dados antigos.

## Edição segura em outras vozes

A técnica pode apontar para outra voz. Uma pausa na voz 1 pode coincidir com um bumbo na voz 2. O painel mostra o compasso impresso, a voz, o golpe existente e a técnica escolhida. Só a confirmação daquele par permite substituir o ataque e manter a duração. Selecionar outra técnica retira a autorização. No meio de uma nota sustentada, volte ao início do golpe ou escolha uma pausa.

Os [controles de escrita](../../tests/web/golpes.test.ts) reproduzem a sobreposição silenciosa e cobrem a reabertura e a entrada por etapas nas vozes 5 e 8. O limite anterior do mapa era quatro. A nova validação acompanha a polifonia da pauta, com 9 rejeitado. Em [Chromium](../../tests/web/percussion.browser.test.ts) o cenário do compasso 42 inclui cancelamento, troca, confirmação e desfazer. As capturas são `golpe-ocupado-360.png` e `golpe-ocupado-1440.png`. A pré-escuta confere a curva dos dois golpes no Web Audio e apresenta uma mensagem quando a saída está indisponível.

## Limites da conferência

O cadastro de instrumentos novos admite de uma a cinco linhas. O leitor continua aceitando os perfis anteriores com até 24 linhas. Os testes de [cadastro](../../tests/web/profile-lines.test.ts) e [formulário](../../tests/web/profile-lines.browser.test.ts) falharam com o [limite anterior](https://github.com/dellanio/solanomusic/actions/runs/52255426349/job/161596266407) e passaram na [nova execução](https://github.com/dellanio/solanomusic/actions/runs/52256481374/job/161599727381). A segunda execução também registrou uma falha de reabertura do mapa. A [preparação da origem local](../../tests/web/stored-project.ts) passou a gravar o estado uma única vez, em uma origem estável atendida pelo próprio teste. A [execução com essa mudança](https://github.com/dellanio/solanomusic/actions/runs/52258657085/job/161606856954) aprovou os dois casos de percussão e os dois de cadastro.

A prova do mapa cobre instrumentos de uma e cinco linhas. O [desenho da percussão](../../src/web/engraveSvg.ts) ainda usa como base uma pauta de cinco linhas. O posicionamento dos perfis legados com mais linhas requer conferência visual. A legenda está no painel. Verifique separadamente a legenda em impressos, o teclado físico, o volume e a identificação de cada peça por escuta.

## Evidência

A [prova anterior à implementação](https://github.com/dellanio/solanomusic/actions/runs/52252130131/job/161585642233) registrou cinco falhas no módulo ausente e duas na interface. A [amostra ajustada](https://github.com/dellanio/solanomusic/actions/runs/52252835792/job/161587895688) escolhe a cabeça quadrada para personalizar o chimbal aberto. O losango da mesma linha já identifica o prato de ataque.

Na [rodada integrada](https://github.com/dellanio/solanomusic/actions/runs/52253877382/job/161591281723) de 28 de dezembro de 2026, passaram as cinco provas de edição do mapa e as duas provas de navegador. O exame automatizado do painel de percussão em 360 px aprovou 20 regras sem registrar violações. O contraste ficou para revisão manual. A rodada passou nos 45 testes de navegador. As quatro suítes de exercícios SM-20 ainda tinham falhas.

A [prova do núcleo](../../tests/core/instruments/percussion.test.ts) percorre as 58 técnicas propostas, testa entrada MIDI, conflitos de teclas, preservação de ligações e reabertura da obra. A [prova de navegador](../../tests/web/percussion.browser.test.ts) registra a tela em `build/qa/percussao-360.png`.

Para repetir em Node.js 24 com Chrome disponível, execute na raiz do repositório. Quando necessário, indique o executável em `CHROME_PATH`.

```sh
npm ci --ignore-scripts --no-fund --no-audit
npx vitest run tests/core/instruments/kit.test.ts tests/core/instruments/percussion.test.ts
npm run build
npx vitest run tests/web/percussion.browser.test.ts tests/web/ensemble.browser.test.ts
```
