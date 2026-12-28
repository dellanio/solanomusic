# Escrita em uma ou mais pautas

Referência de 28/12/2026. A [execução 52248128747](https://github.com/dellanio/solanomusic/actions/runs/52248128747/job/161572862220) no commit [9be7cfce](https://github.com/dellanio/solanomusic/commit/9be7cfce395e9539fb28cdf222e725a57a0e982f) passou pelo verificador das 63 tarefas, conferência das 75 páginas, Node 24.24.0, 495 testes isolados, compilação, 34 testes do editor, uma prova de desenho e outra de referência, dois testes de escala e dois testes nos emuladores. Dois testes da execução geral ficam reservados aos emuladores e são executados separadamente. As verificações de restauração, MIDI e PDF também terminaram sem erro.

## Como reproduzir

1. Crie o dueto. Use o botão de posição abaixo da folha ou Ctrl+G. Informe compasso, tempo, fração opcional e voz. Escolher uma voz que ainda não existe a cria só na pauta ativa. A oitava voz aceita o mesmo conjunto de ações.
2. Selecione a mínima no tempo 4 de 4/4. Na [confirmação da divisão](telas/divisao-360.jpg), confira os dois quartos. Cancelar preserva a revisão. Aceitar liga as notas. Se houver notas inteiras no destino, a confirmação informa os compassos e a quantidade. Uma nota cortada, outro exercício ou uma ligação que perderia sua ponta impede o ajuste.
3. Na aba **Notas**, use [Quiáltera personalizada](telas/quintina-1440.jpg). Cinco semicolcheias no tempo de quatro ocupam 1/4, com 1/20 para cada posição. Uma nota de referência conserva seus dados e o restante começa como pausas. Teste unir, separar e restaurar as barras e compare 6/8, 3/4 e 7/8 com 2+2+3. Veja a [quintina na flauta](telas/quintina-pauta.jpg).
4. Na aba **Forma**, abra **Estrutura dos compassos**. Confira a prévia de inserção e o resultado em [360](telas/compassos-360.jpg), [768](telas/compassos-768.jpg), [1024](telas/compassos-1024.jpg) e [1440 px](telas/compassos-1440.jpg). Mover, dividir, reunir, duplicar, renumerar e apagar uma coluna preserva os vínculos ou informa o motivo do bloqueio.
5. Em **Página → Região**, indique as pautas, as vozes, o início e o fim em frações de semibreve. Os filtros separam notas, texto, cifras, articulações e dinâmica. A cópia conserva o som por padrão. A opção de manter a escrita mostra a mudança sonora. Confira a prévia antes de substituir notas, retirar tempo ou remover pontas interrompidas. Um desfazer restaura toda a operação. O [teste inicial](https://github.com/dellanio/solanomusic/actions/runs/52247012288/job/161569294428) revelou um título fora da janela e um resultado oculto em tela estreita. A nova prova confere o título, o primeiro trecho e as ações nas quatro larguras. Veja o resultado em [360](telas/regiao-360.jpg), [768](telas/regiao-768.jpg) e [1024 px](telas/regiao-1024.jpg).
6. Em **Texto**, use [Letra](telas/letra-360.jpg). Confira separação de sílabas por hífen, elisão com ~ e melisma com _. O formulário mostra o excesso e as estrofes alteradas. As anotações ficam na voz selecionada, como na [folha com duas estrofes](telas/estrofes-360.jpg). Em [Cifra](telas/cifra-1440.jpg), confira [afinação e pestana na pauta](telas/diagrama-1440.jpg). Texto livre e diagrama pendente continuam visíveis para revisão após transpor.

## Evidência cruzada

| Objeto de controle | Resultado observado |
| --- | --- |
| Seleção e cópia | 15 testes de região e 17 de compassos, além de quatro ensaios de navegador. A cópia entre vozes não modificou a origem. |
| Divisão e ligaduras | Cinco casos de excesso na barra, três de ligaduras e confirmação com desfazer e refazer na oitava voz pelo celular emulado. |
| Quiálteras e barras | Três testes de criação e cópia, dois de métrica e uma inserção real em Chrome. A quarta e a quinta posições mantiveram a duração da quintina. |
| Letra e harmonia | Seis casos de colagem, três de letra, sete de análise e diagrama, três de harmonia e duas provas com reabertura ou transposição. |
| [PDF de corda e voz](telas/corda-voz-1.jpg) | Uma folha A4, 63 elementos vetoriais e três fontes incorporadas. MuPDF e Poppler leram a mesma página. A comparação média de pixels foi 1,7895 em uma escala de 0 a 255. |
| [MusicXML e MXL](musicxml.md) | Oito casos nos dois formatos. A barra depois da quintina começa no pulso 480 no leitor independente. A divergência de reprodução de TAB com oitava e capotraste precisa de revisão. |
| [66 perfis](perfis.md) | A leitura externa detectou o deslocamento entre o acidente e o centro da nota. A seleção e a TAB passaram a usar a cabeça. O controle comparativo registrou diferença inferior a 0,001 unidade SVG. |

As provas usam partituras sintéticas e navegadores automatizados. A inspeção de uma tela de 360 px não atesta o uso de um telefone físico. Permanecem as provas de toque, impressão em papel, leitor de tela, avaliação por instrumentistas e piloto com consentimento. A sinalização de possível conflito de posição ou timbre continua obrigatória na revisão musical.
