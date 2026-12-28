# Piano em duas pautas

A [especificação](../../tools/documentacao/conteudo.txt) permite mostrar uma nota na pauta da outra mão sem trocar de voz nem mudar o que se ouve. O [núcleo](../../src/core/instruments/cross-staff.ts) trata a mudança como uma propriedade da nota. Ela fica no mesmo compasso e na mesma voz da pauta de origem.

## Conferência no editor

1. Abra uma parte com duas pautas e escreva um dó central na superior e um sol grave na inferior no mesmo tempo. Selecione o dó e escolha **Mostrar na outra pauta**.
2. Confira que o dó aparece uma vez, acima da pauta inferior, e que o sol continua na primeira linha. O primeiro tempo da pauta superior permanece ocupado pela nota.
3. Selecione o sol e depois a cabeça do dó na pauta inferior. A pauta lógica ativa deve voltar a ser a superior, mesmo que a cabeça esteja junto da outra mão.
4. Use **Mostrar na pauta original**. O dó volta à primeira linha suplementar inferior da pauta superior. Desfaça uma vez. Só o dó deve voltar à pauta inferior.
5. Abra uma cópia em `.solano`. Compare as alturas, o ataque e a duração com a versão anterior à mudança. Repita a transferência a partir da mão esquerda.

## Contrato do arquivo e do desenho

- Somente uma nota aceita `crossStaff: true`. A ausência do campo indica a pauta original. A marca vale para o acorde inteiro. Uma pausa não pode recebê-la.
- `canCrossStaff(project, staffId)` exige uma parte com exatamente duas pautas e o mesmo número de compassos. Duas partes independentes continuam separadas. Um piano de uma versão anterior pode usar o recurso mesmo sem o atributo `grand`.
- `setCrossStaff(project, eventId, other)` altera o rascunho da edição. O editor valida a grade e registra uma única revisão. A volta remove o campo. A identificação do evento, a letra, os sinais, a voz e os instantes permanecem na origem.
- `crossStaffMoves(part, index)` devolve a nota original, a pauta de origem, a de destino, o identificador da voz e sua posição. O índice do compasso e a posição da voz começam em zero. O destino depende da estrutura da parte, sem referência persistida a uma segunda pauta.
- `validateCrossStaff(score)` protege a grade de marcas sem contraparte. A transferência não cria outra nota para reprodução. A gravação e a seleção devem associar a cabeça movida ao identificador original.

## Provas e limites

A [primeira execução](https://github.com/dellanio/solanomusic/actions/runs/52255426349/job/161596266407) falhou nos cinco casos de domínio sem o módulo. Na [execução com o núcleo](https://github.com/dellanio/solanomusic/actions/runs/52256481374/job/161599727381), os cinco [testes de domínio](../../tests/core/instruments/cross-staff.test.ts) passaram. Eles cobrem acorde e notas simultâneas nas duas mãos, preservação dos campos e do arquivo reaberto, retorno à estrutura original, ligadura entre compassos com um ataque, cópia com novos identificadores das pautas e rejeição de destinos incompatíveis. A linha do tempo e os bytes do MIDI permaneceram iguais nas amostras comparadas.

A [prova de navegador](../../tests/web/cross-staff.browser.test.ts) verifica posição relativa às linhas, unicidade da cabeça, seleção após clicar na outra mão, persistência, retorno e desfazer. Na execução com o núcleo, ela parou na ausência de **Mostrar na outra pauta**. Após a integração gráfica, a [execução com os botões e as duas mãos ocupadas](https://github.com/dellanio/solanomusic/actions/runs/52258657085/job/161606856954) passou tanto no navegador quanto nos cinco casos de domínio. Na captura de 1440 px, o dó ficou acima da pauta inferior, com a mão direita selecionada, e o sol ficou na primeira linha da inferior. A prova mede os centros verticais das áreas de seleção contra a linha de referência. Ela não mede o alinhamento horizontal de todas as vozes.

O aceite visual ainda pede revisão por pianista. Confira colisões com vozes simultâneas, ligaduras, hastes, letras, impressão e leitura em tela pequena. A prova de um ataque ligado cobre a execução musical. A posição da curva na impressão exige revisão própria. A interoperabilidade da mudança visual com MusicXML também requer verificação separada.
