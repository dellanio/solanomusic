# Fontes da documentação do SolanoMusic

Este diretório contém o texto editável, os exemplos de interface, os dados de pesquisa e os geradores da edição 2.0. A saída fica em `build/documentacao/`. Os arquivos publicados em [docs/](../../docs) permanecem intactos.

## Gerar e conferir

Use Python 3.12 com ambiente virtual e Node.js para verificar a sintaxe dos exemplos. Na raiz do repositório, em Linux ou macOS, execute os comandos abaixo.

```sh
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -r tools/documentacao/requirements.txt
python tools/documentacao/gerar.py --conferir
```

No Windows, use `py -3.12 -m venv .venv` e `.venv\Scripts\Activate.ps1` no PowerShell. Depois de instalar as dependências, a geração funciona sem conexão. Sem Node.js, a rotina avisa que pulou a conferência do JavaScript.

O comando com `--conferir` exige igualdade de bytes no Markdown e no HTML. Para o PDF, verifica páginas, dimensões, texto, links e renderização a 72 dpi. Metadados e credenciais de conteúdo podem mudar o arquivo binário sem mudar a página. Se a edição estiver sendo alterada, execute `python tools/documentacao/gerar.py` para gerar uma prévia sem compará-la à publicação anterior.

Para gerar apenas o plano, use `python tools/documentacao/plano.py`. O arquivo `solanomusic-plano.md` preserva os títulos em português. O arquivo adicional `solanomusic-tarefas.md` incorpora o prefixo `Task` exigido pelo leitor do Superpowers, por exemplo `### Task 03 · Inserir no tempo 3`. Use o número com dois dígitos. O anexo após a tarefa 64 reúne as regressões da entrega.

Os grupos iniciados com `@Adendo · ` em `tarefas.txt` integram o plano atual e a cópia de execução. O PDF e o protótipo em HTML preservam as 63 tarefas da especificação 2.0. Para atualizar o plano publicado, copie apenas `build/documentacao/solanomusic-plano.md` para `docs/` e rode os dois verificadores.

## Onde editar

| Arquivo | Conteúdo |
| --- | --- |
| [conteudo.txt](conteudo.txt) | Capítulos e especificação. O marcador `!tarefas` recebe as tabelas do plano. |
| [tarefas.txt](tarefas.txt) | Grupos de tarefas. Cada linha de tarefa reúne número, título, dependências, caminho, contrato, ação e aceite, separados por barra vertical. |
| [plano-introducao.md](plano-introducao.md) | Objetivos, amostras de teste e instruções de execução do plano. |
| [catalogo.json](catalogo.json) | Famílias de instrumentos, prioridade, candidatos e critérios de validação. |
| [referencias.txt](referencias.txt), [videos.txt](videos.txt) e [comentarios.txt](comentarios.txt) | Fontes externas e identificadores usados pelo relatório. |
| [paleta.html](paleta.html), [mock.html](mock.html) e [export.html](export.html) | Exemplos interativos da paleta, da pauta e da exportação. |
| [plano.py](plano.py), [renderweb.py](renderweb.py) e [renderpdf.py](renderpdf.py) | Montagem das tarefas, geração do HTML e diagramação do PDF. |
| [gerar.py](gerar.py) | Execução completa e comparação com a edição publicada. |

Em `conteudo.txt`, cada linha iniciada por `@` abre uma página e define seção, título e introdução. Use `##` em subtítulos, `^` para destaques e `|` para linhas de tabela. A primeira linha da tabela começa com as larguras relativas. Os códigos entre colchetes apontam para as fontes. As contagens validadas nos geradores correspondem à edição 2.0 e precisam ser revistas ao criar uma edição com outra quantidade de tarefas ou referências.

## Fontes tipográficas

As cópias locais de Inter e Lora usadas no PDF conservam as licenças SIL Open Font License 1.1 e os avisos originais. Consulte [Inter](fontes/inter/OFL.txt) e [Lora](fontes/lora/OFL.txt).
