# SM-39 · Conectar o controlador com a janela aberta

Escolha a duração e abra **Entrada MIDI → Conectar MIDI**. Depois de conceder permissão, conecte o aparelho quando quiser. Se a janela mostrar “Aguardando um aparelho”, o teclado virtual já pode escrever na pauta. Ao conectar o controlador, continue a partir do mesmo cursor. Use **Desconectar MIDI** para interromper a espera ou a escuta. Fechar a janela também encerra a sessão.

O navegador ainda pode pedir permissão ao abrir uma nova sessão. Se o acesso for recusado, o teclado virtual continua ativo. Feche a janela para voltar à digitação pelo teclado do computador.

[Exemplo em 360 px](telas/midi-aguardando-360.png) · [Exemplo em 1440 px](telas/midi-aguardando-1440.png)

## Conferência automática

Na revisão anterior, o editor encerrava a tentativa de conexão se o navegador concedesse permissão com a lista de entradas vazia. As duas provas de navegador e o teste de porta reproduziram essa falha.

- O [teste de portas](../../tests/web/midi-devices.test.ts) começa sem aparelho, emite duas notificações de conexão e troca o objeto da porta por outro com o mesmo identificador. Uma mensagem enviada por uma porta já desconectada antes do aviso de estado é ignorada. Interromper a espera impede novas capturas.
- A [prova web](../../tests/web/midi-devices.browser.test.ts) em 360 e 1440 px permite um único pedido de acesso. Um Ré4 no teclado virtual e dois ataques de Dó4 no controlador simulado geram três semínimas consecutivas e três revisões. A soltura normal e o ataque com intensidade zero não criam passos extras. Os ataques posteriores à desconexão manual deixam a obra intacta.

As quatro suítes de entrada MIDI tiveram 16 casos aprovados, incluindo a recusa da segunda tentativa, as 128 alturas e os controles de toque e teclado. Para [repetir o ensaio](entrada-midi.md), compile o editor antes dos testes de navegador.

## Validação restante

As portas e as permissões foram simuladas. Repetir com um controlador físico conectado após a autorização, retirar e recolocar o cabo durante a escrita e testar uma segunda sessão com acesso negado. Registrar o modelo do controlador, o sistema, a versão do navegador e qualquer atraso, perda ou duplicação de nota. A tarefa continua em validação.
