# SM-63 · Decisão sobre o piloto

**28 de dezembro de 2026 · Lançamento bloqueado.** A decisão se aplica ao piloto de P0. A integração na branch principal e a implantação pública continuam fora desta execução. As provas disponíveis permitem revisar o código em ambiente controlado. A decisão permanece fechada para qualquer fluxo com risco de perda de dados, mudança indevida da grade ou áudio incorreto.

## Base da avaliação

A [verificação consolidada do PR 4](https://github.com/dellanio/solanomusic/actions/runs/52237802997) conferiu o código base das entregas de conjunto e arquivos. Houve 386 testes aprovados e dois reservados à etapa com emuladores, 22 de navegador, os dois roteiros de desenho e referência, duas reaberturas grandes e dois testes com emuladores. O teste da [imagem](servidor.md) e a prova adicional em Firefox e WebKit também passaram. Os [ensaios de leitura externa](musicxml.md) e os de [resposta](desempenho.md) têm resultados próprios. Consultar os [estados por tarefa](progresso.md) e conferir os trabalhos de cada revisão antes de aprovar uma versão diferente.

## Responsáveis e condições para reabrir a decisão

| Fluxo | Situação e evidência | Responsável e nova prova |
| --- | --- | --- |
| Criar, editar e preparar a aula | Hipótese docente sem validação. [Segmentação](../research/segmentos.md) e [piloto](../research/piloto.md) com 0/12 cada. | Pesquisa de produto deve conduzir as duas rodadas com consentimento, verificar uso semanal, nota em 90 s, 3/4 ganhos e 10/12 entregas sem ajuda. |
| Escrita, partes e ensaio | Persistem revisão de legibilidade profissional, escuta física e conferência das [66 fichas](perfis.md). | Engenharia musical e revisores instrumentistas devem repetir M01–M11, conferir alturas, vozes, sinais, digitação e PDF de cada perfil. |
| Conta privada, Drive e recuperação | [Cenários controlados](recuperacao.md) exercitam isolamento e restauração. A autorização em contas reais, o aparelho confiável e a expiração no Drive aguardam homologação. | Operação e responsável pelo serviço devem repetir I01–I05 e I11 com contas de teste autorizadas, revisar a retenção e provar recuperação no prazo. |
| Entrega de PDF, MP3 e MIDI | [Vetores](impressao.md), [áudio](audio.md) e estrutura dos arquivos verificados em controles. Faltam duas estações de áudio, escuta física e confirmação das trocas de timbre. | Qualidade musical deve repetir I06–I10, abrir os arquivos nas versões registradas e confrontar a prova de impressão. |
| Compatibilidade | [MusicXML/MXL](musicxml.md) exige aviso para a reprodução externa de oitava e capotraste. [Encore](../research/enc.md) e [Finale](../research/musx.md) sem acervo autorizado por versão. | Intercâmbio deve isolar perdas e revisar os relatórios. Manter leitores proprietários desabilitados até comprovar fidelidade. |
| Acesso e velocidade | [Acessibilidade](acessibilidade.md) tem prova automática parcial. [Desempenho](desempenho.md) em CI não certifica os aparelhos e navegadores exigidos. | QA deve testar matriz estável e anterior, leitor de tela e toque com pessoas, conferir cada contraste e coletar 30 amostras por condição. |
| Operação, privacidade e direitos | Custo faturado por minuto desconhecido e revisão de distribuição [em aberto](licencas.md). Política de retenção proposta precisa de avaliação. | Operação e responsáveis por privacidade e licenças devem conferir custos, termos, fornecedores, acesso, descarte, fontes e direitos de renderização. |

## Delimitação

Os leitores .enc e .musx podem permanecer indisponíveis no piloto se forem apresentados como tal e o caminho de conversão assistida preservar os originais. Essa exceção não libera escrita incorreta, restauração insegura ou falha de autorização. O índice de 128 perfis futuros, OCR, coedição e demais expansões P1/P2 permanecem fora da cobertura declarada.

Ao revisar a decisão, registrar a versão exata, identificadores de execução, plataformas, perdas encontradas e a pessoa responsável pelo aceite em registro privado. Publicar aqui apenas função, conclusão e evidências sem dados pessoais. O aceite técnico não autoriza implantação.
