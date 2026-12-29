# Contribuir com o SolanoMusic

Confira o [progresso](docs/qa/progresso.md) e as [regressões obrigatórias](docs/qa/integracao-p0.md). Registre o alcance real dos ensaios e mantenha dados de teste sintéticos nas capturas.

Escolha uma tarefa do [plano](docs/solanomusic-plano.md) e indique o comportamento esperado. Use uma branch separada, fixe as dependências em `package-lock.json` e mantenha o TypeScript estrito.

1. Reproduza o problema com uma amostra própria ou autorizada e um teste que falhe pela razão prevista.
2. Aplique a mudança e execute `npm run check`. Se afetar o desenho, execute também as [provas no navegador](docs/qa/fase-1.md).
3. Abra uma proposta de alteração com o caso de uso, o resultado, as limitações e, se houver interface, capturas reais de computador e celular.

Não inclua material privado, credenciais, histórico de trabalho pessoal nem amostras de terceiros sem permissão. Para problemas sensíveis, siga a [política de segurança](SECURITY.md).
