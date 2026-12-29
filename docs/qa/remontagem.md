# SM-61 · Remontar o editor e substituir o codificador MP3

**29 de dezembro de 2026 · 0.6.0-alpha.1.** A [prova na revisão 02890461](https://github.com/dellanio/solanomusic/commit/0289046173d60e7c830619b2963883c94b500730) recompôs o editor a partir de uma seleção de fontes do Git, alterou a entrada do codificador em cópia temporária e verificou a execução da alteração no navegador. A revisão de distribuição continua aberta.

[Execução no GitHub](https://github.com/dellanio/solanomusic/actions/runs/52545141442/job/162572786420) · [Dados da prova](medicoes/remontagem-52545141442.json) · [Instruções incluídas na montagem](../../tools/qa/guia-remontagem.md) · [PR #55](https://github.com/dellanio/solanomusic/pull/55)

O [PR #66](https://github.com/dellanio/solanomusic/pull/66) inclui o gerador, as versões das ferramentas Python e os resumos das fontes no kit. O guia prepara a tabela com FontTools. A [prova automatizada de troca do codificador](../../tools/qa/prova-remontagem.mjs) preserva a alternativa somente com Node. A [comparação das duas compilações](tabela-pdf.md) registra o alcance da conferência. A [nova prova no Chromium](https://github.com/dellanio/solanomusic/actions/runs/52581792255/job/162700305433) confirmou o marcador apenas no editor modificado e a igualdade dos 774.896 bytes do MP3 estéreo.

## Procedência dos arquivos

O [preparador](../../tools/qa/remontagem.mjs) usa o commit do checkout. Seleciona o código do editor, a impressão, fontes, avisos, arquivos de versões e o teste sintético do codificador. Confere os objetos Git antes da cópia. Ignora mudanças locais. As 40 entradas do codificador passam pela validação do [inventário de origens](../../tools/qa/licenca-origens.json). A seleção não inclui exemplos de áudio do fornecedor, chaves, contas, arquivos de configuração local ou pastas de agentes.

O diretório gerado contém `editor/`, `codec/`, `ORIGEM.json`, `LEIA-ME.md` e `SHA256SUMS`. A conferência compara cada entrada com a revisão do projeto e a origem fixada. Um manifesto alterado junto com os arquivos não é suficiente para passar. O processo recusa sobrescrever o diretório de destino.

## O que foi executado

O [primeiro teste](https://github.com/dellanio/solanomusic/actions/runs/52544128226/job/162569274577) falhou ao importar o preparador ainda ausente. O teste seguinte identificou a falta da função que reserva o módulo recompilado. Os testes de integridade passaram com as 40 entradas reais, incluindo recusa de alterações, arquivo a mais, ausência e link simbólico.

A etapa isolada no Docker recompilou o JS em ambiente sem rede. A instalação das dependências e a coleta das fontes usaram rede. A prova só copia o módulo recompilado quando ele coincide com a dependência instalada. O editor foi reconstruído em outra pasta com instalação nova e passou no teste dos quadros MPEG antes e depois da troca.

No segundo build, o adaptador de teste delega a codificação ao módulo recompilado e emite um identificador ao construir o codificador. O [teste em Chromium](../../tools/qa/prova-remontagem.mjs) abre o editor sem rede, exporta a demonstração sintética nos dois builds e decodifica os dois downloads com Web Audio.

| Verificação do GitHub Actions | Resultado |
| --- | --- |
| Arquivos do editor e do codificador | 235 e 40 |
| Versão e tamanho do módulo ES | 1.2.7, 259.508 bytes |
| Identificador na exportação original e na adaptada | 0 e 1 ocorrência |
| Download MP3 | 774.896 bytes, idênticos nos dois builds |
| Áudio decodificado | 32,287 s, dois canais com sinal |
| Quadros do controle automatizado | MPEG-1 camada III, 44,1 kHz, 192 kbit/s, estéreo |
| Avisos do editor e da impressão | Mesmo conteúdo antes e depois da troca |

O identificador muda em cada execução, de modo que o SHA-256 do HTML adaptado também varia. O objeto `local` do registro usa dependências já instaladas e uma cópia do módulo instalado para ensaiar o procedimento. A prova da recompilação parte do objeto `compiler` da execução do GitHub. O MP3 e os avisos tiveram os mesmos resumos nas duas máquinas.

## Repetição

No GitHub Actions, o assunto do último commit do PR deve incluir `[remontar-mp3]` para executar a prova completa. Verifique o passo de recompilação no [workflow](../../.github/workflows/core.yml). Uma execução com esse passo pulado não comprova a remontagem.

Em uma cópia limpa do projeto com Node 24.24.0, prepare e verifique o material em um diretório novo.

```sh
npm ci --ignore-scripts --no-fund --no-audit --engine-strict
base="$(mktemp -d)"
node tools/qa/licenca-fontes.mjs coletar lamejs "$base/origem"
SM61_FONTES="$base/origem/fontes" node_modules/.bin/vitest run tools/qa/remontagem.test.ts tools/qa/licenca-fontes.test.ts
node tools/qa/remontagem.mjs preparar "$base/origem/fontes" "$base/material"
node tools/qa/remontagem.mjs conferir "$base/material"
```

Conserve o inventário e o resumo de `SHA256SUMS` por revisão. Confira a origem no checkout confiável e siga o guia da montagem em uma segunda cópia.

## Pendências

A prova usa material temporário, sem disponibilizar uma edição ao público. Antes de uma entrega, repetir para a revisão exata, revisar os avisos e as dependências, preservar o material e confirmar o acesso dos destinatários. Continuam pendentes a [auditoria de atribuição](licencas.md) e a [divergência histórica do fontkit](fontkit.md). A decodificação automática não substitui a escuta com instrumentistas.
