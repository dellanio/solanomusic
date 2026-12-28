# SM-57 · Acessibilidade, toque e teclado

**Resultado parcial.** [Execução em Chrome](https://github.com/dellanio/solanomusic/actions/runs/52236446823) com os cinco fluxos de [accessibility.browser.test.ts](../../tests/web/accessibility.browser.test.ts) aprovados. O job principal ainda continha testes de outras frentes em desenvolvimento. A meta WCAG 2.2 AA e a operação com leitor de tela continuam em avaliação.

| Cenário | Controle verificado | Regras aprovadas pelo axe | Verificação em aberto |
|---|---|---:|---|
| Criar dueto | Teclado até o clarinete, nota, altura escrita e som real | 25 | Contraste e leitura humana |
| Paleta | Um toque, sem arraste, aplicar e desfazer acento com a partitura em 200% | 23 | Contraste e leitura humana |
| Mixagem | Solo do clarinete, aceitar, cancelar e devolver foco | 18 | Leitura humana |
| Importar | Teclado, arquivo MIDI, grade de quantização e foco na revisão | 23 | Contraste e leitura humana |
| Exportar | Teclado até o download de MIDI | 21 | Contraste e leitura humana |

A análise com axe-core 4.10.3 reportou zero violações automáticas nesses cinco estados. Quatro retornaram a regra de contraste para conferência manual. A medição de luminância relativa de três pares da identidade sobre branco resulta em 13,22 para texto #123536, 6,60 para verde #00695E e 5,98 para azul de foco #005FCC. Esses cálculos cobrem apenas as cores sólidas indicadas. Verificar fundos mistos, símbolos, bordas, foco e estados de seleção em uso.

O roteiro de teclado usa Tab e Enter reais no navegador, com área de 720 × 540 e razão de pixels 2, equivalente ao espaço útil de 1440 × 1080 ampliado. O roteiro de toque usa 360 × 800 com entrada tátil emulada, separada dos controles de zoom da partitura. Confirmar também a ampliação nativa do navegador com o equipamento do piloto.

## Evidências de tela

[Dueto em 360 px](telas/dueto-360.jpg) · [Bandeja expandida](telas/dueto-360-aberto.jpg) · [768 px](telas/dueto-768.jpg) · [1024 px](telas/dueto-1024.jpg) · [1440 px](telas/dueto-1440.jpg) · [TAB e acorde](telas/tab-acorde.jpg) · [Exportar](telas/exportar.jpg). As imagens são de controles sintéticos executados no navegador.

## Navegadores e limites

[Firefox 153 e WebKit 26.5](https://github.com/dellanio/solanomusic/actions/runs/52233789040) concluíram a prova local, sem tráfego externo, com áudio ativo em 48.000 e 44.100 Hz respectivamente. Ambos geraram MIDI de 145 bytes e .solano de 13.469 bytes. [Dados dos leitores](medicoes/navegadores-ci-52233789040.json). Essa execução não comprova funcionamento no Safari de um aparelho Apple.

Repetir os cinco percursos em Chrome, Edge, Firefox e Safari, estável e anterior, Chrome Android e Safari iOS. Abrir com NVDA, VoiceOver e TalkBack com a participação de músicos que usam essas tecnologias. Para cada percurso registrar navegador, versão, leitor, dispositivo, foco inicial, anúncio de compasso/tempo/voz/altura, aviso de alteração, foco no cancelamento e possibilidade de concluir sem arraste. Incluir as duas paletas, busca, favoritos, alteração de parte, mudança de zoom, recuperação de erro e fila. Bloquear qualquer fluxo com controle indispensável inacessível, armadilha de foco ou perda de conteúdo.

Para reproduzir os controles, executar `npm run build` e `npm run test:web`. A pasta `build/qa` recebe os relatórios completos de verificações aprovadas, inconclusivas e reprovadas.
