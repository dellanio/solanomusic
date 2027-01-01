# Transcrição assistida por instrumento

A pergunta de produto é quanto trabalho resta para o músico quando cada instrumento aparece numa parte própria. O caso mais difícil foi a gravação a 96 bpm. Das 37 propostas melódicas, todas corresponderam a uma nota real, mas 22 ficaram na categoria errada. O filtro aperfeiçoou a precisão e também descartou notas úteis. Por isso preservamos a saída original, a edição reversível e a escuta das faixas.

## Protocolo e resultados

Três MP3 originais sintetizados com quatro compassos em 4/4, 8,3 s, 8,3 s e 10,3 s. Mudam timbres, alturas, densidade e andamento. Referências definidas antes da síntese. Só o MP3 misturado foi apresentado ao modelo. O primeiro exemplo orientou a filtragem e os dois primeiros orientaram as sugestões. O terceiro foi criado depois e expôs outro caso de confusão. As sugestões foram aceitas por automação. Nenhum teste com pessoas foi realizado.

Casamento um a um com altura MIDI idêntica e desvio máximo de 50 ms no ataque, por categoria. Voz e Outros contam entre propostas falsas quando a categoria não corresponde. Bateria avaliada em separado. Eventos antes da conversão para notação. Ponderação pelas contagens totais. F1 é a média harmônica da precisão e cobertura.

| Exemplo | Referência | Propostas filtradas | Corretas por instrumento | F1 filtrado | F1 com sugestões aceitas | BPM alvo / estimado |
|---|---:|---:|---:|---:|---:|---|
| Ritmo | 32 | 33 | 16 | 49,23% | 98,46% | 120 / 120 |
| Acordes | 40 | 43 | 24 | 57,83% | 74,70% | 120 / 120 |
| Timbres misturados | 40 | 37 | 15 | 38,96% | 38,96% | 96 / 96 |
| Total | 112 | 113 | 55 | 48,89% | 69,33% | |

- Sem exigir a categoria instrumental, 103 acertos dão F1 de 91,56%. Exigindo também o término em até 50 ms ou 20% da duração, o que for maior, 55 acertos dão F1 de 48,89% mesmo ignorando a categoria.
- Com instrumento, houve 55 acertos em 113 propostas (precisão de 48,67%, cobertura de 49,11%). Com 23 remanejamentos assistidos foram 78 acertos em 113 propostas (69,03% de precisão e 69,64% de cobertura). As sugestões não foram validadas em repertório independente.
- Antes do filtro foram 84 acertos em 439 propostas. Filtrar removeu 326 propostas e perdeu 29 acertos por instrumento. A interface permite voltar à saída bruta.
- Os 48 ataques simples de bateria foram localizados. A nota 38 é um marcador para todos. Não se mediu a identificação de peças.
- A medição cobre Demucs 4.0.1 htdemucs_6s e Basic Pitch 0.4.0 ONNX. O modo direto no HTML usa Basic Pitch TS 1.0.1 na mistura inteira. No primeiro estudo produziu uma parte com 64 eventos filtrados. Não aplicar as métricas multifaixa ao modo direto.

## Decisões e riscos

O Demucs documenta vazamentos no piano da versão de seis fontes. O Basic Pitch recomenda uma fonte por vez. A primeira sugestão oferece transferir Outros para Piano somente com o piano vazio. A segunda procura pelo menos três notas abaixo de MIDI 45 na faixa de piano, se o baixo está vazio, com evidência de mesma altura no baixo bruto em até 160 ms e intensidade acima de 0,4. Ambas dependem de confirmação. O nível de ativação é um sinal para revisar, sem equivalência com certeza estatística.

O filtro corta faixas abaixo de 5% do maior RMS, ativações abaixo de 0,5 e guitarra abaixo de MIDI 40. Une a mesma altura com lacuna de até 80 ms. Essa regra pode eliminar repetições e graves legítimos. A bateria usa ataques do librosa. O navegador estima um único pulso pela autocorrelação de variações de energia com janelas próximas de 10 ms. Pode errar pela metade ou pelo dobro. O compasso começa em 4/4 e pode ser alterado. O processamento não infere tonalidade, mudanças locais de andamento nem compasso composto. O ajuste visual encurta até duas semicolcheias de ressonância perto do fim para evitar páginas com um compasso residual. A edição manual prevalece. O PDF e a disposição de acordes ainda exigem revisão.

Para uma comparação futura, congele as regras atuais e obtenha faixas autorizadas com partes de referência, incluindo uníssonos, instrumentos da mesma família, compassos compostos e gravações ao vivo. Compare por família, nota, duração, instrumento e tempo de correção. O YourMT3+ é candidato por modelar instrumento e nota em conjunto. Não foi executado. A comparação com Klangio continua sem credencial, preço da API ou pontuação observada. Não houve envio de áudio a provedores externos.

## Referências

- [Demucs e limitações de htdemucs_6s](https://github.com/facebookresearch/demucs)
- [Basic Pitch](https://github.com/spotify/basic-pitch)
- [Basic Pitch para TypeScript](https://github.com/spotify/basic-pitch-ts)
- [YourMT3+](https://arxiv.org/abs/2407.04822)
- [Código do editor utilizado](https://github.com/dellanio/solanomusic/tree/0c57330b28e3e9d97a45f9ed362160e71460b41e)
