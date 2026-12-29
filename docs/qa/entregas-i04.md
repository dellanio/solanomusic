# SM-56 · Retomada de PDF, MIDI e MP3 no Drive

A regressão I04 verifica se um músico pode baixar e confirmar a mesma entrega
depois que o Drive aceita os bytes e a autorização expira antes do recibo.
A partitura de controle tem três compassos de violão com vozes, acordes,
ligaduras e tablatura.

## Como reproduzir

Use Node.js 24, JDK 21 e Chrome ou Chromium com suporte à impressão isolada.
Se necessário, defina `CHROME_PATH` com o caminho do executável. Na raiz do
projeto com as dependências instaladas, execute os três casos em sequência.

```sh
npx --yes firebase-tools@15.40.0 emulators:exec --project demo-solano --only auth,firestore 'npx vitest run --no-file-parallelism tests/integration/continuity.browser.test.ts -t "I04 a tentativa"'
```

A [suíte de continuidade](../../tests/integration/continuity.browser.test.ts)
usa identidades sintéticas no Auth, Firestore local e a API do projeto. O
[ambiente do ensaio](../../tests/integration/continuity/environment.ts)
compila a página de impressão e aciona os processadores do serviço. O
[Drive de controle](../../tests/integration/continuity/drive-local.ts)
mantém os arquivos em memória e devolve HTTP 401 após o primeiro envio.

## Critérios verificados

1. Salvar a revisão 1 e escolher **Google Drive** em **Exportar**. Para MP3,
   exigir a confirmação dos timbres aproximados antes de habilitar a saída.
2. Recusar a primeira autorização. Autorizar na segunda tentativa e aguardar
   a expiração após o envio. Baixar a mesma revisão.
3. Renomear a obra, aguardar a revisão 2 e escolher outra pasta. Baixar de
   novo a entrega anterior. Conferir os bytes e o nome dos dois downloads.
4. Reconectar por gesto do usuário e verificar o recibo da revisão 1 no
   destino original, **Meu Drive**. Conferir que os três pedidos de
   autorização se restringiram a `drive.file`.
5. Comparar o nome e os bytes da única cópia no Drive com os downloads.
   Exigir o título original, o escopo `grade`, a revisão `r1` e a extensão
   correta. Conferir uma única tarefa, uma única execução do processador,
   uma leitura do arquivo na API e um envio. A última consulta deve usar o
   identificador da primeira.

| Formato | Tipo recebido da API | Assinatura conferida |
| --- | --- | --- |
| PDF | `application/pdf` | `%PDF-` |
| MIDI | `audio/midi` | `MThd` |
| MP3 | `audio/mpeg` | 11 bits iniciais de sincronismo de quadro MPEG |

## Evidência e limites

O primeiro ensaio aceitou MIDI e recusou PDF e MP3 com HTTP 422. A API
mínima de teste omitia esses processadores. A correção conecta a suíte aos
processadores já usados pelo servidor, sem mudar o serviço de produção.

Em 29 de dezembro de 2026, os três formatos passaram no controle local.
A execução usou Node.js 24.24.0, JDK 21 e Chromium 158.0.8127.0. O comando
`npm run check` passou com 1.055 testes e cinco casos ignorados nessa
configuração. O build passou. A suíte de emuladores executou 18 testes,
todos aprovados, em 144,64 s.

```sh
npm run check
npm run build
npx --yes firebase-tools@15.40.0 emulators:exec --project demo-solano --only auth,firestore 'npm run test:emulators'
```

A homologação com contas autorizadas do piloto ainda precisa repetir os
três casos no Drive real e conferir as permissões da pasta. O ensaio local
cobre a mesma sessão do editor. As verificações de fidelidade musical e
qualidade do áudio têm roteiros próprios.
