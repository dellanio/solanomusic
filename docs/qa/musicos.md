# SM-36 · Distribuição de partes e troca de instrumento

[Perfis de lançamento e conferência em MIDI e PDF](perfis.md) · [Troca no dueto](telas/musicos-1440.jpg) · [Sobreposição em 360 px](telas/musicos-360.jpg) · [Associação na cópia](telas/musicos-copia-360.jpg)

## Conferir uma troca antes de aplicar

1. Abra **Página → Músicos e trocas**. Em **Músico**, escolha um registro existente ou crie um. Use uma identificação de função, como *Madeiras 1*, porque ela aparecerá na obra e poderá ser impressa.
2. Escolha a parte, os compassos inicial e final e os limites internos, em frações de semibreve. O fim é exclusivo. Para incluir o último compasso todo, deixe **Fim no compasso** vazio. A duração da anacruse vale como limite local.
3. Use **Ver prévia**. Confira entradas, instrumentos e pausas. Uma troca sem pausa recebe um aviso. Uma sobreposição bloqueia a aplicação e identifica o compasso e o início do conflito.
4. Confirme e aplique. Para indicar a troca, associe o mesmo músico à outra parte. Para redistribuir um trecho já ocupado, use **Liberar o intervalo** antes de atribuí-lo a outra pessoa. Cada aplicação cria uma revisão que se pode desfazer e refazer.

### Exemplo de leitura

Em uma grade de flauta e clarinete, o mesmo músico pode receber as duas partes se as notas de uma coincidirem apenas com pausas da outra. Se a flauta sustenta uma mínima no início de 4/4 e o clarinete ataca no quarto tempo, sobra 1/4 de semibreve para a troca. Se o ataque ocorrer no terceiro tempo, o vínculo é possível, com aviso de troca sem pausa. No segundo tempo uma sobreposição impede aplicar. As duas mãos do piano pertencem à mesma parte e podem soar juntas.

A indicação de troca aparece no primeiro ataque de outra parte. Quando duas pessoas alternam a mesma parte, a volta da primeira recebe nova identificação. Se ela também tocou outro instrumento durante o intervalo, a indicação registra a troca. O cálculo considera a duração escrita completa, inclusive pausas ocultas, anacruses, acordes e sustentações simultâneas em vozes distintas. Cada exercício começa novamente pela identificação do músico. A leitura percorre os compassos impressos uma vez. Ainda é preciso conferir com o intérprete os retornos de repetição, o andamento e o tempo físico de preparar cada instrumento.

## Dados e invariantes

- `score.players` registra até 256 identificações locais independentes das partes. Cada registro tem um ID e um rótulo de até 80 caracteres. Não há autenticação nem contato associado ao músico. Projetos antigos continuam válidos sem o campo.
- `measure.players` contém de 1 a 64 intervalos, ordenados, dentro do compasso e sem interseção na mesma parte. Cada intervalo tem somente `playerId`, `from` e `to`. As posições são frações reduzidas de semibreve. A pauta principal governa as demais pautas da parte. Uma segunda cópia do vínculo na pauta auxiliar é inválida.
- Uma nota intersectada por um intervalo precisa estar inteira nele. As pontas de uma ligadura ficam com o mesmo músico. O validador também confere vínculos carregados de arquivo e a região alterada por outro comando do editor.
- As notas mantêm IDs, voz, pauta, duração, alturas reais e marcações. A altura escrita no roteiro é a real acrescida do deslocamento do perfil. Associar um músico não gera nota nem trilha adicional. A comparação automática de MIDI e linha do tempo cobre o exemplo de ida e volta entre flauta e clarinete.
- `previewPlayer` lê a obra sem alterar a origem e entrega a cópia validada e o roteiro. `playerPlans` reúne todos os músicos. `playerPlan` consulta um ID. `playerCues` seleciona as indicações de uma parte em ordem de compasso e posição.

## Edições de compasso e cópia

| Operação | Consequência |
| --- | --- |
| Inserir | Um compasso em branco fica sem vínculo |
| Duplicar e mover | A cópia recebe IDs novos para compasso e eventos. O original e a cópia conservam os intervalos e o mesmo ID local de músico |
| Dividir ou levar o excedente da anacruse | Recortar os dois lados e recalcular a origem da segunda metade. Uma nota dividida conserva a ligação |
| Unir | Deslocar os intervalos da segunda coluna pela duração exata da primeira. Só se unem trechos contíguos da mesma pessoa |
| Mudar a métrica | Ampliar mantém o fim original do vínculo. Encurtar além dessa posição exige liberar o excedente, ainda que só haja pausas |
| Copiar trecho na própria obra | Reutilizar músicos locais e gerar novas referências de compasso e eventos |
| Copiar de outra obra | Exigir associação explícita dos músicos usados no trecho com registros existentes na obra de destino. Não inferir por nome ou coincidência de IDs |

A função `copyExercise` aceita um sexto argumento opcional `ReadonlyMap<string,string>`, do ID de origem ao ID local. Sem confirmação, trechos externos vinculados ficam bloqueados. A cópia interna usa o próprio projeto como origem e destino. O campo de procedência guarda somente ID da obra, revisão e compassos. As amostras usam funções fictícias.

## Trazer um trecho de outra obra

Em **Página → Exercícios da folha → Copiar compassos**, escolha um arquivo nativo com a mesma formação. Se o intervalo tiver vínculos, o seletor mostra uma origem numerada por músico, com os compassos e as partes correspondentes. Os nomes do cadastro de origem ficam fora dos controles. Para cada origem escolha um músico já cadastrado na obra atual. Até uma coincidência de IDs exige escolha manual. Se ainda não houver cadastro, use **Músicos e trocas** para preparar os vínculos locais.

Use **Simular cópia** antes de confirmar. A simulação prepara uma cópia independente da obra atual e confere os limites e as sobreposições no destino. Se dois intérpretes simultâneos forem associados à mesma pessoa, o aviso identifica o compasso que receberia o conflito. Ajuste a associação antes de prosseguir. Alterar as escolhas, os compassos ou o título invalida a confirmação. A gravação acontece apenas em **Adicionar como exercício**.

A leitura desse arquivo não abre outra obra na biblioteca. O projeto de destino mantém o cadastro local. Use **Usar esta folha** para abandonar a origem externa e voltar à cópia interna.

## Privacidade dos recortes e dos arquivos

O arquivo nativo da obra inteira conserva os identificadores e as funções cadastradas, mesmo quando alguém fica temporariamente sem parte. Os recortes de atividade ou de parte selecionam os registros referenciados no conteúdo restante. Ao recortar uma parte e em seguida um exercício, a segunda seleção pode deixar a lista vazia. Nesse caso o arquivo omite o campo opcional. O cadastro da obra original fica intacto.

| Saída | Informação que pode aparecer |
| --- | --- |
| MusicXML e MXL | Título, autoria, arranjo e conteúdo musical explícito, como textos e letras. A distribuição por músico fica fora do arquivo |
| PDF de uma parte | Identificação dos músicos daquela parte e indicação de troca na posição de leitura. A impressão usa o contexto de toda a grade para saber qual instrumento precedeu a entrada |
| PDF da grade | Identificações nas partes impressas. O rótulo aparece no papel |
| Pacote de PDFs | Cada arquivo segue o recorte da parte correspondente. O nome sugerido usa título, parte, instrumento e revisão |

Esta filtragem trata do cadastro de músicos. Ela não anonimiza o título, os créditos, os cabeçalhos, os nomes de instrumentos personalizados nem o texto escrito livremente na partitura. Confira esses campos e a prévia antes de compartilhar. Para o ensaio automático, todas as identificações são funções fictícias.

## Reproduzir as verificações

Com dependências instaladas e Chrome disponível, execute na raiz do repositório. A inspeção de texto e metadados do PDF requer o PyMuPDF do ambiente de teste preparado por `python tools/orca_setup.py`. Em ambiente local sem esse interpretador, o Vitest marca essa inspeção como ignorada. O CI exige a execução.

```sh
npx vitest run tests/core/instruments/players.test.ts tests/core/instruments/player-edits.test.ts tests/core/instruments/player-privacy.test.ts tests/core/instruments/player-return.test.ts
npm run build
npx vitest run tests/web/players.browser.test.ts tests/web/player-privacy.browser.test.ts tests/web/player-transfer.browser.test.ts
```

As [11 provas iniciais de domínio](https://github.com/dellanio/solanomusic/actions/runs/52268353993/job/161638831508) detectaram a falta da prévia e a recusa dos novos campos no leitor. As [duas provas iniciais de navegador](https://github.com/dellanio/solanomusic/actions/runs/52268985476/job/161640964944) detectaram a ausência da ação no menu Página.

O [job 161645857297](https://github.com/dellanio/solanomusic/actions/runs/52270448833/job/161645857297) aprovou as cinco provas de roteiro e as seis de edição estrutural. No [job 161649423122](https://github.com/dellanio/solanomusic/actions/runs/52271513766/job/161649423122), a 360 px, o bloqueio do conflito recebeu foco, permaneceu legível e permitiu cancelar sem gravar. A [prova de privacidade inicial](https://github.com/dellanio/solanomusic/actions/runs/52271661668/job/161649912430) encontrou três identificações em recortes que usavam uma só. A verificação de MusicXML e MXL já passou nessa etapa.

A [prova inicial do pacote PDF](https://github.com/dellanio/solanomusic/actions/runs/52272214801/job/161651748897) leu o título da parte, mas não encontrou a indicação de músico. No [job 161656149561](https://github.com/dellanio/solanomusic/actions/runs/52273546489/job/161656149561), passaram os testes de recortes, a leitura do MusicXML e do MXL, as duas provas de interface e a inspeção real do ZIP de três PDFs. O PyMuPDF conferiu o texto extraído, identificação local e metadados de cada arquivo. A captura da grade em 1440 px permitiu conferir as indicações acima das pautas. A [prova inicial de revezamento](https://github.com/dellanio/solanomusic/actions/runs/52272999312/job/161654347359) identificou a omissão da terceira entrada quando a primeira pessoa voltava à mesma parte.

O [job 161658951980](https://github.com/dellanio/solanomusic/actions/runs/52274392479/job/161658951980) confirmou o retorno do primeiro músico e expôs a disponibilidade indevida do botão de importação nos três cenários de associação. No [job 161663412799](https://github.com/dellanio/solanomusic/actions/runs/52275737907/job/161663412799), as etapas de núcleo e navegador passaram com as 16 provas de domínio e 6 de interface e impressão desta seção. A cópia exige decisão explícita, descarta a confirmação anterior quando os dados mudam e mantém a obra de destino intacta durante a simulação. A prova também confirmou que se pode desfazer, refazer e reabrir a obra depois da cópia.

### Aceite pendente

A revisão musical deve avaliar a viabilidade física da troca, a preparação necessária por instrumento, a leitura dos retornos e a legibilidade de várias entradas no mesmo sistema. Uma pausa positiva, mesmo pequena, não garante tempo suficiente. A inspeção de amostras sintéticas não substitui esse ensaio nem comprova o uso com todos os leitores de tela.
