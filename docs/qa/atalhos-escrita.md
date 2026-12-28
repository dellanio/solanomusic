# SM-10 · Escrita por teclado

## Atalhos na partitura

| Tecla | Efeito |
| --- | --- |
| N | Entrar no modo de escrita |
| Esc | Voltar à seleção na pauta ou cancelar a prévia aberta |
| 1 a 7 | Escolher semibreve, mínima, semínima, colcheia, semicolcheia, fusa ou semifusa |
| R | Alternar entre nota e pausa |
| Ponto | Alternar entre um ponto e nenhum |
| A, B, C, D, E, F, G | Abrir a prévia de Lá, Si, Dó, Ré, Mi, Fá ou Sol |
| Shift com uma dessas letras | Acrescentar a altura à nota selecionada no mesmo instante |

Escolher uma figura altera a ferramenta de entrada. A nota selecionada conserva a duração original. Na prévia **Inserir nota**, confira a altura na vista atual e ajuste a oitava pelas setas. A inclusão direta por Shift cria uma única alteração reversível. Repetir a mesma altura preserva o acorde.

Os atalhos ficam fora da composição de texto e não interceptam combinações com Ctrl, Alt ou Meta. A repetição automática de tecla é ignorada. Os comandos legados de navegação, seleção, desfazer e refazer continuam com seus próprios atalhos.

## Altura, tom e voz

A prévia considera a nota atual ou a última nota da mesma voz da pauta dentro do exercício. Prefere a oitava mais próxima e sobe em caso de empate. Sem referência, começa na oitava 4. A nova atividade reinicia também a armadura, mesmo em uma pauta auxiliar do piano e em folhas antigas sem título por exercício. Uma quebra de página preserva o contexto musical.

A armadura segue a vista real ou escrita. Em Dó maior real, um clarinete em Si bemol lê Ré maior. A tecla F nessa vista sugere Fá sustenido escrito, equivalente a Mi real. A conversão para som real acontece uma única vez ao incluir a altura.

Shift acrescenta uma altura acima da principal dentro da mesma extensão de doze semitons. A operação exige uma nota válida e recusa duplicidade, altura fora dos limites MIDI e golpes de percussão. Em TAB é preciso uma corda livre para a nova altura sem descartar a digitação atual.

## Provas

Os [testes iniciais](https://github.com/dellanio/solanomusic/actions/runs/52262066330) registraram a ausência dos comandos. A [rodada de integração](https://github.com/dellanio/solanomusic/actions/runs/52264303428/job/161625494906) aprovou cinco testes de domínio e três de navegador. Depois, a [prova entre exercícios](https://github.com/dellanio/solanomusic/actions/runs/52264551651/job/161626302027) mostrou que a nota anterior de outra atividade podia produzir Mi6 em vez de Mi4. Os dois casos adicionais e os oito originais passaram no [job 161631008067](https://github.com/dellanio/solanomusic/actions/runs/52265984509/job/161631008067). O registro é específico dessas provas.

Para repetir com Chrome disponível e dependências instaladas, execute na raiz do repositório.

```sh
npx vitest run tests/web/writing-keys.test.ts tests/web/writing-exercise.test.ts
npm run build
npx vitest run tests/web/writing-keys.browser.test.ts
```

As amostras são sintéticas. As provas não medem a fluência de digitação com diferentes layouts físicos de teclado nem substituem a revisão de músicos.
