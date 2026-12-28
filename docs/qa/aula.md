# Partitura, exercícios e leitura por evento

Roteiro para o [PR 8](https://github.com/dellanio/solanomusic/pull/8). Todos os exemplos da prova foram criados para os testes. É possível executar estes passos como convidado.

## Começar uma aula

1. Em **Nova partitura**, escolha a formação ou busque o instrumento. Escolha **Folha de exercícios** para começar com quatro blocos. Para uma obra corrida, use a criação de oito compassos.
2. Em **Tom, compasso e andamento**, selecione a fórmula e os grupos. Por exemplo, use 6/8 com `3+3`, semínima pontuada a 84 e anacruse de 1/8. A prévia mostra a quantidade de pautas e a pulsação antes da criação. A formação pessoal pode ser reutilizada sem modificar a obra que estava aberta.
3. Para inserir uma nota em uma pausa, entre em **Escrever** e escolha a duração. Para revisar sem escrever, use **Selecionar**. No celular, **Trecho** espera o primeiro e o último ponto. No computador, Shift estende a seleção a partir da origem. Ctrl ou ⌘ alterna itens individuais.
4. Em **Eventos e propriedades**, escolha a pauta e a voz. Percorra notas e pausas. **Ir para este evento** posiciona a edição. Esc descarta a navegação e devolve o foco. No computador, Enter em uma nota selecionada também abre a leitura.
5. Abra **Página** para nomear os blocos. Arraste pela alça ou use os comandos de subir e descer. Escolha o intervalo de compassos de outra obra pela opção de cópia. O original permanece intacto. O destino recebe novos identificadores e mantém a identificação da obra de origem, da revisão e do intervalo copiado.
6. Ouça um exercício isolado. Quando todo o trecho é de pausas, a contagem serve de guia rítmico. Use **Baixar imagem** para obter um PNG. Em **Exportar**, selecione a folha inteira ou um dos exercícios. O arquivo editável `.solano` sempre preserva o conjunto.

### Capturas do editor compilado

| Ação | Prova visual |
| --- | --- |
| Criação da partitura | [360 px](telas/criacao-360.jpg) · [768 px](telas/criacao-768.jpg) · [1024 px](telas/criacao-1024.jpg) · [1440 px](telas/criacao-1440.jpg) |
| Dueto com a bandeja aberta e seleção entre ataques | [Dueto](telas/dueto-eventos-360.jpg) · [Trecho](telas/trecho-360.jpg) |
| Percorrer eventos | [Clarinete em 360 px](telas/eventos-360.jpg) · [Flauta em 1440 px](telas/eventos-1440.jpg) |
| Montar a folha | [Celular](telas/exercicios-360.jpg) · [Computador](telas/exercicios-1440.jpg) |
| Comparar a imagem e a impressão | [Recorte](telas/trecho.jpg) · [PDF de um exercício](telas/trecho-1.jpg) · [PDF da folha](telas/exercicios-1.jpg) |
| Escrita em várias vozes | [Filtro e fusão](telas/polifonia-360.jpg) · [Pauta cruzada do piano](telas/piano-pautas-1440.jpg) |
| Praticar por etapas | [Teclado em 360 px](telas/midi-foco-360.jpg) · [720 px](telas/midi-foco-720.jpg) · [1440 px](telas/midi-foco-1440.jpg) · [Dispositivo desconectado](telas/midi-desconectado-360.jpg) |
| Rever o compasso e a execução | [Pulso](telas/pulso-720.jpg) · [Andamento variável](telas/variacao-1440.jpg) · [Casas](telas/casas-1440.jpg) · [Forma](telas/forma-360.jpg) |
| Conferir o instrumento | [Transposição](telas/transpor-360.jpg) · [Ordens](telas/ordens-360.jpg) · [Percussão](telas/percussao-360.jpg) |

As imagens são capturas do Chrome em janelas de teste e rasterizações dos PDFs. O repositório mantém uma cópia JPEG para consulta. As execuções do Actions arquivam também os PNGs. O primeiro grupo vem do [job 161637108846](https://github.com/dellanio/solanomusic/actions/runs/52267831940/job/161637108846) e a leitura por evento, o dueto, o piano e o recorte vêm do [job 161645139457](https://github.com/dellanio/solanomusic/actions/runs/52270237265/job/161645139457). As telas de pulso, casas e instrumentos foram capturadas [durante o desenvolvimento](https://github.com/dellanio/solanomusic/actions/runs/52253877382/job/161591281723). Alguns controles mudaram de posição nas revisões seguintes. Esses trabalhos contêm testes intermediários que falharam e não concedem aprovação geral.

A [execução integrada](https://github.com/dellanio/solanomusic/actions/runs/52274312084) passou nas 661 provas de domínio e ferramentas, nas 73 de navegador, em uma de desenho e uma de referência, nas duas de reabertura e nas três de emuladores. As três provas marcadas como ignoradas na primeira suíte correspondem às executadas com Firebase local. A [leitura externa de XML](https://github.com/dellanio/solanomusic/actions/runs/52274312084/job/161658679226) terminou com zero falhas nas verificações, mantendo os avisos de compatibilidade descritos no [relatório](musicxml.md).

## O que precisa permanecer igual

| Operação | Invariante verificável | Prova |
| --- | --- | --- |
| Mover o quarto exercício para o início, desfazer e copiar compassos | Ordem, identificadores, contexto de claves e andamento. A cópia aceita outra revisão sem compartilhar eventos. | [Núcleo](../../tests/core/exercise-sheet.test.ts) e [navegador](../../tests/web/exercise-sheet.browser.test.ts) |
| Ouvir e exportar a folha | Cada bloco reinicia as repetições e a pulsação. O intervalo entre blocos é de um segundo. | [Comparação MIDI e áudio](intercambio.md) |
| Visitar o segundo compasso pela leitura em texto | A leitura não cria revisão. Editar e desfazer recupera a partitura antes da navegação. | [Leitura](../../tests/web/reading.browser.test.ts) |
| Trocar a pauta de exibição do piano | Uma única cabeça relocada, com mesma origem, som e identidade. | [Pauta cruzada](pauta-cruzada.md) |
| Selecionar uma região e dividir ou fundir vozes | Ataques, ligações, letras e expressão preservados ou conflito identificado antes de confirmar. | [Região](../../tests/web/region.browser.test.ts) e [polifonia](polifonia.md) |
| Alternar som real e escrita | Ré4 escrito para clarinete em Si bemol soa Dó4. C/G em som real é D/A nesse clarinete e A/E no sax alto. | [Transposição](transposicao.md) e [intercâmbio XML](musicxml.md) |

O [teste do papel](../../tools/qa/pdf.py) detectou uma pauta de aproximadamente 7,415 mm no primeiro ensaio com ajuste de 7 mm. O cálculo passou a descontar margens e o espaço dos nomes antes de definir a escala. A [nova leitura](https://github.com/dellanio/solanomusic/actions/runs/52270237265/job/161645139457) mediu 7,003 mm em cada uma das quatro pautas, e 7,003 mm no exercício impresso isoladamente. Os dois documentos têm uma página A4 cada. A estimativa de paginação indica qual exercício passa para a página seguinte.

Para ensaiar com um instrumento, consulte [entrada MIDI](entrada-midi.md), [escrita por teclas](atalhos-escrita.md), [ordens de cordas](ordens.md) e [percussão](percussao.md). A lista de [perfis de lançamento](perfis.md) separa a validação das fichas das decisões de timbre e técnica que exigem escuta e instrumentistas.

## Repetir

Após `python3 tools/orca_setup.py`, use Node da versão do repositório e Chrome disponível para Playwright. A execução do fluxo de impressão requer também MuPDF e Poppler.

```sh
npm run check
npm run build
npm run test:web
npm run test:layout
npm run test:reference
.venv/bin/python tools/qa/pdf.py
```

A área de 720 × 540 ajuda a verificar a redistribuição dos controles em uma janela de 1440 × 1080 a 200%. O ensaio em aparelho físico, a avaliação com leitores de tela, a impressão em papel e a sessão com controlador MIDI ainda são necessários. O limite de 90 segundos para chegar à primeira nota requer participantes sem orientação durante a tarefa.
