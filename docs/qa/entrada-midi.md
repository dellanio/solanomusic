# SM-39 · Entrada MIDI por passos

## Usar no editor

Escolha a pauta, a voz e a duração antes de abrir **Entrada MIDI**. Em telas pequenas, use **Página → Entrada MIDI**. O teclado virtual começa em Dó4. Use **− Oitava** e **+ Oitava** para chegar de Dó−1 a Sol9. Há doze teclas por oitava e oito na última. Tab percorre as alturas em ordem cromática. Enter ou espaço aciona a tecla em foco.

Para um controlador, use **Conectar MIDI** na janela aberta. O navegador pode solicitar permissão. A janela informa quantas entradas estão conectadas. Se todas forem removidas durante a sessão, a reconexão volta a ser detectada enquanto a janela estiver aberta. Se ainda não havia entrada quando a conexão começou, conecte o aparelho e clique em **Conectar MIDI** de novo. **Desconectar MIDI** ou fechar a janela encerra a escuta. O teclado virtual continua disponível se o navegador recusar a permissão ou não oferecer Web MIDI.

## Regras verificadas

- Cada ataque válido escreve um passo na altura real e avança pela duração escolhida, inclusive com ponto. Em uma quiáltera vale a duração local. O tempo que a tecla fica pressionada não altera a figura.
- São aceitas mensagens Note On de três bytes nos canais 1 a 16, com altura de 0 a 127 e intensidade de 1 a 127. Note Off, intensidade zero e pacotes malformados não avançam o cursor.
- Em instrumento com mapa de percussão, a tecla segue a entrada configurada ou, na ausência dela, o número MIDI do golpe. A nota registrada recebe a altura, a cabeça e a haste do mapa. O bumbo pode usar a voz 2 enquanto a voz 1 está ocupada.
- A voz prevista pelo mapa pode ser criada ao abrir uma obra antiga e inserir o primeiro golpe. Se faltar espaço para a figura ou a posição de destino já estiver ocupada, a tentativa não deve deixar uma nova voz vazia. Ao cruzar a barra o cursor continua na voz prevista da mesma pauta.

## Evidência automática

O [ensaio inicial de dispositivos](https://github.com/dellanio/solanomusic/actions/runs/52260416960) expôs a perda da voz prevista e do estado de conexão. O [ensaio no navegador](https://github.com/dellanio/solanomusic/actions/runs/52261252208) expôs os extremos inacessíveis da faixa e o fluxo de reconexão. A [rodada de revisão visual](https://github.com/dellanio/solanomusic/actions/runs/52264551651) detectou apenas um pixel entre duas teclas pretas e menos de dois entre o título e o botão.

No [job 161631008067](https://github.com/dellanio/solanomusic/actions/runs/52265984509/job/161631008067), passaram os quatro testes de dispositivos, os três de interação no navegador e as três larguras do teclado. O resultado se refere a estes arquivos. A suíte completa também contém verificações de outras áreas.

| Verificação | Critério |
| --- | --- |
| Teclas pretas | Cinco superfícies distintas com separação visual mínima de 4 px |
| Título e controle de conexão | Folga de pelo menos 8 px |
| Cada tecla | Área interativa mínima de 44 × 44 px e foco descoberto na sequência de Tab |
| Contraste no fundo branco | Pelo menos 4,5 para o texto e 3 para a superfície escura e o contorno de foco |
| Larguras de 360, 720 e 1440 px | Teclado sem rolagem horizontal e verificação automatizada de acessibilidade |

Para repetir com Chrome disponível e dependências instaladas, execute na raiz do repositório.

```sh
npx vitest run tests/web/midi-input.test.ts tests/web/midi-devices.test.ts
npm run build
npx vitest run tests/web/midi-devices.browser.test.ts tests/web/midi-keys.browser.test.ts
```

As capturas ficam em `build/qa/midi-foco-360.png`, `build/qa/midi-foco-720.png` e `build/qa/midi-foco-1440.png`. As provas usam eventos sintéticos e portas simuladas. Ainda falta conferir em controladores físicos a permissão inicial, o atraso perceptível, a retirada e a reconexão do cabo. A aprovação de uso por músicos e com tecnologias assistivas continua separada.
