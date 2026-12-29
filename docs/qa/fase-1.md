# Fase 1 · O que já é verificável

O núcleo executa sem navegador, login e banco. A interface posterior está documentada na [fase 2](fase-2.md). As tarefas abaixo correspondem ao [plano 2.0](../solanomusic-plano.md).

| Tarefa | Prova disponível | Limite |
|---|---|---|
| 01 | [Roteiro e critério de decisão](../research/segmentos.md) | Nenhuma das 12 entrevistas foi realizada |
| 02 | Frações reduzidas com intermediários inteiros exatos | Cada componente persistido deve caber em um inteiro seguro |
| 03 | Inserir no tempo 3 da voz 2, preencher o resto, apagar e ocultar pausas | A inserção só ocupa pausas, sem atravessar compassos |
| 04 | Desfazer e refazer inserção, remoção e visibilidade por operação | Pilhas locais em memória. Versões da biblioteca serão tratadas na fase 3 |
| 05 | Dó4 real, Ré4 escrito no clarinete em Si♭, mesma altura MIDI 60 | Rótulos cromáticos provisórios. Sem grafia contextual, reprodução ou arquivo MIDI |
| 06 | ZIP de ida e volta, vínculos, revisão congelada e diagnóstico de versão desconhecida | Formato experimental descrito abaixo |
| 07 | [Seleção em SVG e duas leituras](#desenho-musical) | A prova cobre a amostra F02. A usabilidade por toque exige a tela real |

## Reproduzir

Com Node.js 24.24.0 e npm, na raiz do projeto, executar `npm ci --ignore-scripts` e `npm run check`. O segundo comando verifica o TypeScript e executa os testes sem navegador.

Para acompanhar uma edição de ponta a ponta, executar `npx vitest run tests/core/cycle.test.ts`. A primeira prova combina M01, M03 e a alternância de M08 sem depender de desenho. A segunda modifica o documento durante a gravação e verifica se o arquivo conservou a revisão escolhida.

Com Google Chrome instalado, executar `npm run test:layout` e `npm run test:reference`. Este último baixa o pacote de navegador da [versão 3.0.0 do OpenSheetMusicDisplay](https://github.com/opensheetmusicdisplay/opensheetmusicdisplay/releases/tag/3.0.0) e verifica o SHA-256 antes de carregá-lo na página vazia do teste. O pacote não é embarcado no aplicativo. A primeira execução guarda os bytes conferidos em `build/reference/`. Nas seguintes, o teste confere o mesmo SHA-256 antes de usar a cópia local, inclusive sem rede. Após uma falha de conexão, tempo esgotado ou erro HTTP 5xx, o teste faz até duas novas tentativas. Em caso de divergência de integridade, interrompe a comparação. Remova apenas a cópia divergente e confira a origem antes de repetir.

## Desenho musical

**Decisão provisória** — Desenhar os eventos no VexFlow 5.12.0 e manter o OpenSheetMusicDisplay 3.0.0 como segunda leitura de MusicXML. O primeiro permite obter a referência SVG diretamente da nota criada. No segundo, o teste precisa relacionar instrumento, cursor e representação gráfica. Os dois compartilham tecnologia de desenho. A concordância não valida a fidelidade de uma importação.

[Execução de referência](https://github.com/dellanio/solanomusic/actions/runs/52171491344) em Ubuntu 24.04 e Chrome 158.0.8127.88. Para cada combinação, a primeira renderização aquece o ambiente e verifica o ID no centro de cada glifo em ordem vertical. Seguem 30 renderizações com conferência de integridade por evento. F02 tem seis partes, uma semibreve por parte, cifra e letra. O zoom aplica uma transformação visual ao SVG.

| Largura e zoom | VexFlow mediana / p95 | OSMD mediana / p95 | Acertos VexFlow / OSMD |
|---|---|---|---|
| 640 px · 100% | 2,25 / 4,30 ms | 4,50 / 8,30 ms | 6 de 6 / 6 de 6 |
| 640 px · 200% | 2,30 / 3,40 ms | 3,45 / 4,50 ms | 6 de 6 / 6 de 6 |
| 420 px · 100% | 1,50 / 3,70 ms | 3,10 / 4,30 ms | 6 de 6 / 6 de 6 |
| 420 px · 200% | 1,55 / 2,00 ms | 2,50 / 3,20 ms | 6 de 6 / 6 de 6 |

Os SVGs mediram 6.025 bytes no VexFlow e entre 45.357 e 45.366 bytes no OSMD. Os custos incluem criação, desenho e leitura dos retângulos. O segundo percurso também interpreta MusicXML. Os tempos excluem download, abertura do Chrome e comunicação com o processo de teste. Esses números não estimam latência de digitação nem comparam o desempenho em obras completas.

Próxima prova antes de confirmar o motor para produção — medir atualização de uma nota, paginação com vários sistemas, acordes, TAB, texto longo, impressão e seleção nas telas reais. Os adaptadores de laboratório aceitam apenas F02. A importação MusicXML geral pertence à fase 5.

## Arquivo experimental .solano

O formato 1 aceita ZIP sem compressão de até 8 MiB, com `manifest.json`, `score.json`, `layouts.json` e `instruments.json`. O manifesto declara versão, tamanho e SHA-256 de cada conteúdo. Os resumos detectam mudanças nos dados, sem autenticar o autor. A leitura valida a estrutura musical antes de entregar o objeto.

Versões futuras com manifesto legível no contêiner aceito devolvem diagnóstico e cópia dos bytes. Arquivos malformados ou fora dos limites são recusados. Preservar o original em caso de erro. Esta é uma prova em memória. A abertura pública de arquivos ainda depende do isolamento e dos limites da tarefa 43.
