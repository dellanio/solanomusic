# SM-36 · Trocar o instrumento e organizar a grade

Acesse **Instrumentos**. Se a grade tiver mais de uma parte, confira a **Parte ativa**. A troca altera o instrumento da parte inteira. Para indicar quem toca um trecho, use [Músicos e trocas](musicos.md).

## Conferir a leitura

1. Em **Formação**, escolha **Editar instrumento ativo**. Busque o novo instrumento e confira o nome, a clave e o número de pautas na prévia.
2. A opção inicial **Manter a altura real** conserva as alturas reais e altera a leitura conforme a transposição do instrumento. Ao passar de clarinete em Si♭ para flauta, o Dó4 real continua Dó4. A leitura passa de Ré4 a Dó4.
3. Escolha **Manter a escrita e alterar o som** para ouvir Ré4 na flauta mantendo o Ré4 escrito. A diferença dos dois deslocamentos de escrita é aplicada uma vez a cada altura, incluindo acordes e apojaturas. A prévia informa a primeira altura, a variação em semitons e quantas armaduras e cifras mudam. Os exemplos de altura usam nomes cromáticos. Confira a grafia final na pauta.
4. Leia os avisos, marque **Confirmo a troca** quando aparecer e use **Confirmar**. Mudar o destino ou a opção de altura exige nova confirmação. **Cancelar** conserva o estado anterior. A troca confirmada entra no histórico em um único passo.

A alteração sonora ajusta as armaduras explícitas e a armadura inicial de cada exercício, inclusive se o Dó maior inicial era implícito. A cifra reconhecida acompanha a variação, inclusive o baixo invertido. O texto livre e os diagramas ficam disponíveis para revisão. Letras, durações, ligaduras e vínculos com os músicos permanecem nas notas ou nos compassos de origem.

A prévia indica se uma altura está fora da extensão sugerida e ainda dentro da absoluta. Outra contagem mostra as alturas que ultrapassam a extensão absoluta cadastrada. Esses limites são propostas sujeitas ao aceite musical. É possível confirmar o alerta. Alturas reais abaixo de 0 ou acima de 127 no MIDI bloqueiam a operação inteira, mesmo quando a primeira nota seria válida.

Se o destino admite TAB, a digitação procura conservar cordas compatíveis, recalcula as casas e evita repetir uma corda no mesmo acorde. Confira a primeira posição impossível antes de aceitar os espaços em branco. Passar a um perfil sem TAB pede autorização para retirar a digitação salva. Um golpe sem vínculo compatível bloqueia a troca. Para remover uma pauta auxiliar, devolva as notas cruzadas à pauta de origem e transfira o conteúdo que seria perdido.

## Cadastrar um instrumento ausente

Em **Instrumentos**, escolha **Adicionar instrumento à grade**. Digite o nome em **Buscar instrumento**. Quando a busca deixa de encontrar opções, o cadastro sugere o texto completo em **Nome**. É possível também escolher **Criar instrumento…** diretamente.

- Edite **Nome** para substituir a sugestão. A partir dessa edição, mesmo que o campo esteja vazio, ele deixa de acompanhar a busca enquanto o cadastro estiver aberto. Voltar a um instrumento da lista encerra o cadastro e descarta os campos não confirmados.
- Use até 80 caracteres para o nome novo. Uma busca longa pede revisão antes de confirmar. Confira a abreviação proposta na partitura ou escreva uma abreviação própria.
- Defina a clave, as linhas da pauta, a extensão e os semitons acima do som real. Escolha **Somente notação** para escrever sem áudio ou **Síntese aproximada** para ouvir uma aproximação. Confirme e reabra a obra para conferir o resultado.

Veja o preenchimento no Chromium em [360 px](telas/nome-instrumento-360.png) e [1440 px](telas/nome-instrumento-1440.png).

## Reutilizar um perfil

Em **Perfis pessoais**, dê um nome ao instrumento ativo e escolha **Salvar perfil atual**. Para guardar uma nova afinação ou um novo mapa, aplique antes a edição à obra. A cópia ganha identificador próprio. Procure pelo nome, com ou sem acentos, para usá-la na troca ou em **Adicionar instrumento à grade**. Confira a indicação **pessoal** no seletor.

O cadastro fica no navegador. Na edição local, outras pessoas que usam o mesmo perfil do navegador podem ver as cópias. As contas em um dispositivo de confiança usam áreas distintas. Uma conta em dispositivo compartilhado ou um contexto ainda indefinido não lê nem grava o cadastro. Essa divisão controla o acesso na interface, sem criptografar os dados do aparelho. Limpar os dados do navegador pode remover o cadastro. Cada área admite até 32 perfis e 1.000.000 de bytes de dados serializados. O nome deve ser único nessa área e conter até 80 caracteres.

**Remover perfil pessoal** pede confirmação. **Manter perfil** cancela a remoção. A tecla **Enter** no nome do perfil aciona o cadastro sem confirmar a troca do instrumento. As obras que já receberam o instrumento conservam sua cópia no arquivo `.solano`. Salvar ou excluir no cadastro independe do histórico da partitura. Se os dados do cadastro não puderem ser lidos ou validados, o aplicativo evita sobrescrevê-los e continua oferecendo a seleção da obra e do catálogo.

### O que acontece ao sair

- Ao sair de uma conta em aparelho de confiança, os perfis ficam disponíveis para a próxima entrada dessa conta no aparelho.
- Em uma sessão compartilhada, **Instrumentos → Perfis pessoais** avisa antes da saída. Ao sair, o aplicativo tenta apagar os perfis e modelos de formação daquela conta que possam ter sobrado de um uso anterior no navegador. Encerrar a conta também remove as duas coleções neste aparelho. A limpeza usa só o identificador da conta, sem carregar os cadastros. Um erro em uma coleção não impede a tentativa de apagar a outra.
- Se o navegador impedir a remoção, um alerta do navegador aparece sobre a página depois de encerrar a sincronização e as conexões da conta. Ele orienta a limpar os dados do site. A saída da sessão e o encerramento das conexões continuam independentes da falha no disco. Salve as obras locais antes de limpar os dados do site, pois essa ação pode atingir outros cadastros do mesmo navegador.

## Rever a ordem

Com duas ou mais partes, abra **Ordenar partes**. Arraste a alça para a posição numerada, toque no destino ou use **Subir parte** e **Descer parte**. Com foco na alça, ↑ e ↓ mudam a prévia. **Esc** ou **Cancelar movimento** descarta a proposta. **Enter** na alça ou **Aplicar ordem** move a parte inteira e registra uma alteração reversível. A pauta inferior do piano acompanha a superior. Aplique ou cancele a prévia antes de confirmar outra edição no painel.

Ao mudar a primeira parte, as quebras de sistema e página da grade acompanham o mesmo índice de compasso na nova referência. As decisões individuais continuam associadas aos identificadores de sua parte.

## Verificação

Na revisão do [PR #64](https://github.com/dellanio/solanomusic/pull/64), a digitação tecla a tecla parou em “Flautim d” nos dois tamanhos de tela. A [prova de navegador](../../tests/web/personal-profiles.browser.test.ts) passou com [ac0fc6e8](https://github.com/dellanio/solanomusic/commit/ac0fc6e81daa9799bebbc712392c8160d109817c). A reabertura conservou o nome manual, a clave de Dó na terceira, quatro linhas, os extremos MIDI 48 e 83, a transposição de dois semitons e o aviso de instrumento sem áudio. O perfil original permaneceu intacto.

A [prova do cadastro](../../tests/web/profile-lines.test.ts) expôs uma abreviação cortada no meio de uma clave musical e um nome de 81 unidades UTF-16 aceito a partir da busca. A correção [b0b5b082](https://github.com/dellanio/solanomusic/commit/b0b5b0829a85915fb10e309302a89033d11c4b4b) preserva os primeiros seis pontos de código e aplica ao nome novo o limite do campo. A validação de perfis já arquivados não mudou. Testes de interface e de arquivo não substituem a revisão musical dos 66 perfis.

Em um ambiente com as dependências e o Chromium de teste, execute `npm run check`, `npm run build` e `npm run test:web`. Os casos sintéticos estão nos arquivos `tests/web/instrument-change*.test.ts`, `tests/web/personal-profiles*.test.ts` e `tests/web/part-order.browser.test.ts`.

- A [prova da troca](https://github.com/dellanio/solanomusic/actions/runs/52277651356/job/161669787747) revelou mutação parcial antes de um erro de altura MIDI, a ausência de prévia e a necessidade de proteger a posição na pauta cruzada.
- A [prova dos perfis](https://github.com/dellanio/solanomusic/actions/runs/52277905400/job/161670634855) registrou a ausência de cadastro separado por conta e da ação de salvar no painel.
- A [prova da ordenação](https://github.com/dellanio/solanomusic/actions/runs/52278317900/job/161672022369) registrou a falta dos destinos numerados e da prévia com teclado.

No [job 161678796635](https://github.com/dellanio/solanomusic/actions/runs/52280340642/job/161678796635), passaram 686 testes da etapa principal e 84 de navegador. Esses totais incluem 6 testes da lógica de troca, 3 do cadastro e 5 de navegador desta frente. O ensaio confirmou a gravação de uma troca em um único passo reversível, a recuperação da obra após excluir o perfil, a rejeição de uma soltura fora do destino e a recuperação das quebras da grade após desfazer, refazer e reabrir. A inspeção das capturas de 360 px mostrou uma contagem ambígua de extensão e o nome da flauta truncado no seletor de posição.

A [prova do ciclo de vida](https://github.com/dellanio/solanomusic/actions/runs/52281195325/job/161681642547) encontrou uma chave residual do dono, uma falha de remoção sem retorno, o envio acidental do formulário principal ao usar **Enter** no nome do perfil e a contagem de extensão igual a zero. No [ensaio de erro de disco](https://github.com/dellanio/solanomusic/actions/runs/52281446274/job/161682479003), duas chamadas de saída fecharam o mesmo conjunto de serviços duas vezes sem gerar o aviso. A prova usa uma sessão simulada, sem autenticação, para verificar a ordem dos efeitos.

Na [medição com a fonte do Chromium](https://github.com/dellanio/solanomusic/actions/runs/52281804460/job/161683655538), faltaram 5,72 px para exibir o nome completo da flauta no seletor de 360 px, já descontada a área da seta nativa. O ajuste reservou uma linha inteira ao nome e deixou as ações de subir e descer abaixo do campo. A mesma verificação de largura continua no teste.

No [job 161687475492](https://github.com/dellanio/solanomusic/actions/runs/52282963413/job/161687475492), passaram a separação das contas, a eliminação de dados, o aviso de falha, o uso de Enter e a largura do nome. A captura da ordenação mostrou que o rodapé encobria parte dos botões da prévia. O [teste do aviso preventivo](https://github.com/dellanio/solanomusic/actions/runs/52283649766/job/161689712061) também detectou que o aparelho compartilhado ainda não explicava o descarte dos perfis antigos.

A [medição da sobreposição](https://github.com/dellanio/solanomusic/actions/runs/52284198752/job/161691528180) apontou 24,75 px cobertos pelo rodapé. Na [primeira correção](https://github.com/dellanio/solanomusic/actions/runs/52285399846/job/161695542645), a folga de 5,58 px ainda ficou abaixo dos 6 px necessários no ensaio. A instrução mais curta deixou os botões visíveis sem reduzir os alvos de toque ou a margem exigida.

Na [rodada final da implementação](https://github.com/dellanio/solanomusic/actions/runs/52286597531/job/161699495654), revisão `06488806585b8bc82f476681a5a491b0e8ab7eaa`, passaram 690 testes da etapa principal e 85 de navegador, incluindo os 13 testes de lógica e 6 de navegador desta frente. A revisão de imagens em 360 × 800 px confirmou o aviso de privacidade em `perfil-local-360.png`, a advertência de extensão e retirada da TAB em `troca-instrumento-360.png` e a prévia com os botões acima do rodapé em `ordem-360.png`. O teste do painel compartilhado examina a saída do componente nos quatro contextos de acesso.

Na [conferência em computador](https://github.com/dellanio/solanomusic/actions/runs/52288128503/job/161704664610), revisão `9a6f8168a5744f0ceef3a5e3e828bc2e309a4344`, a prova também registrou duas telas em 1440 × 1000 px. Em `troca-instrumento-1440.png`, o clarinete conserva o Ré4 escrito ao passar para a flauta, o som sobe de Dó4 para Ré4 e a cifra passa de C/E para D/F♯. Em `ordem-1440.png`, a prévia mostra a flauta passando da primeira para a terceira posição, com as duas pautas do piano na mesma parte. As duas imagens foram feitas antes da confirmação e os testes conferiram o resultado salvo em seguida.

### Aceite pendente

A revisão por músicos deve avaliar extensão, conforto da execução, equivalência da leitura, grafia enarmônica, digitação e clareza dos avisos. O ensaio com Chromium usa páginas locais e dimensões simuladas. O teste de remoção usa cadastros fictícios e falhas simuladas de armazenamento. Ainda cabe avaliar o uso com leitores de tela, aparelhos físicos e as políticas de retenção do navegador adotado pela escola.


[Pacote com as cinco capturas de computador e celular](https://github.com/dellanio/solanomusic/actions/runs/52288128503/artifacts/18046912697). O GitHub limita a retenção dos artefatos. Para reproduzir as imagens, execute os testes de navegador acima e abra os cinco PNG em `build/qa/`.
