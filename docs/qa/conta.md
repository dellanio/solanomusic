# Biblioteca, privacidade e descarte

Em 28/12/2026, a [execução 52255414577](https://github.com/dellanio/solanomusic/actions/runs/52255414577/job/161596230532) no [commit 898b98ab](https://github.com/dellanio/solanomusic/commit/898b98ab6f3a7c4ac752c4434a89398d03a99553) concluiu 517 testes isolados, 35 do editor e três com autenticação e banco locais. O fluxo do navegador com conta sintética levou 87,9 s. Os 22 casos isolados de organização, lixeira, histórico, portabilidade e encerramento estão incluídos nos 517. As provas de emulador e a [recuperação entre duas instâncias](recuperacao.md) têm comandos próprios.

| Painel | Telefone emulado | Computador |
| --- | --- | --- |
| Obra favorita na pasta Ensaios, com busca sem acentos | [Biblioteca em 360 × 800](telas/biblioteca-360.jpg) | [Biblioteca em 1440 × 900](telas/biblioteca-1440.jpg) |
| Cópias confirmadas, dados e encerramento | [Conta em 360 × 800](telas/privacidade-360.jpg) | [Conta em 1440 × 900](telas/privacidade-1440.jpg) |

As quatro capturas mostram a interface compilada. A prova rola a área interna até o título da seção, preserva a composição da tela e verifica que o painel não exige rolagem horizontal. Em 360 px, role para baixo para ver os botões de **Meus dados**. A largura emulada não comprova o uso em aparelho físico.

## Como repetir

Use uma cópia de trabalho de teste com Node.js 24.24.0, JDK 21 e Chrome. Rode na raiz, sem credenciais ou arquivos de ambiente privados. A primeira execução pode baixar dependências, a CLI e os emuladores.

```sh
npm ci --ignore-scripts --engine-strict
npm run build
npx vitest run tests/api/privacy tests/web/privacy-cache.test.ts tests/web/privacy-close.test.ts tests/web/library-local.test.ts
npx vitest run tests/web/library-catalog.browser.test.ts
npx --yes firebase-tools@15.40.0 emulators:exec --project demo-solano --only auth,firestore 'npm run test:emulators'
```

O [teste do navegador](../../tests/integration/account.browser.test.ts) cria um HTML temporário sem carregar arquivos de ambiente, uma API restrita ao computador e uma conta aleatória em `example.com`. A autenticação Google é simulada. O carregador público de scripts de `apis.google.com` é usado para a janela do provedor. O teste não pede acesso ao Drive. Os PNGs de biblioteca e privacidade ficam em `build/qa/`. Para repetir manualmente, siga os três terminais do [guia de emuladores](../conta.md#ambiente-de-desenvolvimento) e utilize exclusivamente as identidades fictícias locais.

1. **Sem login**, salve a obra de demonstração com Ctrl+S. Em **Minhas partituras**, busque “CLARINETE”. Mova a obra para “Oficina”, marque a estrela e guarde as etiquetas “Prática, articulação”. Recarregue. A consulta “pratica articulacao” com a pasta e o favorito deve encontrar o original. Renomeie, duplique e baixe o original. O [teste local](../../tests/web/library-catalog.browser.test.ts) reabre o arquivo editável, compara notas e identificadores e mede o painel em 320, 360, 768 e 1440 px.
2. **Com a conta de demonstração**, marque o aparelho como pessoal e salve a revisão 1. Reabra após recarregar. Uma exportação de MIDI usa o ID da revisão. Quando a fila responde 503, a mesma edição pode ser baixada no aparelho.
3. **Simule uma interrupção** dos pedidos à API. Renomeie a obra para “Arranjo a recuperar”, recarregue e retome o envio. A revisão 2 deve ser aceita. Em duas abas, grave mudanças na mesma base. A revisão 3 fica no original e **Manter as duas versões** cria outra obra com a edição pendente.
4. **Nomeie a revisão 2** como “Revisão para ensaio” e restaure-a. O teste descarta a primeira resposta após a gravação e repete o pedido. A confirmação deve mostrar a revisão 4 uma única vez.
5. **Combine busca e filtros** na pasta “Ensaios”, com a etiqueta “São João” e a estrela. Confira uma miniatura para “sao joao”. Cancele o primeiro envio à lixeira e confirme o segundo. Restaure da lixeira e confira a mesma revisão 4.
6. **Na aba Conta**, limpe as cópias confirmadas e baixe o ZIP. Cancele o primeiro encerramento e saia da sessão. Confira que o título privado desapareceu nas duas abas. A prova entra de novo, exige `ENCERRAR`, confirma a identidade no emulador e verifica a resposta 200 e a volta à tela de entrada.

## Como o teste orientou a correção

A [primeira prova da lixeira](https://github.com/dellanio/solanomusic/actions/runs/52243022306/job/161556636433) registrou as falhas nos cenários de descarte, limpeza e isolamento. A [execução seguinte da API](https://github.com/dellanio/solanomusic/actions/runs/52245301858/job/161563869955) confirmou esses casos. A prova da biblioteca registrou ainda um excesso de 6 px no painel de edição a 320 px. Depois do ajuste do foco e da largura dos campos, o navegador mediu zero nas quatro larguras da prova local.

## Controles de integridade

| Área | Evidência e limites verificados |
| --- | --- |
| Isolamento e descarte | [Duas identidades no Firestore local](../../tests/api/firestore.emulator.test.ts) salvam obras com o mesmo ID. A segunda não pode apagar a primeira. O descarte remove a obra, blocos e recibos da titular. Ao encerrar, o token antigo recebe 401, a identidade deixa de existir e o conteúdo da outra conta permanece íntegro. |
| Prazo e falha parcial | [Lixeira](../../tests/api/privacy/trash.test.ts), [histórico](../../tests/api/privacy/history.test.ts) e [encerramento](../../tests/api/privacy/closure.test.ts) usam relógio controlado e falhas induzidas. Após 30 dias, a leitura por número de uma revisão expirada falha. A atual e as nomeadas permanecem nas obras ativas. Uma exclusão incompleta bloqueia acesso e pode ser retomada enquanto existir a identidade. |
| Portabilidade | A [prova dos ZIPs](../../tests/api/privacy/portability.test.ts) reduz a capacidade para um arquivo por volume e reabre dois projetos e um rascunho. Confere a ausência de credenciais, operações e dados alheios. A interface comporta até 64 arquivos e 16 MiB de conteúdo por volume, com manifesto de até 2 MiB. A lixeira aparece como lista. |
| Rascunhos e modelos locais | [Limpeza seletiva](../../tests/web/privacy-cache.test.ts) e [encerramento](../../tests/web/privacy-close.test.ts) conferem a separação por titular. Alterações pendentes impedem o encerramento neste perfil. O [índice local](../../tests/web/library-local.test.ts) preserva o projeto quando falta espaço para a miniatura. |
| Cópia de segurança | [Manifesto de revisões espaçadas](../../tests/api/privacy/recovery.test.ts) preserva a seleção explícita de r3 e r18 e rejeita arquivo ausente, invertido ou divergente. A recuperação entre dois pares de emuladores usa o manifesto anterior com revisões consecutivas. |
| Obra grande | Na [medição de escala](https://github.com/dellanio/solanomusic/actions/runs/52254141870/job/161592119406), 30 reaberturas por tamanho e destino conferiram revisão e SHA-256. Com 32 pautas, 300 compassos e 60 mil eventos, o p95 local ficou em 173,6 ms para gravar e 544 ms para reabrir. A medição usa o Chrome do executor. |

## Reabertura no editor web e no arquivo local

A [comparação de oito sessões](https://github.com/dellanio/solanomusic/actions/runs/52256184216/job/161598715395) abriu o mesmo HTML compilado em 360 px. Em cada sessão o teste escreveu duas estrofes, conferiu a revisão 2 e recarregou. Os registros `SM-18` capturaram o estado antes da inicialização do editor e após o desenho da pauta.

| Origem | Resultado observado |
| --- | --- |
| Arquivo aberto diretamente, `file:` | Três das quatro sessões preservaram a revisão. Em uma, a primeira leitura da nova página encontrou zero chaves em `localStorage`. O próprio teste reinseriu então a amostra inicial na revisão 0. A pauta apareceu sem estrofes, com fontes carregadas e sem erro de página. |
| HTTPS interceptado localmente | Quatro das quatro sessões reabriram a revisão 2 com os dois números de estrofe. |

A [preparação atual](../../tests/web/stored-project.ts) grava a amostra uma única vez em uma página vazia na mesma origem da aplicação. Cada recarga compara tanto a chave da obra ativa quanto o registro completo, inclusive a data, antes de examinar a música. O [teste de estrofes](../../tests/web/lyrics.browser.test.ts) passou na [execução 52257702897](https://github.com/dellanio/solanomusic/actions/runs/52257702897/job/161603722168) com quatro recargas consecutivas, duas delas com a rede desligada. O HTML foi entregue por uma rota local do teste nas quatro recargas. A prova preservou as notas, as letras, os melismas e os idiomas da voz.

Para repetir o controle atual, após compilar, rode `npx vitest run tests/web/lyrics.browser.test.ts tests/web/library.browser.test.ts`. A [segunda prova](../../tests/web/library.browser.test.ts) extrai o ZIP de aula, abre o editor pelo arquivo local sem rede e importa a partitura editável. A conclusão é específica das sessões observadas. Não há garantia de armazenamento durável em `file:`, nem comprovação de carregamento de um site remoto sem rede.

## Limites operacionais

A consulta da biblioteca recolhe até oito descartes vencidos e revisa até dois históricos elegíveis por vez. Consultar o histórico pode retirar até oito revisões vencidas da obra por chamada. As regras de acesso bloqueiam conteúdo vencido antes do término da remoção física. A rotina depende de consultas. Uma conta inativa ainda requer uma política operacional de descarte e de retenção dos backups externos.

Em ambiente real permanecem pendentes a homologação com contas Google e consentimento separado do Drive, a verificação em aparelhos físicos, a política de backups e o procedimento de atendimento a pedidos de exclusão que exijam intervenção. O ensaio não publicou o serviço nem utilizou arquivos de pessoas reais.
