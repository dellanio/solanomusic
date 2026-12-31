# SM-63 · Decisão sobre o piloto

**31 de dezembro de 2026 · 0.6.0-alpha.1 · NÃO LIBERAR o piloto.** A autorização para integrar o código na main permite consolidar o trabalho no repositório. A abertura do serviço continua suspensa. Faltam provas de uso por pessoas, do serviço Google em domínio autorizado e das condições de distribuição.

## Base da avaliação

O [relatório do PR #41](integracao-p0.md) detalha as 22 regressões, resultados por plataforma e falhas conhecidas. O [registro de tarefas](progresso.md) separa 44 aceites técnicos, 16 tarefas em validação e 4 bloqueadas. SM-63 registra esta decisão. Atingir uma meta de laboratório não encerra as provas de campo.

O [ensaio ampliado](https://github.com/dellanio/solanomusic/actions/runs/52504123679) reproduziu uma queda do servidor sem credencial, corrigida e [retestada na imagem](https://github.com/dellanio/solanomusic/actions/runs/52504646877/job/162435039680). A [auditoria do motor de fontes](https://github.com/dellanio/solanomusic/actions/runs/52504123679/job/162433263176) mantém o resultado negativo da origem completa da dependência de compilação. A revisão de direitos é obrigatória antes da distribuição.

## Revisão de 31/12/2026

A [SM-64](execucao-autonoma.md) introduz o salvamento automático opcional no Drive. Antes de liberar, conferir consentimento, arquivos em dois aparelhos, conflitos, isolamento por conta, retomada e confirmação de conteúdo. A decisão de adiar os testes com pessoas preserva os critérios de aceite. A versão continua em prévia técnica. As [provas externas](pendencias-externas.md) impedem a declaração de estabilidade e a distribuição pública.

## Revisão de 29/12/2026

A [auditoria de origem do PDF](fontkit.md#resultado-da-nova-coleta) registrou todos os componentes do inventário nos avisos e confirmou os quatro módulos recompilados. A [prova complementar dos módulos](fontkit.md#prova-complementar-dos-22-arquivos-gerados) conferiu as 22 saídas pendentes, incluindo uma reconstrução textual de dfa. A [coleta UMD](fontkit.md#inventário-da-saída-umd) identificou os 16 módulos adicionais de pako. O kit inclui os avisos MIT e Zlib. O processo de auditoria da edição integral retornou código 2. A ferramenta foi [isolada para perícia histórica](../../tools/qa/historico/README.md) e saiu da compilação do editor. A revisão de distribuição segue aberta mesmo se os testes funcionais e de imagem passarem.

A [conferência de intercâmbio](musicxml.md) atende ao aceite técnico de SM-49, incluindo sinalização das diferenças de reprodução, com verificações adicionais nos [66 perfis](perfis.md). A [reconexão MIDI](reconexao-midi.md), a [retomada das três saídas](entregas-i04.md) e o [foco na prova](foco-impressao.md) continuam em validação. Os controles locais cobrem portas MIDI simuladas, um Drive de teste e interação automatizada. Mantém-se a decisão de não abrir o piloto.

A [revisão da retomada no Drive](drive-retomada.md) cobre prazos, mudanças de destino e atraso de indexação com respostas controladas. Permanecem abertas as provas de consentimento, transferência entre aparelhos e recuperação em domínio autorizado.

A [remontagem do editor](remontagem.md) passou com o codificador MP3 recompilado, inclusive no teste de substituição e decodificação offline. A distribuição continua suspensa até concluir as revisões pendentes e garantir a entrega do material correspondente à edição escolhida.

A [prova integrada de grade, conta e entregas](grade-integrada.md) confirmou os 66 controles técnicos e os tempos de codificação. A inserção em 1440 px ainda teve uma condição local acima do p95 alvo. A revisão musical, os aparelhos reais e os demais requisitos externos continuam pendentes. O parecer permanece **NÃO LIBERAR**.

A [compilação com FontTools](tabela-pdf.md) reproduziu os HTMLs de edição e impressão e foi adotada no Orca e na montagem da imagem privada. A aprovação dos avisos de distribuição continua pendente. A [comparação de duas abas](revisao-local.md) confirmou a proteção de edições já observáveis antes de gravar e a preservação do histórico na cópia. Continuam pendentes a revisão das licenças e a homologação com usuários e dispositivos reais. A decisão permanece **não liberar**.

A [conferência dos recibos antigos](recuperacao-e-historico.md#conferência-de-recibos-antigos) reduz o risco de usar uma gravação trocada na recuperação. Ainda falta referência de conteúdo em históricos sem vínculo e em restaurações antigas sem resumo do arquivo. O teste isolado não comprova os prazos de recuperação nem a retenção no serviço contratado.

## Responsáveis e condições para reabrir a decisão

| Fluxo | Situação e evidência | Responsável e nova prova |
| --- | --- | --- |
| Criar, editar e preparar a aula | Hipótese docente sem validação. [Segmentação](../research/segmentos.md) e [piloto](../research/piloto.md) com 0/12 cada. | Pesquisa de produto deve conduzir as duas rodadas com consentimento, verificar uso semanal, nota em 90 s, 3/4 ganhos e 10/12 entregas sem ajuda. |
| Escrita, partes e ensaio | Persistem revisão de legibilidade profissional, escuta física e conferência das [66 fichas](perfis.md). | Engenharia musical e revisores instrumentistas devem repetir M01–M11, conferir alturas, vozes, sinais, digitação e PDF de cada perfil. |
| Conta privada, Drive e recuperação | [Cenários controlados](recuperacao.md) exercitam isolamento e restauração. A autorização em contas reais, o aparelho confiável e a expiração no Drive aguardam homologação. | Operação e responsável pelo serviço devem repetir I01–I05 e I11 com contas de teste autorizadas, revisar a retenção e provar recuperação no prazo. |
| Entrega de PDF, MP3 e MIDI | [Vetores](impressao.md), [áudio](audio.md) e estrutura dos arquivos verificados em controles. LMMS e Rosegarden abriram o MIDI. Há limitações nas mudanças de programa. Faltam escuta física e confirmação de substituições de timbre. | Qualidade musical deve repetir I06–I10, abrir os arquivos nas versões registradas e confrontar a prova de impressão. |
| Compatibilidade | [MusicXML/MXL](musicxml.md) exige aviso para a reprodução externa de oitava e capotraste. [Encore](../research/enc.md) e [Finale](../research/musx.md) sem acervo autorizado por versão. | Intercâmbio deve isolar perdas e revisar os relatórios. Manter leitores proprietários desabilitados até comprovar fidelidade. |
| Acesso e velocidade | [Acessibilidade](acessibilidade.md) tem prova automática parcial. [Desempenho](desempenho.md) em CI não certifica os aparelhos e navegadores exigidos. | QA deve testar matriz estável e anterior, leitor de tela e toque com pessoas, conferir cada contraste e coletar 30 amostras por condição. |
| Operação, privacidade e direitos | Custo faturado por minuto desconhecido e revisão de distribuição [em aberto](licencas.md), incluindo a [atribuição das dependências de fontes](fontkit.md). Política de retenção proposta precisa de avaliação. | Operação e responsáveis por privacidade e licenças devem conferir custos, termos, fornecedores, acesso, descarte, fontes e direitos de renderização. |

## Delimitação

Os leitores .enc e .musx podem permanecer indisponíveis no piloto se forem apresentados como tal e o caminho de conversão assistida preservar os originais. Essa exceção não libera escrita incorreta, restauração insegura ou falha de autorização. O índice de 128 perfis futuros, OCR, coedição e demais expansões P1/P2 permanecem fora da cobertura declarada.

Ao revisar a decisão, registrar a versão exata, identificadores de execução, plataformas, perdas encontradas e a pessoa responsável pelo aceite em registro privado. Publicar aqui apenas função, conclusão e evidências sem dados pessoais. O aceite técnico não autoriza implantação.
