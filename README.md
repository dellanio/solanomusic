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
