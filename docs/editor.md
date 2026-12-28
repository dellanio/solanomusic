# Escrever uma partitura no SolanoMusic

O editor abre um estudo rítmico de clarinete. Para iniciar outra obra, escolha **Nova partitura** no topo ou clique na marca **SolanoMusic** para abrir a biblioteca. A nova partitura começa em 4/4 a 96 bpm e tem oito compassos por padrão. O título e o instrumento na folha também são botões.

Para recuperar versões ou levar o editor a uma aula sem internet, consulte [Biblioteca, histórico e cópias](conta.md).

## Duas paletas independentes

A paleta **Escrita** fica à esquerda. Escolha **Outra paleta** para abrir **Símbolos**. Ambas oferecem o mesmo catálogo e permitem manter abas diferentes visíveis. Cada coluna tem rolagem própria. A folha se ajusta quando a segunda paleta ocupa a direita. O cabeçalho com seis pontos move a paleta. O alfinete permite encaixar, soltar ou restaurar. Para reposicionar pelo teclado, foque o cabeçalho e use as setas. Shift amplia o passo. Enter confirma e Esc cancela.

![Duas paletas de escrita em computador](qa/editor-desktop.png)

| Atalho da primeira paleta | Aba | O que está disponível |
| --- | --- | --- |
| Alt + 1 | Notas | Notas e pausas até 1/128, acidentes simples e duplos, três níveis de pontuação, tercinas, ligadura de prolongamento, vozes 1 a 4 e apagar |
| Alt + 2 | Sinais | Articulações, fermata, respiração, cesura, ligadura de expressão, ornamentos, apojaturas, arpejo, trêmolo, glissando e oitavas |
| Alt + 3 | Dinâmica | Intensidades de pppp a ffff, sfz, fp, crescendo e diminuendo, alterações de andamento |
| Alt + 4 | Pauta | Cinco claves, doze fórmulas de compasso e quinze armaduras. As tonalidades relativas menores também entram na busca |
| Alt + 5 | Forma | Adicionar compasso, anacruse, barras, repetições, casas, segno, coda e saltos |
| Alt + 6 | Texto | Estrofes, cifras, texto livre, marca de ensaio, andamento, transposição e indicações de tempo |
| Alt + 7 | Técnica | Oito cabeças de nota, direção da haste, arcadas, harmônicos, técnicas de cordas, pedal e dedilhado |
| Alt + 8 | Favoritos | Seleção pessoal de ferramentas das sete outras abas, comum às duas paletas e salva neste navegador |

São 160 comandos distintos. Alguns mudam a forma de entrada ou abrem um diálogo. Os demais aplicam alterações à seleção ou ao compasso ativo. O [catálogo](../src/web/catalog.ts) associa cada comando a um identificador estável, um nome em português, um grupo e termos de busca.

## Atalhos para escrever

1. Escolha a voz e a duração. Clique em uma área livre de uma pausa na altura desejada. Para selecionar um evento existente, use as setas horizontais. Com uma nota selecionada, uma duração nova tenta redimensioná-la. Esc fora da paleta limpa a seleção.
2. Para escolher uma altura antes de gravar, use A a G. Na prévia, as setas verticais mudam a oitava. Enter confirma e Esc cancela. Com a nota já selecionada, as setas verticais mudam um semitom e Shift muda uma oitava.
3. Clique em uma nota e depois no símbolo ou arraste o símbolo até a nota. Para acentuar um grupo, selecione a primeira nota, use Shift + clique nas seguintes e arraste o acento sobre qualquer uma delas. Ctrl + Z desfaz a operação inteira.
4. A lupa ou Ctrl + K abre a pesquisa. Busque “anacruse”, “clave fa” ou “sfz”. As setas percorrem a lista e Enter aplica o resultado. Na busca, a estrela salva o item sem aplicá-lo. No computador, Alt + clique também alterna o favorito.
5. Em **Texto**, use o hífen para dividir sílabas e o sublinhado para prolongar a sílaba anterior. Em **Técnica**, use **Cabeça em X** para a grafia de percussão. A alteração gráfica conserva a altura de reprodução.
6. Em **Página**, duplique ou mova um exercício. O primeiro exercício que passa para outra folha aparece nesse painel. A exportação oferece projeto editável, MIDI e impressão A4 pelo navegador.

No macOS, use Command nos atalhos que indicam Ctrl. Atalhos reservados pelo sistema ou pelo navegador podem exigir a lupa ou o botão equivalente.

## Celular

A bandeja inferior deixa a pauta e o indicador de compasso, tempo e voz acima dos controles. Toque em **Escrita** para fechar ou recuperar a bandeja. A pauta recebe menos compassos por linha. A impressão usa a organização A4 de quatro compassos por sistema.

<img src="qa/editor-celular.png" alt="Aba Técnica em uma tela de 390 pixels" width="390">

## Onde ficam os dados

As alterações são gravadas neste navegador. Favoritos e posição das paletas ficam fora da partitura. Se outra aba salvar a mesma obra, a aba atual oferece uma cópia. Faça download de um arquivo .solano para preservar o trabalho antes de limpar os dados do navegador. A biblioteca local depende da disponibilidade do armazenamento no navegador, especialmente em arquivos abertos pelo disco.

Consulte [as provas de execução e os limites atuais](qa/fase-2.md).
