# SolanoMusic

Projeto de um editor de partituras online em português brasileiro para professores, músicos e arranjadores. O primeiro fluxo de uso reúne quatro exercícios em uma folha A4. Para o ensaio, o músico poderá adaptar partes, conferir a transposição e preparar arquivos para impressão e estudo.

## Documentação 2.0

| Material | O que consultar |
| --- | --- |
| [Especificação em PDF](docs/solanomusic-especificacao.pdf) | Pesquisa, concorrentes, requisitos musicais, arquitetura e critérios de validação. |
| [Plano de implementação](docs/solanomusic-plano.md) | Seis etapas, 63 tarefas e 22 casos de aceitação. |
| [Protótipo interativo em HTML](docs/solanomusic-interativo.html) | Paleta móvel, escrita e som real do clarinete, simulação de exportação e busca no relatório. |

## Como experimentar

[Baixe o HTML](https://raw.githubusercontent.com/dellanio/solanomusic/main/docs/solanomusic-interativo.html) e abra o arquivo em um navegador com JavaScript habilitado. A demonstração é independente e dispensa instalação. Use **Mover a paleta**, **Experimentar a pauta** ou **Simular exportação** no início do documento.

## Estado do projeto

A versão 2.0 se refere à documentação. As demonstrações ilustram decisões de interface. O editor completo, a reprodução, a geração dos arquivos, a autenticação com Firebase e o acesso ao Google Drive ainda fazem parte do plano de desenvolvimento.

A migração inicial prevê MusicXML. O suporte direto a arquivos do Encore e do Finale depende de testes de fidelidade por formato e versão.

## Continuidade do projeto

- O [registro técnico](docs/registro-tecnico.md) reúne decisões, ferramentas, resultados das verificações, limitações e o ponto de retomada do desenvolvimento.
- As [fontes editáveis](tools/documentacao/README.md) permitem regerar os três documentos, comparar a saída com esta edição e preparar uma cópia do plano compatível com o Superpowers.

## Configurar uma worktree no Orca

Com a cópia principal atualizada, use a configuração do repositório em [orca.yaml](orca.yaml). Nas configurações do repositório no Orca, habilite a execução do setup e selecione **orca.yaml only** como origem dos comandos. Deixe em branco o campo de script local. Autorize o comando se o Orca solicitar. O agente aguarda a conclusão da preparação da nova worktree.

O [script de configuração](tools/orca_setup.py) cria ou reutiliza uma `.venv` própria da worktree, instala as dependências de documentação e confirma as importações. Use Python 3.12 com suporte a `venv` e `pip`. Para rodar manualmente na raiz de uma worktree existente, use o comando disponível no computador.

| Sistema | Comando |
| --- | --- |
| macOS, Linux e WSL | `python3 tools/orca_setup.py` |
| Windows com o inicializador Python | `py -3.12 tools/orca_setup.py` |

Se `python3` não estiver disponível no Windows, selecione **Local only** no Orca e cole o comando de Windows no campo de script local. Não compartilhe a pasta `.venv` entre worktrees.

**Variáveis de ambiente** podem ficar em branco. Nesta etapa não há migrações de banco nem credenciais obrigatórias para Google, Firebase ou Drive. Em worktrees Git locais, o [arquivo de inclusão](.worktreeinclude) permite ao Orca copiar apenas o `.env.local` ignorado pelo Git, se ele existir na raiz da cópia principal. Reserve esse arquivo para configurações de desenvolvimento sem segredos. Use **Secrets** no Orca para valores sensíveis. Executar o script manualmente não copia arquivos de ambiente.

Para conferir os documentos depois da preparação, execute `.venv/bin/python tools/documentacao/gerar.py --conferir` em macOS, Linux ou WSL. No Windows, use `.venv\Scripts\python.exe tools\documentacao\gerar.py --conferir`. Consulte também a [documentação de worktrees do Orca](https://orca.dev/docs/model/orca-yaml) e a [configuração de variáveis e segredos](https://orca.dev/docs/model/secrets-and-environment).
