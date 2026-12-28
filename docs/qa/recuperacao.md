# Auditoria de recuperação · SM-60

**Data inicial** 28 de dezembro de 2026  
**Responsável pelo ensaio** Engenharia do SolanoMusic  
**Ambiente** Node.js 24.24.0, Java 21, Firebase CLI 15.40.0, Authentication e Firestore locais, projeto `demo-solano`.

## O que o ensaio verifica

A prova utiliza uma obra criada para o teste, com quatro vozes, duas notas ligadas entre compassos, digitação individual das alturas do acorde, letra e quebra de página da parte. Os dois usuários de cada etapa são identidades fictícias geradas no emulador. O processo de origem termina antes de abrir o destino. Cada ciclo tem um diretório de serviço, uma porta de Authentication e uma porta de Firestore próprios.

A transferência é um **backup lógico das revisões editáveis**. Os únicos dados musicais comuns aos dois ciclos são dois arquivos `.solano` e um manifesto local com a ordem, o tamanho e o SHA-256 das revisões. O destino usa uma nova conta de demonstração. O ensaio não migra o cadastro de usuários, tokens, metadados de cobrança, tempos originais do banco, histórico de tarefas ou alterações ainda restritas a um navegador.

| Etapa | Verificação |
| --- | --- |
| Origem | Criar r1 e r2 pela API. Repetir cada operação após uma confirmação simuladamente perdida. Rejeitar a edição concorrente em base antiga. Baixar novamente r1 e r2 e comparar o conteúdo integral com cada projeto. |
| Destino vazio | Confirmar 404 para as duas contas antes de qualquer restauração. Recusar uma cópia ausente, adulterada ou trocada. Nenhuma dessas falhas pode publicar r1 sozinha. |
| Recuperação | Validar o manifesto inteiro, abrir cada arquivo e salvar r1 e r2 pela API da segunda instância. Comparar a revisão 2 com a cópia de origem. Recusar projeto, histórico e restauração pela conta alheia. |
| Falha controlada | Remover somente o primeiro bloco da r2 recém-criada no emulador de destino. Confirmar falha de leitura e preservação de r1. Introduzir um bloco inválido e confirmar nova falha. Reparar o bloco a partir da cópia íntegra e conferir r2. |
| Histórico | Restaurar r1 como r3 e r2 como r4. Comparar os projetos completos, incluindo IDs, vozes, vínculos de TAB, ligaduras e diagramação. Confirmar o histórico de quatro versões. |

A verificação de integridade detecta perda ou alteração acidental de arquivos. O manifesto local fica junto da cópia durante o teste. Ele não autentica a origem de um backup entregue por terceiros. O ensaio da restauração também não garante uma única transação para todas as revisões. Antes de retomar uma operação interrompida, confira o destino e use os mesmos IDs das operações confirmadas.

## Como reproduzir

Em Linux, prepare o repositório com `npm ci --ignore-scripts`, Node.js e Java 21. Execute os comandos na raiz, fora de qualquer sessão de emuladores já aberta.

```sh
npx vitest run tests/api/recovery.test.ts
npx --yes --package=firebase-tools@15.40.0 -- node tools/qa/recuperacao.mjs
```

A primeira preparação pode precisar dos pacotes do npm e do binário do emulador. O [script de reprodução](../../tools/qa/recuperacao.mjs) usa apenas o projeto de demonstração e conexões de dados em `127.0.0.1`. Ele inicia os processos com configurações temporárias, verifica o resultado de cada etapa e remove a pasta do ensaio no final. Não informe chaves, arquivos privados, conta de serviço ou tokens.

O [teste de integração de recuperação](../../tests/api/recovery.emulator.test.ts) é ignorado pela execução comum. A reprodução pelas duas instâncias requer o script acima. Os [testes do manifesto](../../tests/api/recovery.test.ts) podem ser executados sem o Firebase. Para os demais fluxos de conta e de navegador, consulte o [guia de emuladores](../conta.md).

## Cobertura dos casos de aceitação

| Caso | Evidência e limite |
| --- | --- |
| I01 | As provas do [cliente de Drive](../../tests/web/drive/client.test.ts) simulam recusa e autorização posterior. A biblioteca na API usa autenticação Firebase independente. Falta homologar o fluxo completo com o consentimento Google real. |
| I02 | O [caso no navegador](../../tests/integration/account.browser.test.ts) interrompe solicitações ao servidor e retoma o rascunho. Os testes de [dados locais](../../tests/web/drafts.test.ts) e [sincronização](../../tests/web/sync.test.ts) cobrem reenvio sem consumir alterações de outra conta. |
| I03 | As duas abas preservam mudanças em conflito. A API recusa a base desatualizada e aceita uma cópia escolhida pelo usuário. A origem deste ensaio também exige a rejeição da alteração tardia. |
| I04 | O [cliente de Drive](../../tests/web/drive/client.test.ts) recebe uma falha simulada de autorização depois do envio. Novo consentimento e o mesmo pedido recuperam uma única cópia. Falta repetir com o serviço real de homologação. |
| I05 | Duas identidades tentam acessar a mesma obra. A [API autenticada](../../tests/api/firestore.emulator.test.ts) e a [fila](../../tests/api/jobs/start.test.ts) conferem isolamento de revisão e download. A troca de sessão no navegador tem prova separada. |
| I11 | As duas instâncias conferem o conteúdo do arquivo e a criação de r3 e r4. A reabertura em outro dispositivo físico ainda requer validação. |

## Resultado de 28/12/2026

A [execução 52231729487](https://github.com/dellanio/solanomusic/actions/runs/52231729487/job/161520882638) confirmou as duas etapas e os quatro testes do manifesto. A origem concluiu as duas revisões, as repetições do pedido, o conflito e o download privado. No destino passaram a restauração, a verificação de isolamento, as falhas controladas, o reparo e o histórico de r1 a r4. As falhas esperadas do cálculo de percentis e do botão de PDF nesta mesma execução pertencem a SM-58 e SM-52.

## Critério de decisão

Aprovar o ensaio local exige integridade de todas as revisões, rejeição das cópias inválidas antes da primeira escrita, isolamento das contas e histórico recuperado sem duplicação. A liberação do serviço ainda depende das provas reais de consentimento, rede e dispositivos e de um procedimento de recuperação com retenção, controle de acesso e tempos medidos para a infraestrutura de homologação.
