# SM-57 · Leitura por teclado e foco na pauta

A rodada local de 28 de dezembro de 2026 complementa o [roteiro de acessibilidade](acessibilidade.md). Os caminhos da página 22 e os comandos da página 30 da [especificação](../solanomusic-especificacao.pdf#page=30) orientam o teste. A primeira rodada conferiu a versão `af8cdd564d` sobre a base `6218692`. As obras são sintéticas e os testes locais dispensam credenciais e rede após abrir o editor. O cenário de reabertura serve a página compilada diretamente no teste.

## O que foi reproduzido

| Ação | Problema observado | Resultado verificado |
|---|---|---|
| Usar as setas para cruzar um sistema em 512 ou 1440 px | O cursor ia para a linha seguinte, mas Enter voltava ao compasso inicial da linha anterior. | O foco acompanha a pauta do cursor. Enter abre o evento e Esc retorna à mesma pauta. Shift com a seta estende a seleção. |
| Usar Ctrl+G em uma obra de 64 compassos | O foco ficava na primeira pauta, mesmo com outra página à vista. | A leitura chega à nota do compasso 63 e à pausa do 64. No tempo 2 mais 1/2, o inspetor mostra o ataque da pausa. Ao sair, o cursor conserva a fração. |
| Entrar por Tab em um dueto novo ou visitar uma pausa com as setas | Enter podia gravar uma nota com a altura estimada para o ponteiro. | A leitura preserva a revisão nas duas primeiras linhas. A sequência explícita N, Enter insere a nota e um desfazer restaura a pausa. |
| Recuar ao primeiro evento ou avançar ao último | O foco saía do diálogo quando o botão ficava inativo. | O controle permanece em foco, indica que está desabilitado e ignora um segundo avanço. Tab permite sair. |
| Abrir Sinais e Favoritos com Alt+2 e Alt+8 | O foco podia ficar na aba anterior ou fora da faixa visível. | A aba escolhida fica inteira à vista. Na pesquisa, a seta alcança Acento. Esc fecha a busca e depois a paleta. Fechar a segunda paleta devolve o foco ao botão que a abriu. |
| Girar de 512 × 384 para 800 × 360 com o compasso 3 em foco | A mudança de dois para três compassos por sistema retirava o foco da pauta. | A posição volta a receber Enter após a redistribuição. Se as propriedades estiverem abertas, o foco só retorna à pauta ao fechar o diálogo. |
| Usar uma nota do piano desenhada na pauta da outra mão | Enter podia abrir a nota simultânea da mão oposta. | O identificador da voz de origem distingue Dó4 e Sol2. A alteração de um semitom e seu desfazer atingem apenas o evento esperado, nas duas direções. |

As provas [foco-musical](../../tests/web/foco-musical.browser.test.ts) e [foco-piano](../../tests/web/foco-piano.browser.test.ts) percorrem os controles pelo teclado. A prova de piano compara a obra inteira antes e depois da edição, inclusive identificadores e marca de transferência. A pausa interna que alinha a representação das pautas não é uma pausa escrita pelo músico.

## O que o navegador expõe

Na amostra de clarinete, o navegador expunha caracteres de uso privado da fonte musical como texto. A prova compara o desenho ainda com os glifos, a árvore acessível do navegador e a região **Evento em foco**. A pauta do clarinete informa a clave, a tonalidade e a fórmula de compasso. Os textos da cifra D/A, das duas estrofes e da indicação “Com leveza” permanecem na árvore. A troca de vista passa de Ré maior para Dó maior e conserva o projeto.

Em uma inspeção complementar de piano, flauta, bateria e violão, a árvore do Chromium também ficou livre desses códigos. Nas pautas com altura definida, a mudança de Dó maior para Lá menor aparece na descrição do segundo compasso da linha. Na bateria, a descrição da clave de percussão e da fórmula dispensa o nome de uma tonalidade.

O inspetor identifica instrumento e mão, altura escrita e real, figura, sinais, estrofes, cifra e texto. No piano, o nome da pauta descreve onde a nota aparece. O inspetor identifica a mão que a executa.

## Tempo de edição e evento ouvido

A [prova de leitura e pausa](../../tests/web/pulso-leitura.browser.test.ts) usa obras de três compassos, numerados de 40 a 42. Em 360 × 800 px, os controles de reprodução são acionados por toque simulado. O roteiro em 1440 × 960 px usa o teclado. A prova de nome longo redimensiona também a janela com toque simulado. Ctrl+G leva à segunda posição da obra, impressa como 41, na voz 1 da flauta.

| Ação | Observação antes da correção | Resultado verificado |
|---|---|---|
| Ir ao tempo 2 mais 1/3 durante uma semibreve e pressionar Enter | O rodapé arredondava para 2,33. A leitura indicava apenas o tempo 1. | O rodapé conserva 2 + 1/3. O leitor informa o tempo 1 como início da nota e 2 + 1/3 como posição do cursor. O tempo 2 mais 1/2 continua a aparecer como 2,5. |
| Pausar e avançar duas vezes | O marcador seguia o ensaio, mas a leitura continuava no ponto de edição. No terceiro compasso a seleção destacava uma pausa da flauta. | O leitor informa Dó4 na voz 1 e depois Mi4 no tempo 3 da voz 2, Eco. O ataque seguinte está na voz 2 do clarinete, Resposta, compasso 42, tempo 1. O teste localiza o identificador da nota na pauta do cursor e confere Ré4 escrito e Dó4 real. |
| Abrir **Eventos e propriedades** durante a pausa, sair com Esc e parar | O leitor abria na flauta, embora o ataque fosse do clarinete. | A região **Evento em foco** informa o clarinete e separa a edição mantida na flauta. Após parar, Ctrl+G conserva compasso 2, tempo 2, fração 1/3 e voz 1. A obra inteira mantém a revisão e o conteúdo originais. |
| Mostrar só a flauta, avançar até um golpe de outra parte e pressionar Enter na pauta | Enter lia uma pausa da flauta na voz 1 e deslocava a edição para o compasso 42. | O leitor identifica o chimbal aberto pelo nome do mapa e informa o compasso 42 e a voz 2. Ao sair e parar, a vista continua na flauta e a edição volta a ser anunciada no mesmo ponto. |
| Escolher a breve e alternar a pausa com R | A indicação do modo de edição exibia 1/0.5, inclusive na pausa. | A indicação usa os nomes **Breve** e **Pausa · Breve**. Na tela estreita, o texto do modo fica disponível ao leitor de tela e a paleta identifica a figura. |
| Abrir **Entrada MIDI** com a breve escolhida | A descrição do teclado virtual também exibia 1/0.5. | A duração aparece como **Breve (2/1)**. A posição usa o compasso impresso 41, tempo 2 + 1/3 e voz 1. A prova não solicita acesso a um dispositivo MIDI. |
| Usar uma voz com o nome “Resposta ao chamado do instrumento de sopro” | Em 360 px a paleta cobria o número do compasso. Em 512 × 384 px o texto excedia a altura disponível. | A faixa mantém o compasso, o tempo e o número da voz visíveis. Somente o nome pode receber reticências. A descrição acessível do botão, sua dica e o evento em foco mantêm o nome completo. |

A unidade do tempo segue o denominador da fórmula de compasso. O rodapé conserva o valor exato com vírgula quando bastam até duas casas e usa uma fração reduzida nas demais subdivisões. Durante a reprodução contínua, a região de estado mantém a posição de edição para evitar uma sequência de anúncios a cada ataque. Ao pausar, a posição anunciada é a do último marcador musical recebido, que pode preceder o instante exato da pausa no relógio de áudio. **Avançar evento** segue os ataques previstos pela prévia.

As capturas do artefato `solanomusic-provas` usam os nomes `tempo-fracao`, `ensaio-pausado`, `leitura-pausada`, `figura-breve` e `midi-breve`, cada qual com os sufixos `-360.png` e `-1440.png`. A prova de nome longo acrescenta `voz-pausada-360.png`, `voz-pausada-512.png` e `voz-pausada-1440.png`. O teste também verifica o idioma, executa a auditoria automatizada do diálogo durante a pausa e compara a obra salva após a leitura.

Em uma conferência local separada da suíte, o Chromium também abriu uma obra com o compasso 41 em 6/8. Nas larguras de 360, 512 e 1440 px, a leitura manteve o tempo 2 + 1/3 da edição enquanto o ensaio avançava ao compasso seguinte. Depois de visitar a pausa seguinte e voltar, **Ir para este evento** encerrou a prévia e levou a edição ao clarinete. A revisão continuou em zero.

## Alcance e pendências

**Decisão parcial.** A equipe de qualidade e acessibilidade deve repetir a leitura com usuários de tecnologia assistiva antes do piloto. O ensaio usou Chromium 158.0.8127.0 e conferiu conteúdo, foco, revisão e área visível. Não houve reprodução de fala por NVDA, VoiceOver ou TalkBack.

- No computador, repetir com leitor de tela real e ampliação nativa de 200%. Registrar fala duplicada ou ausente, retorno ao compasso correto, conflitos entre teclas de leitura e de escrita e clareza dos avisos de seleção e desfazer. A inspeção automática do navegador não cobre esses comportamentos.
- No telefone e no tablet, confirmar em aparelhos físicos a mudança de orientação com teclado virtual aberto, leitura por exploração tátil, alcance com uma mão e precisão dos alvos. Repetir com VoiceOver no iOS e TalkBack no Android, com e sem teclado físico.
- Conferir em separado a interpretação da prova visual e dos PDFs pelo software assistivo, além do fluxo do seletor de arquivos do sistema. A leitura por eventos do editor não comprova acessibilidade do documento entregue.

## Reprodução

Executar `npm run build` e, se necessário, definir `CHROME_PATH` para o executável local. Usar a mesma compilação durante as provas.

```sh
npx --no-install vitest run --maxWorkers=2 --hookTimeout=35000 \
  tests/web/foco-musical.browser.test.ts \
  tests/web/foco-piano.browser.test.ts \
  tests/web/pulso-leitura.browser.test.ts \
  tests/web/writing-keys.browser.test.ts \
  tests/web/reading.browser.test.ts \
  tests/web/cross-staff.browser.test.ts
```

Na primeira rodada, `npm run build` e a conferência de tipos passaram. Em `npm run check`, 665 testes passaram e três que dependem dos emuladores ficaram fora da rodada. `npm run test:web` aprovou 118 testes em 43 arquivos. Desse total, 12 cobrem foco e leitura no arquivo `foco-musical.browser.test.ts` e dois cobrem as mãos do piano em `foco-piano.browser.test.ts`.

A rodada complementar conferiu a revisão `8222037811` sobre `e78b5e9`. A compilação local passou, assim como os 665 testes isolados e 126 testes de navegador em 44 arquivos. As três provas de emuladores ficaram fora do comando local. Oito dos 126 casos pertencem a `pulso-leitura.browser.test.ts`. A [execução no Actions](https://github.com/dellanio/solanomusic/actions/runs/52310974946/job/161781218251) contém a conferência de navegador e as capturas da revisão.
