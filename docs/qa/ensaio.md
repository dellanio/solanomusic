# Ensaio da grade e gravação do conjunto

## Conferência para quem toca

1. Em **Mixagem**, confira o diagnóstico de cada instrumento. Verifique o timbre, o volume do canal, o mudo e os solos das demais partes. Uma parte marcada com **Só pausas neste trecho** dispensa timbre no MP3 enquanto nenhuma de suas pautas tiver nota na ordem de execução escolhida.
2. Use **Testar** para ouvir só a faixa escolhida. O teste pausa a grade e ignora temporariamente solos e silêncios. Assim você consegue distinguir um problema de timbre de uma escolha de mixagem. Os controles mantêm seus valores.
3. Use **Modo leve** para ensaiar sem rede mesmo com um perfil de notação sem áudio. Para gravar com outro som, escolha um **Timbre de ensaio** disponível na obra e confirme. Se todos os perfis servirem apenas para notação, use **Instrumentos** para incluir um perfil sonoro antes de gravar.
4. Em **Exportar**, confira **Grade ou parte** e **Mistura do MP3**. Na grade, a opção **Completa** usa os seis perfis originais da amostra mesmo depois de um solo. **Atual** usa os canais, substituições, volumes e panoramas que você confirmou. Alterar o escopo ou o trecho pede uma nova confirmação da síntese.
5. Marque **Contagem inicial no MP3** para incluir um compasso de preparação antes da primeira visita, ou **Metrônomo no MP3** para ouvir os pulsos durante a execução. Você pode escolher ambos. As duas caixas começam desmarcadas, mesmo com os cliques ativos no ensaio. O guia de cifras e a velocidade de estudo continuam exclusivos da prévia.
6. Em reprodução ou pausa, **Voltar ao início** leva ao começo do trecho atual. Se o trecho for A–B, o cursor volta a A. O comando conserva a pausa e dispensa nova contagem. Fora do ensaio, volta ao primeiro compasso da obra.
7. Se aparecer **Ativar áudio**, confira a saída e pressione **Reproduzir** ou **Testar**. Se o som parar durante o ensaio, confira o dispositivo e escolha **Continuar**. A execução retoma pelo tempo que resta das notas sustentadas. **Parar** encerra a sessão. Um salto explícito descarta os sons iniciados antes do destino.

O teste isolado usa a primeira nota da faixa ou uma nota de referência quando houver só pausas. Com o canal em zero, o teste usa temporariamente 35% do nível da faixa. O volume geral é sempre respeitado. **Parar teste**, escolher outra faixa ou fechar o painel encerra a prova. O modo leve admite até 24 notas simultâneas e não modifica o perfil de gravação.

## Prova reproduzível

Execute os comandos abaixo na raiz do projeto preparado com Node e Chrome.

```sh
npx vitest run tests/web/audio tests/workers/audio tests/api/jobs/mp3-clicks.test.ts tests/web/cloudExports.test.ts
npm run build
npx vitest run tests/web/mixer.browser.test.ts tests/web/rehearsal.browser.test.ts
```

O [controle sintético](../../tests/workers/audio/stagger.ts) usa a grade F02 em 4/4, a 120 bpm, com uma colcheia por instrumento e duas colcheias finais de pausa. Cada ataque ocupa uma janela de 250 ms. O clarinete entra na primeira, o sax na segunda, a flauta na terceira, o piano na quarta, a voz na quinta e a bateria na sexta.

O [teste de PCM](../../tests/workers/audio/ensemble.test.ts) inspeciona os dois canais de cada janela. O compasso ocupa 2 s e a reserva de soltura ocupa 250 ms, totalizando 99.225 quadros estéreo a 44.100 Hz. O sinal de 16 bits precisa superar 500 em módulo nas janelas previstas e ficar em zero nas demais. A última nota termina antes da pausa final. O [controle de sustentação](../../tests/workers/audio/render.test.ts) verifica separadamente a saída não nula da cauda de uma nota que chega ao fim do último compasso.

O [teste no navegador](../../tests/web/mixer.browser.test.ts) carrega o editor empacotado numa origem HTTPS isolada e usa os botões reais de **Mixagem** e **Exportar**. O navegador decodifica os MP3 gerados pelo aplicativo em modo offline. O limite para entregar cada download é de 30 s. A duração decodificada deve diferir de 2,25 s em menos de 100 ms. A inspeção mede o maior valor absoluto entre os dois canais nos quadros 3.200 a 5.599 de cada janela de 11.025 quadros para tolerar a defasagem do codificador. A saída completa deve superar 0,005 em cada uma das seis entradas. No solo, todas as janelas exceto a segunda devem permanecer abaixo de 0,0005. Na amostra completa, as duas pausas finais e os 250 ms reservados à cauda também devem permanecer abaixo de 0,0005.

| Caso | O que o teste confirma |
| --- | --- |
| SM-42 e SM-54 · I07 | A grade completa preserva os seis ataques. A mistura atual deixa apenas o sax. A revisão armazenada permanece igual. |
| SM-41 e SM-54 · I10 | Um coral sem perfil de áudio recebe diagnóstico. O teste isolado funciona com o guia e com o timbre escolhido para cordas. A mistura completa bloqueia o MP3 se houver notas de uma parte sem timbre. A mistura atual identifica a substituição e produz sinal na janela do coral. |
| SM-41 · saída e cancelamento | A execução leve funciona com a rede desligada. Testar dois instrumentos em sequência e cancelar o painel libera os contextos anteriores. Suspender e retomar a saída conserva as notas ainda em curso. |
| SM-41 · navegação em pausa | O [relógio controlado](../../tests/web/audio/study.test.ts) cobre a duração restante, o fim da percussão, o salto para outra nota e o laço de compassos contendo só pausas. |

### Contagem e metrônomo na entrega

Com FFmpeg e FFprobe instalados, execute `node --import tsx tools/qa/mp3-clicks.ts`. A [prova independente](../../tools/qa/mp3-clicks.ts) envia a amostra de seis partes ao gerador local e ao despachante do serviço em memória. Cada comparação exige bytes idênticos. A prova dispensa conta e rede e não mede latência da fila.

Em 28/12/2026, com Node 24.24.0 e FFmpeg 7.1.6, o FFprobe confirmou MP3 estéreo, 44.100 Hz e 192.000 bit/s nas quatro combinações. O pico é o maior valor absoluto decodificado. A última coluna considera só os primeiros 100 ms do quarto tempo da música, onde as seis partes estão em pausa.

| Opções | Estimativa | Bytes reais | Duração decodificada | Pico | Quarto tempo |
| --- | ---: | ---: | ---: | ---: | ---: |
| Nenhuma | 54 kB | 55.170 | 2,298776 s | 0,124853 | 0 |
| Metrônomo | 54 kB | 55.170 | 2,298776 s | 0,147263 | 0,033821 |
| Contagem inicial | 102 kB | 102.818 | 4,284082 s | 0,124745 | 0 |
| Ambas | 102 kB | 102.818 | 4,284082 s | 0,147268 | 0,033814 |

A estimativa usa 24.000 bytes por segundo, inclui a cauda de 250 ms e soma 2 s quando há contagem nessa amostra. O atraso e o preenchimento dos quadros MPEG ficam dentro de 100 ms. A primeira batida da contagem atingiu 0,053193, acima das três seguintes, que ficaram entre 0,033778 e 0,033828. O metrônomo acompanha o agrupamento escrito. Em 6/8, a contagem inteira tem dois pulsos mesmo quando a música começa em anacruse.

O [teste de amostras](../../tests/workers/audio/clicks.test.ts) cobre a mudança de andamento em 7/8 agrupado em 2+2+3, a separação de 44.100 quadros silenciosos entre exercícios e o limite de dez minutos incluindo a contagem. Os cliques usam o centro do panorama, duram até 35 ms e terminam antes do pulso ou do intervalo seguinte. Se a música ficar abaixo da resolução do sinal de 16 bits, os cliques não evitam o aviso de silêncio. Os [testes de contrato](../../tests/api/jobs/mp3-clicks.test.ts) conferem pedidos sem as opções novas, rejeitam cliques em outros formatos e verificam a saída da grade e das partes escolhidas.

### Limites do ensaio interativo

- O teste de timbre prevê 25 ms de antecedência, até 650 ms para notas sustentadas e até 140 ms para a percussão. Uma saída que não avança encerra a prova após 3 s. O ensaio da grade espera até 4 s pela ativação da saída.
- O navegador simula uma suspensão num compasso de 8 s com seis notas sustentadas. O teste de isolamento usa um compasso de 12 s e alterna dois canais antes do fim natural do primeiro teste. Ambas as provas interrompem a execução deliberadamente.
- No relógio controlado, a interrupção após 500 ms de uma nota de 2 s deixa 1,5 s para retomar. O golpe de 140 ms já terminou e deve continuar encerrado.

## Registro da execução

Em 28/12/2026, a [execução inicial](https://github.com/dellanio/solanomusic/actions/runs/52279819890/job/161677059586) reproduziu cinco falhas isoladas e duas no navegador. A [correção](https://github.com/dellanio/solanomusic/actions/runs/52281334073/job/161682107616) passou nos sete casos. A [prova complementar](https://github.com/dellanio/solanomusic/actions/runs/52281817160/job/161683698393) verificou o fim do golpe, o cancelamento e a retomada com a rede desligada.

Na [coleta dos MP3](https://github.com/dellanio/solanomusic/actions/runs/52282578427/job/161686227536), cada linha `SM_ENSAIO` registra o tamanho, a duração decodificada, os canais e os nove picos. O terceiro caso usa uma parte de cordas no lugar do piano e um coral sem timbre no lugar da voz. As duas partes conservam suas janelas e compartilham o timbre de cordas. Nos três casos a diferença entre o áudio decodificado e os 2,25 s previstos foi de 48,776 ms.

| Medida | Grade completa | Solo do sax | Coral com cordas |
| --- | ---: | ---: | ---: |
| Duração decodificada (s) | 2,298776 | 2,298776 | 2,298776 |
| Arquivo (bytes) | 55.170 | 55.170 | 55.170 |
| 1. Clarinete | 0,077323 | 0 | 0,077323 |
| 2. Sax alto | 0,077373 | 0,077373 | 0,077373 |
| 3. Flauta | 0,120144 | 0 | 0,120144 |
| 4. Piano ou cordas | 0,075735 | 0 | 0,082851 |
| 5. Voz ou coral | 0,098501 | 0 | 0,083088 |
| 6. Bateria | 0,063408 | 0 | 0,063368 |
| 7. Primeira pausa | 0 | 0 | 0 |
| 8. Segunda pausa | 0 | 0 | 0 |
| 9. Reserva de cauda | 0 | 0 | 0 |

Os valores das janelas são picos absolutos normalizados. A comparação confirma presença e silêncio nos intervalos de controle. Não mede a semelhança acústica com instrumentos reais.

A coleta registrou 4,392 s para o teste de grade e solo, 2,834 s para o de substituição, 1,644 s para suspensão e continuidade e 1,839 s para isolamento e cancelamento. São tempos dos cenários automatizados, incluindo ações de interface. Os limites de execução por cenário são 90 s, 60 s, 30 s e 45 s, respectivamente.

A [rodada da prévia](https://github.com/dellanio/solanomusic/actions/runs/52283291614/job/161688549124) distingue os nomes das partes dos timbres usados para gravá-las. Consulte a [grade completa em 1440 px](telas/ensaio-grade-1440.jpg), o [diagnóstico do coral em 360 px](telas/ensaio-timbre-360.jpg) e a [substituição em 1440 px](telas/ensaio-substituto-1440.jpg).

A equipe de engenharia verificou os comandos, os contextos Web Audio e o sinal digital. A escuta em aparelhos físicos continua pendente. O timbre de estudo é uma aproximação sintética e o guia leve pode omitir notas em acordes densos. Use o [roteiro de áudio](audio.md) para a prova de escuta e os limites de desempenho.
