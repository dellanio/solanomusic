# SM-29, 31–33 e 56 · Recuperação de cópias no Drive

[PR #54](https://github.com/dellanio/solanomusic/pull/54) · [Base do intercâmbio](https://github.com/dellanio/solanomusic/pull/53) · [Decisão do piloto](decisao.md)

O objetivo é deixar o músico voltar à edição quando uma solicitação não termina e evitar confirmar um arquivo no lugar errado. O projeto e os arquivos de entrega mantêm pedidos separados. As reservas permanecem em memória durante a sessão. Sair da conta ou recarregar o editor não garante continuidade de uma reserva.

## Conferências por cenário

| Ocorrência | Comportamento verificado pelo teste | Controle |
| --- | --- | --- |
| A janela do Google não responde | O aviso libera o painel. Uma resposta tardia não conecta o Drive. É possível fechar, renomear a aula, salvar a revisão seguinte, baixar o projeto e conectar por outro gesto. | SM-29, I01 |
| O arquivo está em drive compartilhado | Tanto a abertura quanto a conferência de conteúdo indicam suporte a drives compartilhados. O arquivo deve estar acessível à conta autorizada. | SM-31, I11 |
| O Drive omite o resumo dos bytes | A leitura limita o volume ao tamanho declarado e confere novamente ID, versão e lixeira. Na retomada, o conteúdo também deve coincidir com o resumo da revisão enviada. | SM-31, SM-56 |
| O Drive aceita o envio e devolve 401 | Após novo gesto, procurar o pedido original. Quando uma pasta foi escolhida, comparar o identificador dessa pasta. Para Meu Drive, verificar também a consulta restrita à raiz pelo mesmo pedido, ID e versão. | SM-32, I04 |
| As duas consultas ainda estão vazias | Se houver 409 no ID reservado e o acesso direto localizar a cópia, manter o pedido pendente. Repetir a conferência quando a cópia estiver indexada. Não emitir recibo antecipado. | SM-32, SM-56 |
| A busca encontra o arquivo, mas o destino não confere | Avisar sobre a diferença. Só criar uma cópia com outro nome após escolha explícita. Preservar bytes e pasta da primeira cópia e o histórico na conta. | SM-33 |
| A busca é parcial, repetida ou paginada | Recusar resultados incompletos ou ambíguos e percorrer páginas vazias que indiquem continuação. | SM-32 |

O editor usa somente `drive.file`. A verificação de Meu Drive usa `'root' in parents` dentro do filtro do pedido. Ela não exige listar todos os arquivos da conta. Um recibo é uma observação da versão na conferência. Outra pessoa com acesso ao destino pode realizar mudanças depois.

## Prazos e tratamento de respostas tardias

O [consentimento](consentimento-drive.md) tem prazo de três minutos e a identificação da conta tem prazo próprio de 25 segundos. Após a conexão, listar os arquivos e conferir uma pasta escolhida admitem 25 segundos por operação. Abrir, enviar ou recuperar um arquivo admite três minutos por operação, incluindo a leitura da resposta. São limites de espera adotados nesta revisão. A exportação de áudio e o salvamento da revisão na conta têm ciclos próprios.

Ao exceder o prazo, o editor cancela a operação e mantém a sessão, a seleção e a reserva. O servidor pode ter aceitado o arquivo. Uma nova tentativa consulta o mesmo pedido. Uma resposta 401 de uma operação já cancelada não invalida a autorização vigente. O encerramento explícito da sessão descarta os pedidos.

## Provas desta revisão

A execução local de `check`, build e 81 testes isolados passou antes das duas ampliações de cobertura. A execução local completa dos emuladores foi interrompida com código 137. Os resultados posteriores devem ser consultados em [verificações do PR](https://github.com/dellanio/solanomusic/pull/54/checks).

- [Indexação atrasada](https://github.com/dellanio/solanomusic/actions/runs/52538778904) e [correção](https://github.com/dellanio/solanomusic/actions/runs/52539335992).
- [Casos de espera sem resposta](https://github.com/dellanio/solanomusic/actions/runs/52539823736) e [limite por operação](https://github.com/dellanio/solanomusic/commit/d0b1a4924df0a38ad60ee8d3e0d41e57e5ab932d).
- O ensaio do navegador grava `drive-espera-360.png` e `drive-espera-1440.png` em `build/qa/`. O trabalho `core` guarda essa pasta no artefato temporário `solanomusic-provas` do Actions.

## Reproduzir

Use Node 24.24.0, Chromium, Java 21 e as dependências do repositório.

```sh
python3 tools/orca_setup.py
npm run check
npm run build
node_modules/.bin/vitest run tests/web/drive
npx --yes firebase-tools@15.40.0 emulators:exec --project demo-solano --only auth,firestore 'npm run test:emulators'
```

Os testes em [Drive](../../tests/web/drive) controlam autorizações, relógio e respostas HTTP. Os [fluxos em Chromium](../../tests/integration/continuity.browser.test.ts) usam emuladores de Auth e Firestore, API de controle e [Drive em memória](../../tests/integration/continuity/drive-local.ts). Avançar o relógio exercita o encerramento da espera. Esse ensaio não mede a latência de uma rede real.

## Homologação externa

Com contas de teste e domínio autorizados, executar I01, I04 e I11 em dois aparelhos. Conferir autorização, negação, renovação, cópia em Meu Drive, pasta compartilhada, expiração após transferência e alteração pelo segundo aparelho. Registrar somente versão, plataforma, resultado e duração sem incluir endereços de e-mail, tokens, URLs privadas ou partituras. Falta essa prova para o aceite.

## Referências técnicas

[Drives compartilhados](https://developers.google.com/workspace/drive/api/guides/enable-shareddrives) · [Pastas e raiz](https://developers.google.com/workspace/drive/api/guides/folder) · [Consulta de arquivos](https://developers.google.com/workspace/drive/api/guides/search-files) · [Metadados de versão e conteúdo](https://developers.google.com/workspace/drive/api/reference/rest/v3/files)
