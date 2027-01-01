# SolanoMusic

Editor de partituras em português brasileiro para escrever, preparar aulas e ensaiar com um conjunto. A obra abre localmente no navegador. A biblioteca online usa uma API autenticada e o acesso ao Google Drive é opcional.

## Studio 2 · Transcrição de MP3

Em **Biblioteca → Studio 2 · Transcrever MP3**, abra um dos três exemplos ou importe até 60 segundos de áudio. Arraste as abas para organizar o explorador, as propriedades, a revisão e o mixer. Use **Revisar no editor** para conferir a grade ou a parte selecionada antes de abrir uma cópia. O áudio fica no Studio. Para guardá-lo, use **Salvar** antes de sair.

O build gera `dist/index.html` e `dist/studio.html`. Mantenha os dois juntos para usar o Studio a partir do editor. O modo de uma parte usa Basic Pitch no navegador. A separação em seis categorias para novas gravações exige o [servidor local do Studio](studio/README.md). Veja os [resultados e limites dos testes](studio/ESTUDO.md).

## Editor web · 0.6.0-alpha.1

**Prévia para validação.** A [decisão de lançamento](docs/qa/decisao.md) separa os testes técnicos das provas que dependem de professores, músicos, dispositivos e contas reais. A integração do código na branch principal mantém o piloto fechado.

![Editor com escrita à esquerda, sinais à direita e folha A4 ao centro](docs/qa/editor-desktop.png)

Abra o exemplo **Estudos de ritmo** e escolha **Outra paleta**. Experimente manter **Notas** à esquerda e **Sinais** à direita. Selecione uma nota e escolha uma articulação. Use **Ctrl + K** para procurar um símbolo pelo nome ou **Alt + 1 a 8** para ir direto a uma aba. No celular, **Escrita** abre e recolhe as ferramentas.

Com Node.js 24.24.0 e npm, execute `npm ci --ignore-scripts` e `npm run dev`. Para obter um HTML portátil, use `npm run build` e abra `dist/index.html` no navegador. O editor salva as mudanças no armazenamento local do navegador. Antes de trocar de navegador, aparelho ou endereço, exporte uma cópia em **Projeto editável (.solano)**.

Clique em **SolanoMusic → Histórico** para guardar uma versão e restaurá-la como cópia. A opção **Preparar aula offline** na biblioteca da versão web compilada baixa o editor e a partitura em um ZIP. O ícone de nuvem abre a situação da conta e do Drive.

- [Como rever a grade, exportar arquivos e retomar uma edição](docs/qa/integracao-p0.md)
- [Guias para músicos e professores, migração, instalação e reversão](docs/entrega.md)
- [Estado de cada uma das 64 tarefas](docs/qa/progresso.md)
- [Biblioteca, histórico, cópia offline e configuração do Firebase](docs/conta.md)
- [Testes da fase 3 e pendências de homologação](docs/qa/fase-3.md)
- [Guia das duas paletas, das oito abas e dos atalhos](docs/editor.md)
- [Validação do editor e limites da fase 2](docs/qa/fase-2.md)
- [Prova do núcleo e comparação entre motores](docs/qa/fase-1.md)
- [Protocolo de entrevistas](docs/research/segmentos.md)

## Documentação 2.0

| Material | O que consultar |
| --- | --- |
| [Especificação em PDF](docs/solanomusic-especificacao.pdf) | Pesquisa, concorrentes, requisitos musicais, arquitetura e critérios de validação. |
| [Plano de implementação](docs/solanomusic-plano.md) | Seis etapas e adendo SM-64, 64 tarefas e 22 casos de aceitação. |
| [Protótipo interativo em HTML](docs/solanomusic-interativo.html) | Paleta móvel, escrita e som real do clarinete, simulação de exportação e busca no relatório. |

## Como experimentar o protótipo da especificação

[Baixe o HTML](https://raw.githubusercontent.com/dellanio/solanomusic/main/docs/solanomusic-interativo.html) e abra o arquivo em um navegador com JavaScript habilitado. A demonstração é independente e dispensa instalação. Use **Mover a paleta**, **Experimentar a pauta** ou **Simular exportação** no início do documento.

## Estado do projeto

A edição 2.0 identifica a documentação aprovada. O programa tem versão própria.

| Para fazer | Recurso disponível | Limite a verificar |
| --- | --- | --- |
| Adaptar uma aula | Até oito vozes por pauta, duas paletas, 171 comandos, exercícios independentes, letras, cifras e atalhos | A primeira nota em 90 segundos precisa de medição com pessoas. |
| Preparar um ensaio | Grade, partes vinculadas, piano, TAB, afinações, mapa de percussão e instrumentos pessoais | 66 perfis com controles técnicos. Os 128 da expansão continuam fora da seleção inicial. |
| Ouvir o arranjo | Percurso musical, trecho A–B, mistura completa ou atual, metrônomo e reprodução leve | Os timbres são aproximações. Falta avaliação instrumental. |
| Entregar a obra | PDF, MIDI tipo 1, MP3 estéreo, MusicXML, MXL e projeto editável `.solano` | Confira os alertas e a revisão antes de enviar. |
| Recuperar material | Histórico da conta, rascunhos, cópia no Drive e pacote para aula offline | Autenticação e armazenamento testados em ambiente controlado. Homologação com Google pendente. |

Para migrar do Encore ou do Finale, preserve o original e gere uma cópia MusicXML ou MIDI em um aplicativo compatível. A leitura direta de [Encore](docs/research/enc.md) e [Finale](docs/research/musx.md) está desativada. Leia as [diferenças conhecidas de intercâmbio](docs/qa/musicxml-integridade.md).

## Continuidade do projeto

- O [registro técnico](docs/registro-tecnico.md) reúne decisões, ferramentas, resultados das verificações, limitações e o ponto de retomada do desenvolvimento.
- As [fontes editáveis](tools/documentacao/README.md) permitem regerar os três documentos, comparar a saída com esta edição e preparar uma cópia do plano compatível com o Superpowers.

## Configurar uma worktree no Orca

Com a cópia principal atualizada, use a configuração do repositório em [orca.yaml](orca.yaml). Nas configurações do repositório no Orca, habilite a execução do setup e selecione **orca.yaml only** como origem dos comandos. Deixe em branco o campo de script local. Autorize o comando se o Orca solicitar. O agente aguarda a conclusão da preparação da nova worktree.

O [script de configuração](tools/orca_setup.py) prepara a documentação e os leitores de PDF e MIDI em `.venv` e instala o núcleo de acordo com `package-lock.json`. Use Python 3.12 com `venv` e `pip`, Node.js 24.24.0 e npm. O `npm ci` substitui as dependências da pasta `node_modules` da worktree. Para rodar manualmente na raiz de uma worktree existente, use o comando disponível no computador.

| Sistema | Comando |
| --- | --- |
| macOS, Linux e WSL | `python3 tools/orca_setup.py` |
| Windows com o inicializador Python | `py -3.12 tools/orca_setup.py` |

Depois de instalar o VexFlow, o Orca usa FontTools e Brotli para preparar as [fontes de impressão](docs/qa/tabela-pdf.md) em `build/fontes/tabela-pdf.json`. A compilação verifica o arquivo antes de usá-lo. Se a verificação falhar, confira as dependências e as fontes originais e repita a preparação. A instalação só com npm usa a mesma tabela compactada em tools/qa/tabela-pdf.br. A [auditoria histórica](tools/qa/historico/README.md) tem instalação e testes próprios.

Se `python3` não estiver disponível no Windows, selecione **Local only** no Orca e cole o comando de Windows no campo de script local. Mantenha `.venv` e `node_modules` separados em cada worktree.

**Variáveis de ambiente** podem ficar em branco. Nesta etapa não há migrações de banco nem credenciais obrigatórias para Google, Firebase ou Drive. Em worktrees Git locais, o [arquivo de inclusão](.worktreeinclude) permite ao Orca copiar apenas o `.env.local` ignorado pelo Git, se ele existir na raiz da cópia principal. Reserve esse arquivo para configurações de desenvolvimento sem segredos. Use **Secrets** no Orca para valores sensíveis. Executar o script manualmente não copia arquivos de ambiente.

Para conferir os documentos depois da preparação, execute `.venv/bin/python tools/documentacao/gerar.py --conferir` em macOS, Linux ou WSL. No Windows, use `.venv\Scripts\python.exe tools\documentacao\gerar.py --conferir`. Consulte também a [documentação de worktrees do Orca](https://orca.dev/docs/model/orca-yaml) e a [configuração de variáveis e segredos](https://orca.dev/docs/model/secrets-and-environment).
