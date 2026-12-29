# SM-57 · Corrigir títulos na prova de impressão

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
