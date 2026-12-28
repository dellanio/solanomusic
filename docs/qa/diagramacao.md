# Conferir a grade, as partes e a prova de impressão

## Três decisões antes de imprimir

1. Escolha a vista na faixa acima da partitura. **Página** guarda tamanho da pauta, margens, papel, quebras, alinhamento vertical e distribuição de compassos por vista. A leitura contínua conserva os alvos de edição. Uma pausa agrupada só substitui o desenho na prova da parte.
2. Na grade, abra **Instrumentos da grade de estudo**. Desmarque quem ficará fora do PDF da grade e aplique. A lista segue a ordem da formação. As mãos do piano permanecem juntas. Para restaurar a grade inteira, marque todos novamente. A seleção de impressão fica no arquivo editável. O MP3 completo, a edição e o ZIP de partes avulsas mantêm todos os instrumentos.
3. Abra **Exportar → Ver prova** e escolha a folha, o exercício ou a parte. Se houver aviso, use o próprio botão do aviso para ir ao compasso, voz e tempo. **Voltar à prova** reabre o exercício e a vista. A conferência roda sobre o novo desenho depois que o diálogo ganha largura.

### O que se compartilha

Uma mudança na música ou na letra vale para todas as vistas. Para reposicionar uma cifra, um texto ou uma indicação, selecione a nota e use **Página → Posição da indicação**. Lado, deslocamento e visibilidade são exceções gráficas. Uma posição individual prevalece sobre a da grade. **Usar posição padrão** apaga só a exceção selecionada. Um desfazer restaura o ajuste anterior. Os marcadores de exceção e as ações de edição não são impressos.

A pausa de vários compassos respeita início de exercício, quebra manual, mudança de indicação, ensaio e sinais de repetição. A prova lê as duas mãos antes de condensar um intervalo de piano. A grade de estudo rejeita uma seleção vazia, referências a partes ausentes e duplicações. Uma revisão congelada continua usando a seleção que estava ativa no pedido.

### Como ler os avisos

| Situação | Ação |
| --- | --- |
| Página vazia, pauta ausente ou texto cortado | Voltar ao ponto, rever a quebra, as margens ou o texto. O download direto também verifica a presença das pautas e os limites da área impressa. |
| Glifo ausente | Conferir o caractere e o código Unicode. O PDF da vista não é entregue com caractere sem representação. Uma anotação oculta não entra nessa conta. |
| Colisão de texto ou de sílabas | O desenho separa indicações automáticas que dividem espaço. Uma posição manual permanece onde o músico a deixou. O aviso remanescente pode ser aceito para a vista atual. |
| Texto muito comprimido | Reduzir os compassos por sistema. O alerta usa como referência uma largura inferior a 70% da natural. As letras condensadas conservam a escala horizontal no PDF e no PNG. |
| Virada de página | Na parte individual, medir da última soltura ao primeiro ataque. Considerar todas as vozes das duas mãos. O teste diferencia ausência de pausa e repouso menor que uma semínima. A mudança de exercício não gera esse aviso. |

Os limites de 70% e de uma semínima são referências iniciais de diagramação. A velocidade, a dificuldade da passagem e a leitura do intérprete também influenciam a decisão. A análise geométrica cobre os elementos medidos. Ainda se deve conferir manualmente as curvas de ligadura, desenhos complexos, cruzamentos entre pautas e a facilidade de leitura em papel.

## Provas de controle

| Controle | Falha reproduzida e resultado |
| --- | --- |
| Duas vozes no mesmo tempo | As caixas de texto se sobrepunham em 6 px na prévia. O caso automático passou a manter distância não negativa. Na posição manual a colisão é indicada no compasso renumerado 35. |
| Parte do clarinete, segundo exercício | O caractere U+1F9ED impediu o PDF da parte. O salto chegou ao compasso 5, tempo 2, sem criar revisão. A volta reabriu o mesmo escopo. A flauta sem o símbolo continuou exportável. |
| Título de controle | Uma regra de teste restringiu a largura a 52 px para reproduzir corte dentro do papel. Antes, o download direto concluía mesmo assim. A saída passou a falhar com instrução. A correção do título libera o PDF. |
| Grade de estudo | Controle de três instrumentos. O leitor de PDF registrou uma página com o subtítulo da grade de estudo, piano, mão esquerda e clarinete. No editor continuam quatro pautas. |
| Sílaba comprimida | No PDF de teste, Poppler mediu o fim da palavra em 100,937821 pt e o começo da sílaba seguinte em 111,614173 pt. A separação foi de 10,676352 pt. |
| Repouso de piano | A mão direita deixou 1/16 antes da virada e a esquerda entrou depois de 1/8. O aviso identificou a pausa conjunta de 3/16. |

O inventário de caracteres compara os intervalos versionados às fontes de impressão. Recalcule com `node --import tsx tools/qa/proof-glyphs.ts` após rever a procedência de qualquer nova fonte. A verificação usa a ferramenta de desenvolvimento. O editor consulta os intervalos.

A revisão local `c9ff1c94fc` passou em 675 testes gerais com três reservados aos emuladores, 103 de interface, uma prova de layout e uma de referência. A bateria específica incluiu 31 verificações com os controles de colisão e de virada. O ambiente usou Chromium 158 em Linux, com toque emulado nos roteiros de celular.

```sh
npm run check
npm run build
npm run test:web
npm run test:layout
npm run test:reference
pdftotext -layout build/qa/grade-estudo.pdf -
pdftotext -bbox build/qa/condensacao.pdf -
```

As [capturas da prévia e dos alertas](https://github.com/dellanio/solanomusic/actions/runs/52299404007/artifacts/18051986918) e da [grade de estudo](https://github.com/dellanio/solanomusic/actions/runs/52299921412/artifacts/18051454920) foram produzidas em navegador. Os artefatos expiram conforme a retenção do repositório. As provas são reproduzíveis em `tests/web/print-layout.browser.test.ts`, `mark-placement.browser.test.ts`, `proof-warnings.browser.test.ts`, `colisoes.browser.test.ts` e `grade-estudo.browser.test.ts`. O aceite profissional e a prova em papel permanecem pendentes.

A [rodada completa](https://github.com/dellanio/solanomusic/actions/runs/52301077319) também passou nos três testes com emuladores. Consulte as [imagens conjuntas de computador e celular](https://github.com/dellanio/solanomusic/actions/runs/52301077319/artifacts/18051969322).
