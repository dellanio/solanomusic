# Escrever uma partitura no SolanoMusic

O editor abre um estudo rítmico de clarinete. Para iniciar outra obra, escolha **Nova partitura** no topo ou clique na marca **SolanoMusic** para abrir a biblioteca. A nova partitura começa em 4/4 a 96 bpm e tem oito compassos por padrão. O título e o instrumento na folha também são botões.

Para recuperar versões ou levar o editor a uma aula sem internet, consulte [Biblioteca, histórico e cópias](conta.md).

## Duas paletas independentes

A paleta **Escrita** fica à esquerda. Escolha **Outra paleta** para abrir **Símbolos**. Ambas oferecem o mesmo catálogo e permitem manter abas diferentes visíveis. Cada coluna tem rolagem própria. A folha se ajusta quando a segunda paleta ocupa a direita. O cabeçalho com seis pontos move a paleta. O alfinete permite encaixar, soltar ou restaurar. Para reposicionar pelo teclado, foque o cabeçalho e use as setas. Shift amplia o passo. Enter confirma. Esc ou sair do controle cancela a prévia. No alfinete, use Enter e Tab para alcançar a primeira opção. Percorra as posições com ↑ e ↓, confirme com Enter ou volte ao alfinete com Esc. Ao alternar entre a bandeja e a paleta com uma opção em foco, o menu fecha e o foco volta ao alfinete.

![Duas paletas de escrita em computador](qa/editor-desktop.png)

| Atalho da primeira paleta | Aba | O que está disponível |
| --- | --- | --- |
| Alt + 1 | Notas | Notas e pausas até 1/128, acidentes simples e duplos, três níveis de pontuação, tercinas, ligadura de prolongamento, vozes 1 a 8 e apagar |
| Alt + 2 | Sinais | Articulações, fermata, respiração, cesura, ligadura de expressão, ornamentos, apojaturas, arpejo, trêmolo, glissando e oitavas |
| Alt + 3 | Dinâmica | Intensidades de pppp a ffff, sfz, fp, crescendo e diminuendo, alterações de andamento |
| Alt + 4 | Pauta | Cinco claves, doze fórmulas de compasso e quinze armaduras. As tonalidades relativas menores também entram na busca |
| Alt + 5 | Forma | Adicionar compasso, anacruse, barras, repetições, casas, segno, coda e saltos |
| Alt + 6 | Texto | Estrofes, cifras, texto livre, marca de ensaio, andamento, transposição e indicações de tempo |
| Alt + 7 | Técnica | Oito cabeças de nota, direção da haste, arcadas, harmônicos, técnicas de cordas, pedal e dedilhado |
| Alt + 8 | Favoritos | Seleção pessoal de ferramentas das sete outras abas, comum às duas paletas e salva neste navegador |

Em **Favoritos**, pressione Tab para chegar ao primeiro comando. ↑ e ↓ percorrem a coluna atual. → leva à estrela e ← volta ao comando. Use Espaço na estrela ou Alt + Enter no comando para removê-lo. O foco segue para o próximo item da mesma coluna, ou para o anterior no fim da lista. Ao esvaziar a lista, o foco volta à aba. ↑ na primeira linha também volta à aba. Para aplicar um favorito, use Enter no comando.

São 171 comandos distintos, incluindo os 160 comandos da edição 0.3.0. Alguns mudam a forma de entrada ou abrem um diálogo. Os demais aplicam alterações à seleção ou ao compasso ativo. O [catálogo](../src/web/catalog.ts) associa cada comando a um identificador estável, um nome em português, um grupo e termos de busca.

## Atalhos para escrever

1. Escolha a voz e a duração. Clique em uma área livre de uma pausa na altura desejada. Para selecionar um evento existente, use as setas horizontais. Com uma nota selecionada, uma duração nova tenta redimensioná-la. Esc fora da paleta limpa a seleção.
2. Para escolher uma altura antes de gravar, use A a G. Na prévia, as setas verticais mudam a oitava. Enter confirma e Esc cancela. Com a nota já selecionada, as setas verticais mudam um semitom e Shift muda uma oitava.
3. Clique em uma nota e depois no símbolo ou arraste o símbolo até a nota. Para acentuar um grupo, selecione a primeira nota, use Shift + clique nas seguintes e arraste o acento sobre qualquer uma delas. Ctrl + Z desfaz a operação inteira.
4. A lupa ou Ctrl + K abre a pesquisa. Busque “anacruse”, “clave fa” ou “sfz”. Na lista, ↑ e ↓ percorrem os comandos e Enter aplica o resultado. Use → para ir à estrela e ← para voltar ao comando. Na coluna das estrelas, ↑ e ↓ mudam de linha e Espaço adiciona ou remove o favorito. A seta para cima na primeira linha volta ao campo de pesquisa. Para completar o termo, continue digitando com o foco em um resultado ou em sua estrela. Delete ou Backspace devolve o foco ao campo sem apagar o termo nem a nota. No campo, as duas teclas editam a pesquisa normalmente. No computador, Alt + clique também alterna o favorito. Com o foco no símbolo, use Alt + Enter para adicioná-lo ou removê-lo sem aplicar a ferramenta.
5. Em **Texto**, use o hífen para dividir sílabas e o sublinhado para prolongar a sílaba anterior. Em **Técnica**, use **Cabeça em X** para a grafia de percussão. A alteração gráfica conserva a altura de reprodução.
6. Em **Página**, duplique ou mova um exercício. O primeiro exercício que passa para outra folha aparece nesse painel. Em **Exportar**, abra **Ver prova** para conferir a folha antes de gerar o PDF.

No macOS, use Command nos atalhos que indicam Ctrl. Atalhos reservados pelo sistema ou pelo navegador podem exigir a lupa ou o botão equivalente.

## Da leitura ao ensaio

- Para ler sem escrever, navegue com Tab e as setas. Enter abre o evento em foco e Esc volta à pauta. Para escrever, use N e confirme a entrada. Ctrl + G leva ao compasso e tempo desejados.
- Em **Instrumentos**, crie o dueto de flauta e clarinete em Si bemol. Confira o mesmo som real nas duas pautas. Dó4 real aparece escrito como Ré4 no clarinete. Trocar a vista conserva a altura de reprodução. A [parte e a grade](qa/diagramacao.md) compartilham os eventos, com quebras independentes.
- Ao ajustar [cordas e afinação](qa/cordas.md), escolha entre conservar o som e conservar a casa. Na [percussão](qa/percussao.md), confira a voz de destino. A legenda e a pré-escuta preservam a revisão.
- Em **Mixagem**, confira as casas, os saltos e o trecho. Se houver uma indicação inacessível, use o aviso para ir à posição correta. A [ordem de execução](qa/contexto-de-saltos.md) identifica a posição na grade quando a numeração impressa recomeça.

## Conferir antes de entregar

1. Abra **Exportar** e escolha **Baixar** ou **Google Drive**. Escolha a grade, a parte ou o exercício. Um projeto `.solano` conserva a obra completa.
2. Para o PDF, confira as páginas em **Ver prova**. **Ir para a pauta** leva ao evento do aviso. Use Enter para ler e **Voltar à prova** para recuperar o exercício e a parte.
3. Para o MP3, confira os timbres e a mistura. A contagem inicial e o metrônomo são opcionais. O MIDI convencional reserva o canal 10 para a percussão. Se o conjunto exceder os canais disponíveis, confira e autorize a divisão em ZIP.
4. Em **Conferir arquivo e tamanho**, escolha o formato e use **Preparar arquivo**. A prévia usa o aparelho. Confira nome, tamanho e revisão e confirme o envio ou o download. Se mudar as opções ou a pasta, prepare a cópia novamente.
5. Se o envio falhar após gerar o arquivo, abra **Última exportação** para baixar a mesma revisão. Repetir uma entrega conserva o destino do pedido. Veja [destino e retomada](qa/destino-drive.md).

## Celular

A bandeja inferior deixa a pauta e o indicador de compasso, tempo e voz acima dos controles. Toque em **Escrita** para fechar ou recuperar a bandeja. A pauta recebe menos compassos por linha. A impressão usa a organização A4 de quatro compassos por sistema.

Ao girar o celular, a estrela de favoritos fica junto à lupa. Na horizontal, a partir de 568 px de largura e até 920 px, as nove durações cabem ao lado de **Notas** e **Pausas** em telas de até 600 px de altura. Nas telas menores, deslize sobre a bandeja ou use a lupa. A busca conserva o texto durante o giro.

<img src="qa/editor-celular.png" alt="Aba Técnica em uma tela de 390 pixels" width="390">

## Onde ficam os dados

As alterações são gravadas neste navegador. Favoritos e posição das paletas ficam fora da partitura. Se outra aba salvar a mesma obra, a aba atual oferece uma cópia. Faça download de um arquivo .solano para preservar o trabalho antes de limpar os dados do navegador. A biblioteca local depende da disponibilidade do armazenamento no navegador, especialmente em arquivos abertos pelo disco.

Consulte o [registro da integração](qa/integracao-p0.md) e os [limites do piloto](qa/decisao.md).
