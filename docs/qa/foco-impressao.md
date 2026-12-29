# SM-57 · Corrigir títulos na prova de impressão

## Voltar à prova após fechar o título

**29 de dezembro de 2026 · [PR #67](https://github.com/dellanio/solanomusic/pull/67)** · [Falha reproduzida](https://github.com/dellanio/solanomusic/commit/8ef7ead7c776297991b353cf740a4acff170fd3d) · [Correção](https://github.com/dellanio/solanomusic/commit/41bcdb6fbca16938eda7034fbe858aae893d7d11)

Em 1024 × 768 px, **Voltar à prova** ocupava três linhas e o contorno de teclado chegava ao limite da tela. A barra agora reserva a largura do rótulo e dos ícones nas telas acima de 920 px. A [captura após confirmar o título](telas/volta-prova-1024.png) mostra o botão em uma linha com o contorno azul completo.

O [teste de retorno](../../tests/web/foco-impressao.browser.test.ts) conta as linhas de texto, verifica o espaço disponível e a posição do botão na tela após Esc e Enter. Passaram os cinco percursos em 360, 720, 768, 1024 e 1440 px. Uma repetição local temporária do percurso da folha inteira em 920, 921, 1100, 1101, 1230, 1231 e 1280 px, com altura de 800 px, também passou. Estes ensaios de teclado no Chromium não medem o anúncio por leitor de tela.

## Do alerta à correção

Abra **Exportar**, escolha a folha inteira ou um exercício e selecione a grade ou uma parte. Use **Ver prova**. Quando faltar um caractere no PDF, o alerta distingue **Ir para o título da partitura** de **Ir para o título do exercício**. Selecione o aviso com Enter ou toque para editar o título indicado.

Esc cancela a edição. Enter confirma e grava uma revisão. O foco volta para **Voltar à prova**. Acione o botão para verificar a mesma parte e o mesmo exercício. Se houver outro erro obrigatório, o PDF continua bloqueado. Depois de corrigir o último, use **Baixar PDF**. Para desfazer a última edição, saia da exportação e use **Ctrl + Z**.

## Reprodução no navegador

A [prova automatizada](../../tests/web/foco-impressao.browser.test.ts) usa partituras sintéticas. Na revisão de origem, o alerta do segundo exercício desviava para a pauta, mesmo quando o botão indicava o título. O teste falhou nas quatro larguras que exercitaram o título do bloco. O controle do título geral continuou funcionando. Uma segunda falha ocorreu quando o título da partitura e o do primeiro exercício continham o mesmo caractere ausente no mesmo compasso.

| Percurso | Área em pixels CSS | O que verificar |
| --- | --- | --- |
| Teclado, exercício isolado | 360 × 800 e 768 × 1024 | Corrigir o segundo bloco sem mudar o título da obra ou a primeira atividade. |
| Teclado, folha inteira | 1024 × 768 e 1440 × 960 | Preservar a parte do clarinete e voltar ao mesmo escopo após cancelar e confirmar. |
| Teclado, título geral | 720 × 540 | Manter os dois exercícios intactos, cancelar sem gravar e desfazer a revisão inteira. |
| Toque emulado | 360 × 800 | Distinguir os dois alertas do primeiro compasso, corrigir um por vez e baixar o PDF. |

[Correção no computador](telas/titulo-exercicio-1440.png) · [Correção no celular](telas/titulo-exercicio-360.png)

A sessão usa Chromium 158, sem rede após a abertura da aplicação. O teste de teclado usa Tab, Enter, Escape e digitação no campo em foco. No controle de toque o teste preenche o campo por automação. O espaço de 720 × 540 corresponde à área útil de uma tela de 1440 × 1080 a 200%. A certificação de zoom nativo, leitura de tela e toque em hardware real continua pendente no [roteiro de acessibilidade](acessibilidade.md).

```sh
npm run build
npx vitest run tests/web/foco-impressao.browser.test.ts
```

## Resultado de 29 de dezembro de 2026

Com a alteração local sobre `aa840fd`, os seis casos novos passaram, incluindo download de PDF no último cenário. A análise automática do campo de correção em 360 e 1440 px registrou 15 regras aprovadas em cada largura, sem violações ou resultados inconclusivos nesses dois estados.

A compilação passou. O comando `npm run check` aprovou a tipagem e 1.055 testes, com cinco ignorados nesse grupo. Os sete arquivos de navegador de foco de impressão, avisos, navegação dos painéis, colisões, diagramação, exercícios e regressões do PDF somaram 32 controles aprovados, incluindo os seis novos.

## Títulos herdados e cabeçalhos a partir da página 2

A correção segue a origem do texto impresso. Em um exercício sem título próprio, **Ir para o título da partitura** abre o nome da obra. O sufixo automático com o número do exercício aparece apenas na prova. Se o exercício tiver um título, o aviso da prova isolada abre esse título.

A partir da segunda página, **Ir para o cabeçalho** edita o cabeçalho da grade ou da parte em prova, com o mesmo limite de 120 caracteres do painel **Página**. Deixe o campo vazio para voltar a usar o título naquela vista. Quando o cabeçalho já é herdado, o aviso abre a origem diretamente.

Na revisão [c8c1f599](https://github.com/dellanio/solanomusic/commit/c8c1f59984d47e786761cebe1136d44596125477), cinco percursos falharam antes da correção. Na primeira página do exercício isolado sem nome, o aviso indicava o título do exercício vazio. Na página 2, todos os avisos levavam à pauta. Os novos testes distribuem os cenários entre 360, 720, 768, 1024 e 1440 px. Eles comparam a revisão inteira após confirmar e desfazer a edição, incluindo os textos das outras vistas, a margem e a quebra de página.

Com a correção [2bef08e2](https://github.com/dellanio/solanomusic/commit/2bef08e23fd0d4d52414ea07fc824e3a8bab395f), a compilação passou. Os 11 controles de foco e os outros 26 dos seis arquivos relacionados passaram no Chromium 158. O axe-core 4.10.3 aprovou 15 regras em cada uma das duas telas de cabeçalho, sem violações ou resultados inconclusivos. As capturas usam teclado no navegador de teste.

[Cabeçalho da parte em 360 × 800](telas/cabecalho-360.png) · [Cabeçalho da grade em 1440 × 900](telas/cabecalho-1440.png)
