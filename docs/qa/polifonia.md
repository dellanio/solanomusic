# Filtrar e fundir vozes

A [especificação de polifonia](../../tools/documentacao/conteudo.txt) prevê até oito vozes em cada pauta. Uma voz comporta um acorde quando todas as alturas começam juntas e têm a mesma duração. Ritmos independentes exigem vozes diferentes.

## Filtrar sem editar

1. Escolha uma pauta e uma posição. Entre em **Página** e **Filtrar e fundir vozes**.
2. Selecione **Filtrar a seleção** e marque as vozes desejadas. É possível combinar a segunda e a oitava, por exemplo. Se faltar uma voz no trecho, o aviso informa o compasso. Use os controles de voz da paleta para preparar a camada.
3. Escolha notas e acordes, pausas visíveis, pausas ocultas ou todos os eventos. A contagem considera um acorde como um evento.
4. Confira os limites. As posições usam frações de semibreve. Em 4/4, de `1/4` a `3/4` inclui os ataques do segundo e do terceiro tempos. Uma nota iniciada antes do intervalo fica fora do filtro, mesmo quando ainda soa. O início é inclusivo e o fim é exclusivo.
5. Selecione **Ver prévia**. Confira o nome da voz, o trecho e as contagens. **Selecionar eventos** muda apenas a seleção. A próxima edição usa os identificadores encontrados. A primeira nota ou pausa selecionada fixa a posição do cursor. Empates seguem a ordem das vozes.

Um teste simples consiste em filtrar três notas das vozes 2 e 4, usar a seta para cima e desfazer. As vozes 1 e 3 conservam a altura e o tempo. Filtrar e cancelar não entram no histórico musical.

## Fundir com uma prévia

Escolha **Fundir vozes**, marque as origens e deixe a voz de destino fora da lista de origem. A operação usa somente a pauta escolhida. No piano, confira a mão lógica da nota, inclusive quando a cabeça aparece na outra pauta.

- Uma nota que cabe em pausas livres passa ao destino com o mesmo identificador. As sobras de pausa continuam a preencher o compasso. As posições liberadas recebem pausas na origem. Preservam-se vozes, nomes e demais instrumentos.
- No mesmo início e com a mesma duração, alturas compatíveis podem formar um acorde. Prevalece o identificador da nota que já estava no destino. Em uma pausa livre, prevalece o da primeira voz de origem, na ordem numérica. A prévia conta as entradas reunidas, incluindo as que passam a compartilhar a identificação do acorde. Desfazer recupera os identificadores individuais.
- Um acorde admite no máximo 16 alturas distintas nessa operação. Uma mesma corda não pode ocupar duas casas. As digitações acompanham as respectivas alturas.
- As origens devem incluir as duas pontas de cada ligadura. Uma ligação integral mantém os ataques ao passar para pausas livres. A criação de um acorde sobre uma ligação requer revisão manual.
- A prévia bloqueia cortes de nota, sobreposições de ritmos diferentes, quiálteras envolvidas na transferência, pausas de destino ocultas ou anotadas, idiomas incompatíveis na mesma estrofe, uníssonos simultâneos e golpes sobrepostos de percussão. Sinais individuais que não se podem representar nas alturas adicionais também impedem a fusão.

Uma nota em uma pausa livre também pode herdar outra dinâmica ou outro programa MIDI. Quando há sinais nas vozes envolvidas, a prévia compara a execução da parte inteira. Confere instante inicial e final, altura, intensidade, programa, ornamento e identidade dos ataques, considerando a nova identidade das alturas reunidas em acorde. Se a rota tem saltos ou repetições, também compara a leitura linear. Assim, o programa pode interromper a fusão por causa de uma nota afetada depois do trecho.

O aviso aponta compasso, voz e fração. Corrija o trecho ou preserve as linhas separadas. Não se aplica uma parte da operação se outra apresentar conflito. Revise e confirme explicitamente a fusão. Alterar qualquer campo cancela a confirmação. Desfazer e refazer usam um único passo cada.

## Contrato de edição

[previewVoices](../../src/core/polyphony.ts) recebe o projeto, os identificadores e limites de uma única pauta e uma ação. O painel mostra vozes e compassos desde 1. A API usa índices desde zero como em Região. A seleção devolve `voiceId`, `start` e `ids` sem criar revisão. A [fusão](../../src/core/selection/voice-merge.ts) trabalha em uma cópia, valida o projeto e devolve a próxima revisão somente na proposta integral. Em caso de conflito, devolve os motivos sem projeto aplicável. A [interface](../../src/web/ensemble/Polyphony.tsx) descarta a prévia ao mudar o projeto ou qualquer entrada do formulário.

A seleção permanece no editor. Os resultados da fusão usam os campos existentes do arquivo `.solano`. As provas de reabertura comparam as vozes gravadas, os dados musicais e a revisão. A pilha de desfazer da sessão não é gravada no arquivo.

## Verificação

Os oito [testes de seleção e fusão](../../tests/core/polyphony.test.ts) falharam [sem a operação](https://github.com/dellanio/solanomusic/actions/runs/52258657085/job/161606856954) e passaram [com o núcleo](https://github.com/dellanio/solanomusic/actions/runs/52260416960/job/161612633418). A [prova no navegador](../../tests/web/polyphony.browser.test.ts) registrou as três falhas previstas [antes de integrar o comando](https://github.com/dellanio/solanomusic/actions/runs/52259520555/job/161609662889).

A [execução com o formulário](https://github.com/dellanio/solanomusic/actions/runs/52261252208/job/161615390767) passou nos três cenários de navegador. O filtro atingiu as três notas das vozes 2 e 4. A fusão exigiu nova confirmação depois de mudar o limite. Desfazer, refazer e reabrir recuperaram as revisões esperadas. Em 360 px, o conflito de duração apareceu com compasso, voz e intervalo, sem a ação de fundir. O teste de acessibilidade conferiu o painel.

As [provas de expressão](../../tests/core/polyphony-expression.test.ts) [reproduziram duas alterações de som](https://github.com/dellanio/solanomusic/actions/runs/52262066330/job/161618147266) e passaram na [verificação seguinte](https://github.com/dellanio/solanomusic/actions/runs/52264303428/job/161625494906). Elas verificam o efeito da dinâmica ou do timbre do compasso anterior e a propagação de uma indicação à barra seguinte. Uma intensidade compatível continua permitindo a fusão.

As verificações automáticas comparam a representação executável. Ouça os dois resultados antes de usar a partitura em ensaio e confira hastes, disposição dos acordes, letra e digitação. Um músico ainda precisa avaliar a legibilidade do resultado.
