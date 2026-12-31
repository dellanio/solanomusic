# SolanoMusic · Guia da prévia 0.6.0-alpha.1

**31/12/2026 · Uso técnico restrito.** A [decisão de lançamento](qa/decisao.md) continua fechada. O piloto com pessoas foi adiado. Guarde os originais e trabalhe em cópias.

## Primeira partitura para músicos

1. Em **Nova partitura**, escolha título e instrumento. O padrão tem oito compassos em 4/4 a 96 bpm.
2. Escolha a duração em **Notas**. Selecione o início do primeiro compasso, pressione uma letra de A a G, confira a oitava com as setas verticais e confirme com Enter. Por toque, use **Escrita** e toque na altura desejada sobre uma pausa.
3. Use Ctrl + K para buscar um sinal. Confira a voz ativa antes de aplicar. Ctrl + Z desfaz a operação. Para transpositores, alterne entre altura escrita e som real antes de revisar o resultado.
4. Reproduza o trecho, confira o início e o final e abra **Exportar**. Use PDF para impressão, MIDI para outra estação, MP3 para audição e MusicXML/MXL para intercâmbio de notação. O projeto editável é o arquivo `.solano`.
5. Abra o arquivo entregue e confira obra, parte, revisão e último compasso. Consulte o [manual de escrita e atalhos](editor.md) para detalhes das oito abas.

## Folha para professores

1. Em **Nova partitura**, marque **Folha de exercícios**. Escolha a formação e escreva o primeiro exercício.
2. Em **Página**, duplique ou reordene os exercícios e confira a numeração. Guarde uma versão no histórico antes de alterar tonalidade, letra ou cifra.
3. Em **Exportar**, selecione a folha inteira. Confira a prova A4, quebras, margem, texto e partes transpostas. Compare o PDF aberto fora do navegador com a prévia.
4. Para uma aula sem rede, use **Preparar aula offline** na biblioteca do editor web compilado. Extraia o ZIP e teste o HTML e o projeto no aparelho da aula. Ao terminar, baixe o projeto atualizado antes de fechar o HTML local.

## Cópias e recuperação

Consulte o [manual de conta](conta.md) para permissões, histórico, lixeira e pastas. A autenticação e a autorização do Drive são separadas. A sincronização automática faz parte da [validação SM-64](qa/execucao-autonoma.md). Até confirmar a revisão remota, mantenha o navegador aberto e baixe o arquivo editável antes de trocar de dispositivo. Se houver divergência, preserve ambas as cópias e compare o histórico antes de continuar.

Em aparelho compartilhado, deixe a persistência desmarcada. A edição em memória pode desaparecer ao fechar a aba. Ao sair, confira os downloads e o acesso à pasta de destino. O armazenamento no próprio navegador pode ser apagado pelo sistema ou pelo usuário. O histórico da conta e o arquivo no Drive têm ciclos de vida distintos.

### Sincronização opcional no Drive

1. Entre na conta e abra **Biblioteca → Drive**. Conecte o mesmo titular e autorize o envio de arquivos. Se preferir trabalhar localmente, mantenha a sincronização desligada.
2. Confira o destino e ative o salvamento automático. Na estrutura padrão, procure as obras de uma parte em **SolanoMusic / Minhas partituras**, os conjuntos em **Arranjos** e as folhas em **Exercícios**. Para os arquivos finais, use **Exportar** e confira o destino **Exportações** ou a pasta escolhida. A organização inicial da partitura pode continuar a mesma depois de alterar sua formação.
3. Aguarde a confirmação da conta e depois a do Drive. Se editar sem internet, preserve o rascunho. Ao reconectar, entre com o mesmo titular e confira a revisão e o horário. A última confirmação pode ser anterior à edição aberta.
4. Se a pasta sumir, o acesso expirar ou o espaço se esgotar, baixe o projeto, resolva o problema indicado e tente novamente. Em conflito, confira a versão externa antes de optar por outra cópia. Desligar novos envios não apaga o arquivo já enviado.

## Migração de acervo

| Origem | Como preparar a cópia | O que conferir depois de importar |
| --- | --- | --- |
| Encore | Preserve o `.enc` e uma prova impressa ou PDF. Em ferramenta que abra legalmente essa edição, exporte MusicXML se disponível. Use MIDI somente se aceitar reconstruir a grafia. | [Letra, articulação, quiálteras, vozes e transposição](research/enc.md). |
| Finale | Guarde o `.musx` e uma referência independente. Exporte MusicXML ou MXL em aplicativo compatível. Importe como cópia e examine os avisos. | [Compare contagens por parte, compassos 200, 201 e final quando existirem](research/musx.md). |

Os leitores diretos continuam desativados. Não renomeie extensões. Reabra a cópia salva como `.solano` e compare também as repetições, armaduras, cifras, altura real e partes. Se houver perda, mantenha o original e documente em quais compassos ocorreu.

## Instalação e infraestrutura

Use Node.js 24.24.0 e npm em uma cópia limpa do commit escolhido. Python 3.12 prepara a documentação e os leitores auxiliares. Para a suíte com emuladores, use Java 21, Firebase CLI 15.40.0 e Chrome ou Chromium acessível em CHROME_PATH. As instruções de instalação do [README](../README.md) detalham a preparação completa. Para o editor local, execute na raiz do repositório.

```sh
npm ci --ignore-scripts
npm run typecheck
npm test
npm run build
npm run preview
```

O build gera `dist/index.html` e `build/press/index.html`. O primeiro é o editor e o segundo atende ao serviço de impressão. Não coloque credenciais no HTML. O editor portátil não oferece login. Para homologar conta e Drive, siga a [configuração do domínio, API, Firebase e Picker](conta.md#ativação-em-um-ambiente-real). Use ambiente dedicado, origens HTTPS exatas e identidade de serviço com acesso mínimo. Nunca use a conta de produção na suíte de emuladores. Antes de usar um domínio de teste, faça a [pré-verificação de homologação](qa/homologacao.md).

## Checklist do candidato

- [ ] Identificar SHA da versão, revisão anterior, configuração sem segredos e resultados dos workflows. Regerar os documentos e conferir os 64 itens.
- [ ] Executar `npm run test:web` depois do build. Com Firebase CLI no PATH, executar `firebase emulators:exec --project demo-solano --only auth,firestore 'npm run test:emulators'` e depois `node tools/qa/recuperacao.mjs` fora dos emuladores. Registrar também falhas e casos condicionais.
- [ ] Verificar M01–M11 e I01–I11, formatos e [fidelidade do intercâmbio](qa/musicxml-integridade.md). Homologar as [condições externas](qa/pendencias-externas.md). A aprovação humana fica para a rodada futura.
- [ ] Conferir [inventário do servidor](../tools/qa/licenses-server.tsv), [componentes do editor](../tools/qa/licenses/packages.json), [avisos e direitos](qa/licencas.md) e [remontagem](qa/remontagem.md).
- [ ] Guardar artefatos imutáveis com somas de verificação, origem, configuração e relatório de restauração. Obter decisão explícita antes de publicar.

## Backup e reversão

Antes de mudar a versão, registrar a revisão ativa do editor, da API e da impressão. Guardar artefatos anteriores e uma cópia autorizada e isolada dos dados. Restringir leitura, definir retenção e conferir os resumos do manifesto por titular. Restaurar primeiro em destino vazio e comparar histórico, conteúdo e isolamento conforme a [prova operacional](qa/recuperacao-operacional.md). Anotar perda e duração efetivas.

Se houver sobreposição de dados, perda de acesso ou arquivo inválido, suspender a promoção e novos envios afetados. Conservar as filas e baixar as edições ainda não confirmadas. Retomar o conjunto anterior de artefatos e configuração somente após conferir compatibilidade de leitura dos dados novos. Não substituir a base ativa por um backup desatualizado. Se o formato tiver mudado, manter as gravações suspensas até conciliar as revisões em ambiente isolado. Repetir autenticação, edição, conflito, exportação e reabertura com dados sintéticos antes de restabelecer o serviço.

## Histórico e notas da versão

| Revisão | Alteração | Limite |
| --- | --- | --- |
| Base dcdac5f | Correção de validação da mixagem e leitura de identificadores de rascunhos antigos. Conferência do inventário de produção e dos lotes de acervo. | Persistem homologações de serviço, equipamento e distribuição. |
| Adendo SM-64 | Salvamento automático opcional no Drive em validação. Plano ampliado para 64 tarefas, com ensaios de queda, reconexão e conflito. | Sem comprovação em domínio real e sem coleta humana. Manter a classificação de prévia. |

A [matriz de execução](qa/execucao-autonoma.md) e o [progresso por tarefa](qa/progresso.md) descrevem as provas ainda necessárias.
