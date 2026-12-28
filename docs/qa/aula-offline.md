# Preparar uma aula sem rede

Abra **Minhas partituras** e escolha **Preparar aula offline** na Biblioteca. A edição aberta no instante do clique define o PDF e o projeto editável. Uma revisão mais recente na conta ou uma cópia anterior no Drive continuam onde estavam.

## Antes de sair

1. Confirme o título e o número da revisão em tela. Em uma obra protegida, mantenha a conexão até o fim do preparo.
2. Aguarde **ZIP preparado**. Essa mensagem indica que o navegador recebeu o pedido de download. Confira se o arquivo chegou à pasta de downloads.
3. Extraia o ZIP em um aparelho pessoal. Feche a aba, desligue a rede e abra **Partitura.pdf**. Confira o título, a primeira e a última página. Em uma folha de exercícios, confira também a ordem das atividades.
4. Para editar ou ouvir, abra **SolanoMusic.html**, escolha **Minhas partituras** e **Abrir .solano**. Selecione **Partitura.solano** na mesma pasta. O editor inclui as fontes e o sintetizador local.
5. Para guardar mudanças, use **Exportar** e **Baixar .solano**. Gere outro PDF se precisar de uma impressão atualizada. As instruções e a data de preparo ficam em **Como abrir.txt**.

Os quatro arquivos abrem sem login. Quem tiver acesso à pasta poderá ler e editar a cópia. Em um aparelho compartilhado, transfira os arquivos para um meio pessoal e remova a pasta e o ZIP ao sair.

## Se o preparo parar

**Cancelar preparo** interrompe a entrega. Uma transferência incompleta, uma versão diferente do editor ou um PDF de outra revisão impedem o download. Tente novamente quando a rede estiver estável. Se houve atualização do editor, preserve primeiro a edição aberta e recarregue a página.

Para uma obra protegida, a conta é conferida antes de baixar o editor e novamente após montar os quatro arquivos. Se a sessão vencer, entre de novo na mesma conta. Se já houver uma cópia baixada, abra **Partitura.pdf** para continuar a aula. O modo local dispensa autenticação.

## Reproduzir com material sintético

Execute com as dependências do repositório e o Chrome local. A suíte usa o servidor simulado do Playwright, bloqueia as demais origens e testa a identidade com respostas em memória. Nenhum teste exige login Google ou arquivo de aluno.

```sh
npm run build
npx vitest run tests/web/storage/lesson.spec.ts
npx vitest run tests/web/lesson.browser.test.ts tests/web/library.browser.test.ts
```

| Prova | O que conferir |
| --- | --- |
| Revisão congelada | Alterar o projeto original de r18 para r19 durante o preparo. O título do PDF, a identificação do projeto e o texto das instruções devem corresponder à r18. |
| Sessão | Recusar identificação vencida no início ou no fim, troca de conta e PDF de outra obra. Cancelar a espera pela identidade deve liberar a biblioteca sem aguardar a rede. |
| Transferência | Interromper uma requisição, simular falha de rede, página com conteúdo de uma sessão e resposta HTTP 200 truncada. Só a tentativa completa pode iniciar um download. |
| Reabertura | Verificar o conteúdo dos quatro arquivos. O editor deve ser idêntico ao HTML da compilação. Ler o PDF local, abrir o editor com a rede desativada e importar o projeto editável. |

### Capturas do fluxo

As imagens PNG ficam no artefato `solanomusic-provas` do trabalho `core`, em `build/qa` na execução local. As duas larguras são medidas em pixels CSS. O teste confere que o diálogo e o painel da biblioteca cabem na largura disponível.

| Estado | 360 × 800 | 1440 × 900 |
| --- | --- | --- |
| Transferência pendente e opção de cancelar | [Abrir 360 px](telas/aula-preparo-360.jpg) | [Abrir 1440 px](telas/aula-preparo-1440.jpg) |
| ZIP montado e orientação para conferir o PDF | [Abrir 360 px](telas/aula-pronta-360.jpg) | [Abrir 1440 px](telas/aula-pronta-1440.jpg) |

### Histórico de verificação

A [primeira prova](https://github.com/dellanio/solanomusic/actions/runs/52272917012/job/161654080829) encontrou o ZIP com três arquivos e a ausência de cancelamento. A [prova de sessão](https://github.com/dellanio/solanomusic/actions/runs/52274783996/job/161660254892) mostrou que uma resposta lenta impedia o cancelamento imediato. A [prova de transferência parcial](https://github.com/dellanio/solanomusic/actions/runs/52275527854/job/161662695035) encontrou uma resposta incompleta que o analisador HTML aceitava. Na [execução com a correção](https://github.com/dellanio/solanomusic/actions/runs/52276624084/job/161666365718), as nove provas de revisão e sessão e os dois cenários de navegador passaram. O teste de identidade usa contas sintéticas e não certifica o acesso de uma conta Google real.

A [prova de teclado](https://github.com/dellanio/solanomusic/actions/runs/52279328643/job/161675404607) mostrou que o foco ficava fora de **Cancelar preparo**. Na [nova rodada](https://github.com/dellanio/solanomusic/actions/runs/52280449369/job/161679168929), o Chrome conferiu as duas larguras, o espaço antes das outras ações, o cancelamento com **Enter** e o retorno do foco a **Preparar aula offline**. As capturas desta rodada registram o estado de transferência e a confirmação da entrega.
