# SM-22 · Entrar com Google na própria aba

Em **Conta**, use **Entrar com Google** para abrir outra janela. Se o navegador bloquear a janela, escolha **Entrar nesta aba**. Ao cancelar e voltar ao editor, a aba Conta informa que a entrada ficou incompleta. Feche o painel para continuar trabalhando na obra local ou tente a outra janela. A entrada não envia a obra para a conta nem pede acesso ao Drive.

## Como habilitar

1. Publique o editor em HTTPS no domínio autorizado do Firebase. Defina `VITE_FIREBASE_AUTH_DOMAIN` com o mesmo host do editor, sem protocolo nem caminho.
2. Configure os auxiliares de autenticação do Firebase no mesmo domínio. Em outro provedor de hospedagem, siga as [orientações para redirecionamentos](https://firebase.google.com/docs/auth/web/redirect-best-practices). Verifique se o caminho `/__/auth/handler` atende o Firebase em vez de devolver o HTML do editor. Cadastre o endereço HTTPS completo desse caminho nos redirecionamentos autorizados do cliente OAuth.
3. Confira o [login Google na Web](https://firebase.google.com/docs/auth/web/google-signin) e a [persistência das sessões](https://firebase.google.com/docs/auth/web/auth-state-persistence) antes de testar em homologação.

A opção requer a página principal, sem iframe, parâmetros de consulta ou fragmento. Fica oculta nos emuladores, com sessão ativa ou interrompida, fila de outra conta em memória ou edição local sem salvar. Antes de sair, o editor confere se a obra salva permanece ativa na mesma revisão. Se outra aba a trocou, use a janela separada. Se o navegador impedir a gravação temporária, a navegação é interrompida.

## Proteções e ensaio local

O marcador `solano:retorno-google` guarda em `sessionStorage` apenas a hora e a escolha de aparelho pessoal. O editor confere o provedor Google, a operação de entrada, a identidade atual do Firebase e o prazo de 15 minutos antes de abrir a biblioteca. A sessão fica em memória por padrão. Só a escolha explícita de aparelho pessoal permite persistência após a conferência.

- [Testes da sessão](../../tests/web/storage/redirect-login.test.ts) cobrem sucesso, cancelamento, falha, troca de conta, prazo, falha ao persistir, montagem repetida e preservação da fila em memória.
- [Teste no Chromium](../../tests/web/retorno-google.browser.test.ts) usa uma obra sintética e intercepta a navegação. O seletor e o SDK de autenticação são substituídos no pacote de ensaio. A prova compara os bytes da obra após cancelar, confere o título reaberto e tenta o pop-up. Também verifica o bloqueio quando outra aba trocou a obra ativa.
- Capturas do retorno em [360 px](telas/retorno-google-360.png) e [1440 px](telas/retorno-google-1440.png). O teste também cobre 768 e 1024 px e uma área útil de 720 × 540, equivalente a 1440 × 1080 a 200%. A equivalência de área não certifica zoom nativo nem dispositivos físicos.

Na execução local, os 20 testes dos quatro arquivos passaram e o TypeScript concluiu sem erros. Execute com Node.js 24 e Chrome instalado. Para um Chromium local, defina `CHROME_PATH` com o caminho do executável.

```sh
npm run typecheck
npx vitest run tests/web/storage/redirect-login.test.ts tests/web/storage/session-recovery.test.ts tests/web/reauth.test.ts tests/web/retorno-google.browser.test.ts
```

## Pendência de homologação I01

Em um domínio autorizado com o provedor real, cancelar a primeira tentativa, entrar na segunda e conferir a biblioteca correta sem solicitar Drive. Repetir com o botão Voltar, pop-ups bloqueados, armazenamento restrito e nas opções de aparelho pessoal e compartilhado. Confirmar a saída, reabrir o editor e verificar o isolamento com uma segunda conta. Fazer a prova em Safari, Chrome e Firefox, inclusive em celulares. Os controles locais não validam o consentimento Google, o domínio de produção ou o comportamento desses navegadores.
