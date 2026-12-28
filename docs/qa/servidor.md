# Imagem do servidor e geração dos arquivos

[Prova da imagem](https://github.com/dellanio/solanomusic/actions/runs/52237802997/job/161540080000) no commit [683d1244](https://github.com/dellanio/solanomusic/commit/683d12440361ad92202796bc4fabef4101463fb6), de 28/12/2026. A imagem ficou restrita ao executor do GitHub. Nenhum registro ou ambiente público recebeu a imagem.

O contêiner iniciou como usuário `node`, com Node 24.24.0 e Chromium 156.0.8078.159 no Debian 12, sem acesso à rede externa. A verificação de saúde foi bem-sucedida, o acesso anônimo às partituras devolveu 401 e a origem externa foi rejeitada com 403. A autenticação e o armazenamento são exercitados em separado nos emuladores.

O [primeiro ensaio](https://github.com/dellanio/solanomusic/actions/runs/52237414524/job/161538829873) detectou bloqueio de criação do espaço de nomes pelo perfil padrão do Docker. A prova repetida usou o [perfil de seccomp do Playwright 1.62.0](https://github.com/microsoft/playwright/blob/v1.62.0/utils/docker/seccomp_profile.json) com identidade Git verificada, memória compartilhada de 256 MiB e isolamento do Chromium ativo. A instalação de destino precisa oferecer essas condições. A aplicação não deve recorrer a `--no-sandbox` quando falhar.

## Ensaio de uma nota de flauta

O [roteiro](../../tools/qa/container.mjs) chama os renderizadores dentro da imagem e confere as saídas da mesma revisão.

| Saída | Bytes | Prova |
| --- | ---: | --- |
| .solano | 1.375 | Reabertura no leitor nativo |
| MIDI | 114 | Cabeçalho MThd |
| MusicXML | 1.106 | Elemento score-partwise |
| MXL | 986 | Assinatura ZIP |
| MP3 | 55.170 | Início de quadro MPEG |
| PDF | 8.155 | Uma página lida pelo pdf-lib |

A imagem ocupou 1.366.028.188 bytes. O identificador local foi `sha256:63c4629ab9fc490d317c396d6228022dbc594b64f0284a4969d3405f1f3b9fd2`. Consultar o [inventário do sistema](medicoes/imagem-161540080000/sistema.tsv) e a [auditoria de licenças](licencas.md).

O teste de inicialização confirma que as dependências estão presentes. A comparação musical e de páginas fica nas provas de [intercâmbio](intercambio.md), [impressão](impressao.md) e [áudio](audio.md). Permanecem pendentes a revisão do ambiente de destino, a medição de custo real e a homologação das contas em infraestrutura autorizada.
