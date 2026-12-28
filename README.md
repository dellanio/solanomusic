# SolanoMusic

Projeto de um editor de partituras online em português brasileiro para professores, músicos e arranjadores. O primeiro fluxo de uso reúne quatro exercícios em uma folha A4. Para o ensaio, o músico poderá adaptar partes, conferir a transposição e preparar arquivos para impressão e estudo.

## Editor web · 0.3.0

![Editor com escrita à esquerda, sinais à direita e folha A4 ao centro](docs/qa/editor-desktop.png)

Abra o exemplo **Estudos de ritmo** e escolha **Outra paleta**. Experimente manter **Notas** à esquerda e **Sinais** à direita. Selecione uma nota e escolha uma articulação. Use **Ctrl + K** para procurar um símbolo pelo nome ou **Alt + 1 a 8** para ir direto a uma aba. No celular, **Escrita** abre e recolhe as ferramentas.

Com Node.js 22.22.0 e npm, execute `npm ci --ignore-scripts` e `npm run dev`. Para obter um HTML portátil, use `npm run build` e abra `dist/index.html` no navegador. O editor salva as mudanças no armazenamento local do navegador. Antes de trocar de navegador, aparelho ou endereço, exporte uma cópia em **Projeto editável (.solano)**.

Clique em **SolanoMusic → Histórico** para guardar uma versão e restaurá-la como cópia. A opção **Preparar aula offline** na biblioteca da versão web compilada baixa o editor e a partitura em um ZIP. O ícone de nuvem abre a situação da conta e do Drive.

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
| [Plano de implementação](docs/solanomusic-plano.md) | Seis etapas, 63 tarefas e 22 casos de aceitação. |
| [Protótipo interativo em HTML](docs/solanomusic-interativo.html) | Paleta móvel, escrita e som real do clarinete, simulação de exportação e busca no relatório. |

## Como experimentar o protótipo da especificação

[Baixe o HTML](https://raw.githubusercontent.com/dellanio/solanomusic/main/docs/solanomusic-interativo.html) e abra o arquivo em um navegador com JavaScript habilitado. A demonstração é independente e dispensa instalação. Use **Mover a paleta**, **Experimentar a pauta** ou **Simular exportação** no início do documento.

## Estado do projeto

A versão 2.0 se refere à documentação. O editor 0.3.0 já permite escrever uma parte com até quatro vozes, ouvir uma prévia sintetizada, gerar MIDI e imprimir ou salvar em PDF pelo navegador. O login Google e o histórico da conta foram testados com os emuladores do Firebase. O cliente Drive foi testado com respostas simuladas. A ativação em um projeto real está pendente. Preparação de conjuntos e MP3 permanecem no plano.

A migração inicial prevê MusicXML. O suporte direto a arquivos do Encore e do Finale depende de testes de fidelidade por formato e versão.

## Continuidade do projeto

- O [registro técnico](docs/registro-tecnico.md) reúne decisões, ferramentas, resultados das verificações, limitações e o ponto de retomada do desenvolvimento.
- As [fontes editáveis](tools/documentacao/README.md) permitem regerar os três documentos, comparar a saída com esta edição e preparar uma cópia do plano compatível com o Superpowers.

## Configurar uma worktree no Orca

Com a cópia principal atualizada, use a configuração do repositório em [orca.yaml](orca.yaml). Nas configurações do repositório no Orca, habilite a execução do setup e selecione **orca.yaml only** como origem dos comandos. Deixe em branco o campo de script local. Autorize o comando se o Orca solicitar. O agente aguarda a conclusão da preparação da nova worktree.

O [script de configuração](tools/orca_setup.py) prepara a documentação Python em `.venv` e instala o núcleo de acordo com `package-lock.json`. Use Python 3.12 com `venv` e `pip`, Node.js 22.22.0 e npm. O `npm ci` substitui as dependências da pasta `node_modules` da worktree. Para rodar manualmente na raiz de uma worktree existente, use o comando disponível no computador.

| Sistema | Comando |
| --- | --- |
| macOS, Linux e WSL | `python3 tools/orca_setup.py` |
| Windows com o inicializador Python | `py -3.12 tools/orca_setup.py` |

Se `python3` não estiver disponível no Windows, selecione **Local only** no Orca e cole o comando de Windows no campo de script local. Mantenha `.venv` e `node_modules` separados em cada worktree.

**Variáveis de ambiente** podem ficar em branco. Nesta etapa não há migrações de banco nem credenciais obrigatórias para Google, Firebase ou Drive. Em worktrees Git locais, o [arquivo de inclusão](.worktreeinclude) permite ao Orca copiar apenas o `.env.local` ignorado pelo Git, se ele existir na raiz da cópia principal. Reserve esse arquivo para configurações de desenvolvimento sem segredos. Use **Secrets** no Orca para valores sensíveis. Executar o script manualmente não copia arquivos de ambiente.

Para conferir os documentos depois da preparação, execute `.venv/bin/python tools/documentacao/gerar.py --conferir` em macOS, Linux ou WSL. No Windows, use `.venv\Scripts\python.exe tools\documentacao\gerar.py --conferir`. Consulte também a [documentação de worktrees do Orca](https://orca.dev/docs/model/orca-yaml) e a [configuração de variáveis e segredos](https://orca.dev/docs/model/secrets-and-environment).
