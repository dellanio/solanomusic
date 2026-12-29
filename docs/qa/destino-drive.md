# SM-29 a SM-34 e SM-56 · Destino e revisão no Google Drive

## Conferência antes de enviar

1. Entre no SolanoMusic e abra **Minhas partituras → Drive**. Recusar o primeiro pedido permite continuar trabalhando e salvar na conta. Conecte o Drive com a mesma identidade Google. O pedido separado solicita apenas `drive.file`.
2. Em **Escolher pasta**, selecione uma pasta que permita criar arquivos. Confira a conta, o destino e quem terá acesso à cópia. A pasta pode conceder acesso a outras pessoas. Cancelar a escolha conserva o destino anterior. **Usar Meu Drive** retorna à raiz.
3. Para uma obra editável, confirme o nome e a revisão em **Drive**. Se a obra tiver alterações pendentes, sincronize-a ou baixe um projeto local. Em **Exportar → Google Drive**, escolha o arquivo de saída e confira o destino no recibo.
4. Se perder a resposta de um envio, conecte novamente e confira o pedido original. Mudar de pasta depois da interrupção não redireciona aquele pedido. Criar outra cópia exige uma ação explícita. O novo nome identifica a cópia adicional.
5. Em **Conta → Salvamento**, compare o estado do aparelho, a última revisão da conta e a última entrega ao Drive confirmada na sessão. Sincronizar uma edição da conta não atualiza sozinho o arquivo do Drive.

## Configuração e limites

O seletor depende de `VITE_GOOGLE_DRIVE_CLIENT_ID`, `VITE_GOOGLE_PICKER_API_KEY` e `VITE_GOOGLE_PICKER_APP_ID`. Use o número do projeto Google no último campo. Os valores de cliente ficam visíveis no aplicativo compilado. Nunca inclua segredo OAuth ou chave administrativa. Sem configuração do seletor, o destino padrão continua disponível para a conta com Drive configurado.

O [seletor](../../src/web/drive/picker.ts) aceita uma pasta de cada vez. O [cliente](../../src/web/drive/index.ts) verifica a identidade, lê o nome e a capacidade de criar arquivos e verifica novamente a pasta antes do envio. Uma pasta escolhida precisa coincidir com a indicada no recibo. A ausência de permissão, a troca de nome, um atalho ou uma pasta removida interrompem a criação. Durante a validação, o envio fica bloqueado. A seleção e as reservas pertencem à sessão. Desconectar limpa os destinos conhecidos. Uma reautorização durante a mesma sessão pode retomar o pedido anterior.

A [conta](../../src/web/cloud/session.ts) só prepara a cópia da obra identificada pela sincronização ativa. Duas obras com o mesmo título e o mesmo número de revisão conservam identificadores distintos. O editor recusa uma revisão pendente, em conflito ou em gravação. Uma cópia movida para outra pasta não gera uma nova escrita automática.

## Como repetir

Use Node.js 24, Java 21 e Chromium. Ajuste `CHROME_PATH` caso necessário. O primeiro comando pressupõe as dependências instaladas.

```sh
npm run typecheck
npx vitest run tests/web/drive tests/web/storage tests/web/account.test.ts
npx --yes firebase-tools@15.40.0 emulators:exec --project demo-solano --only auth,firestore \
  'npx vitest run --no-file-parallelism tests/integration/continuity.browser.test.ts -t "SM-29/56|SM-34|I01 e I04"'
```

As [provas de pasta](../../tests/web/drive/folder.test.ts) conferem o manifesto da revisão 18, os três arquivos de conteúdo, a reabertura das quatro partes e a ausência de identificadores de autorização ou endereços de envio. As [provas da obra ativa](../../tests/web/drive/account-target.test.ts) abrangem duas obras de mesmo nome, troca de usuário e saída da obra. Os [percursos no navegador](../../tests/integration/continuity.browser.test.ts) geram capturas em `build/qa` nos tamanhos de 360 e 1440 px.

## Resultado de 29 de dezembro de 2026

O primeiro ensaio registrou quatro falhas. O editor oferecia um pedido de outra obra, aceitava a gravação e não identificava os dois casos de movimentação como alteração externa. Após o ajuste, passaram as 58 verificações do Drive. A prova posterior do manifesto passou também. O conjunto ampliado da conta, armazenamento e Drive teve 94 aprovações em 11 arquivos, com verificação de tipos sem erros.

| Controle no Chromium | Resultado observado |
| --- | --- |
| SM-29/56 | O envio ficou indisponível durante a consulta da pasta. Após cancelamento, o painel recuperou o foco. A cópia pendente manteve o destino original mesmo após escolher outra pasta. A saída MIDI usou o destino escolhido para ela. Capturas `pasta-drive-{360,1440}.png` e `pasta-exportar-{360,1440}.png`. |
| I01 e I04 | A recusa inicial preservou o uso da conta. A segunda tentativa foi interrompida após a gravação. A reconexão localizou a mesma cópia sem outra transferência. A partitura reabriu com os dados esperados. |
| SM-34 | Antes do ajuste a linha do aparelho mostrava somente a data. Com a correção, ao editar o dueto sem rede, o painel mostrou envio pendente no aparelho, revisão 18 na conta e 16 no Drive. A reconexão avançou a conta para 19, preservando a única cópia do Drive na revisão 16. Capturas `estados-drive-{360,1440}.png`. |

Foram executados dois testes em uma rodada de emuladores e o terceiro em uma rodada separada após a correção. Os demais foram excluídos pelos filtros dessas rodadas. Authentication e Firestore rodaram em endereços locais. A autorização Google, o Picker e a API do Drive usaram respostas de controle. Ainda faltam confirmar o consentimento com o projeto autorizado, a seleção de uma pasta real, o acesso em outro aparelho, as permissões herdadas e a recuperação após interrupção no serviço Google.
