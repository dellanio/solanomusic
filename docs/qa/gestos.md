# Escrita, paletas e alcance no celular

Na paleta **Escrita**, um clique escolhe a figura ou aplica o sinal à seleção. No computador, use **Outra paleta** para deixar um segundo conjunto visível. Cada paleta mantém sua própria aba entre Notas, Sinais, Dinâmica, Pauta, Forma, Texto, Técnica e Favoritos.

## Ajustar o espaço

- No computador, arraste a alça até a borda, use as setas e Enter ou abra **Posição da paleta**. Se a borda escolhida estiver ocupada, a outra paleta muda de lado. Esc cancela. A posição para a tela estreita é separada da de tela larga.
- No celular, escolha **Acima da pauta** ou **Abaixo da pauta** e teste **Mais espaço para a pauta**. As oito abas ficam em duas linhas no celular em retrato de 360 × 800. Em alturas pequenas, as abas admitem rolagem. **Restaurar espaço de trabalho** mantém a colcheia e o ponto escolhidos.
- Ao reduzir a largura com a segunda paleta ativa, a bandeja recebe o foco, a aba e a busca. Os seis comandos recentes ficam em memória durante a sessão. A posição do espaço de trabalho é local, separada por conta confiável. No aparelho compartilhado, as posições da sessão ficam em memória.
- Em **Atalhos de escrita**, atribua, remova ou restaure uma tecla. A tela informa colisões. Para usar apenas combinações e teclas de função, desative **Atalhos de caractere**. A busca mostra o atalho vigente e aceita “anacruze”. O campo de letra aceita a digitação sem disparar comandos.

## Conferir a nota

As setas sobre uma pausa antecipam a altura por grau da armadura escrita. Confira oitava e som real antes de confirmar. Esc cancela. Em uma nota já selecionada, o arraste vertical por mouse ou caneta mostra a nova posição. Soltar fora da pauta ou cancelar conserva a edição anterior. O comando por toque permite alterar a altura preservando a sílaba e a duração. O arraste da altura não edita golpes de percussão, cabeças adicionais do acorde ou notas cruzadas entre pautas do piano.

Para acentuar várias notas, selecione o trecho e aplique o acento por clique ou arraste o símbolo da paleta. A prévia de destino desaparece ao cancelar. O editor ignora um texto trazido de outra janela como se fosse um comando. Um único desfazer remove o acento em lote.

Em um clarinete isolado, **Altura escrita** permite alternar para **Som real**. O Ré4 escrito e o Dó4 real representam o mesmo ataque MIDI 60. O botão **Escrita** da barra inferior continua abrindo e fechando a bandeja.

## Evidência reproduzível

Execute `npm run check`, `npm run build` e `npm run test:web`. Os cenários usam obras geradas pelos testes.

| Prova | Verificação |
| --- | --- |
| `shortcuts.test.ts`, `shortcuts.browser.test.ts`, `recent.browser.test.ts` | Conflitos, desativação por caractere, equivalência das ações, proteção da letra, recentes e busca. |
| `preview-placement.browser.test.ts` e `drag-pitch.browser.test.ts` | Altura, sílaba, prévia, origem do arraste, cancelamento e desfazer. |
| `palette-viewport.browser.test.ts` | Disposição em 360, 768, 1024 e 1440 px, posição relativa da bandeja, foco, alcance e alvos de pelo menos 44 px na prova em retrato. |
| `regressoes-transpositor-solo.browser.test.ts` e `rhythm.browser.test.ts` | Teclado e toque, deslocamento no SVG, duas leituras do MIDI e bytes da revisão inalterados. |
| `exercise-sheet.browser.test.ts` | O aviso identifica o quinto exercício na página seguinte e desfazer restaura a folha de uma página. |

O [teste em 360 px](https://github.com/dellanio/solanomusic/actions/runs/52288788409/job/161706879297) encontrou uma aba chegando a 414 px e nenhuma opção acima da pauta. No [ensaio com o clarinete](https://github.com/dellanio/solanomusic/actions/runs/52290118560/job/161711348094), a vista só era acessível em conjunto. A [primeira correção](https://github.com/dellanio/solanomusic/actions/runs/52291234576/job/161715047248) mostrou dois botões com o mesmo nome. O rótulo da leitura foi alterado para distinguir as duas ações.

A [verificação de 53e998857](https://github.com/dellanio/solanomusic/actions/runs/52292741343/job/161720035052) passou com 665 testes na suíte principal, 90 no navegador, um de layout, um de referência, dois de escala e três nos emuladores. Os três casos reservados aos emuladores foram executados na etapa própria.

[Capturas de computador e celular em solanomusic-provas](https://github.com/dellanio/solanomusic/actions/runs/52292741343/artifacts/18049382465). Procure `duas-paletas-1440.png`, `bandeja-360.png`, `bandeja-acima-360.png`, `atalhos-1440.png`, `atalhos-360.png`, `grau-360.png`, `grau-1440.png`, `recentes-1440.png` e `arraste-altura-1440.png`. A retenção é temporária. A suíte de navegador recria os arquivos em `build/qa`.

A conferência automática inclui dimensões de janela, contraste, foco e ações de teclado. Faltam o uso com uma mão por participantes, leitores de tela e teclados reais. A superfície de teste equivalente a zoom de 200% e o zoom da partitura não certificam ampliação do navegador com tecnologia assistiva.
