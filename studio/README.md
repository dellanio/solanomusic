# SolanoMusic Studio 2

## Experimentar

Na raiz do repositório, execute `npm ci --ignore-scripts` e `npm run build`. Abra `dist/index.html` e escolha **Biblioteca → Studio 2 · Transcrever MP3** ou abra `dist/studio.html` diretamente em Chrome ou Edge. Em desenvolvimento, `npm run dev` também disponibiliza as duas telas.

Dentro do editor, **Revisar no editor** envia somente o MIDI quantizado da seleção visível para a revisão de importação. Confira a prévia e clique em **Abrir cópia**. Salve o projeto com áudio antes de sair do Studio. Os fluxos existentes da biblioteca e do Drive continuam disponíveis para a cópia de partitura.

 O arquivo contém o modelo Basic Pitch, três projetos de exemplo e seus áudios. Em Arquivo, alterne entre os exemplos ou importe uma gravação própria de até 60 segundos e 12 MiB. O modo de uma parte funciona sem rede. O navegador usa Basic Pitch em um Web Worker com TensorFlow.js em CPU. Gravações densas podem demorar e gerar notas em excesso.

1. No primeiro estudo, abra Outros e clique em Parte para ouvir o áudio separado. No painel Projeto, aceite a sugestão de mover as notas para Piano. Compare o resultado com Partitura e desfaça se necessário.
2. No segundo estudo, a sugestão procura notas graves do piano com ataques correspondentes na faixa bruta de baixo. No terceiro, piano e guitarra aparecem juntos. Para trabalhar essa mistura, selecione a guitarra e use Ferramentas → Separar por altura. Instrumentos que compartilham registros precisam de revisão nota a nota.
3. Clique na nota para editar. Clique novamente em um acorde para alternar entre as notas. Use as setas para transpor. A barra inferior permite buscar no MP3. Na aba Revisão, recupere a saída bruta ou filtrada. O botão Desfazer recupera a edição anterior.
4. Arraste a aba para destacar uma janela, arraste os seis pontos para mover o grupo ou solte na barra de outra janela para agrupar. Redimensione pelas bordas. Janela → Restaurar layout recupera a organização inicial. Em telas pequenas, abra os painéis pelo menu Janela.
5. MP3 toca a gravação, Parte reproduz a separação original e Partitura sintetiza as notas editadas. Mixer controla o som sintetizado. A forma de onda mostra o MP3 completo. Mover notas não modifica as gravações de origem.

**Salvar** baixa um arquivo .solano.json com os áudios e a edição. Abra-o em Arquivo → Abrir projeto neste protótipo. O navegador só memoriza a organização das janelas no desktop. Compartilhar a cópia também compartilha a gravação.

**Exportar** aplica-se à grade geral ou à parte selecionada. O .solano usa a grade quantizada de semicolcheias e passa pelo importador MIDI e pela gravação e releitura do SolanoMusic compilados junto com o editor. O projeto nativo contém a música sem o áudio. Partes vazias são omitidas. O MIDI preserva os tempos em segundos antes do ajuste à grade e pode mostrar um compasso extra no fim. O MusicXML usa a grade visual com ligaduras. O PDF usa impressão do navegador. Sintetizador, timbre e grafia podem divergir do editor principal.

## Separar um MP3 em seis categorias

Linux com Python 3.12, FFmpeg e ffprobe. Após o build na raiz, entre em `studio/` e execute os comandos nesta pasta. O servidor é de desenvolvimento para uma pessoa, restrito a 127.0.0.1. Não o publique na internet. O primeiro uso requer rede para baixar os pesos do Demucs. Os arquivos de trabalho ficam em diretório temporário e são descartados ao fim da requisição. Fechar o diálogo interrompe a espera no navegador, mas o processo Python já iniciado pode seguir até terminar.

```sh
python3.12 -m venv .venv
. .venv/bin/activate
python -m pip install torch==2.5.1 torchaudio==2.5.1 --index-url https://download.pytorch.org/whl/cpu
python -m pip install -r requirements.txt
python -m pip install --no-deps basic-pitch==0.4.0
python motor.py
```

Abra http://127.0.0.1:8787/ e escolha Importar MP3 → Separar instrumentos. A opção multifaixa só é ativada nesse endereço. Encerre com Ctrl+C. As dependências do Basic Pitch para ONNX estão na lista. A instalação do pacote de inferência sem dependências adicionais evita TensorFlow para Python. O teste usou o ambiente Linux já preparado e o Demucs 4.0.1 extraído da distribuição oficial. A instalação do zero em outra máquina não foi ensaiada.

## Medição

Leia ESTUDO.md. Os arquivos em amostras/0, 1 e 2 incluem a referência, os eventos, as sugestões aceitas por automação e os tempos medidos. Com o ambiente Python ativado, execute python medir.py. Para sintetizar novamente um estudo, use uma cópia da pasta, pyfluidsynth, FluidSynth e o banco TimGM6mb.sf2 em /usr/share/sounds/sf2. O banco não acompanha o repositório.

## Desenvolvimento

O plug-in de Vite em `studio/build.mjs` gera o arquivo separado e inclui o modelo, os avisos de licença e as amostras originais em `amostras/`. O editor carrega essa página somente ao abrir o Studio. A ponte compila os módulos MIDI e de projeto do próprio repositório. A opção **Preparar aula offline** continua empacotando somente o editor principal com a obra.

Na raiz, após o build, rode `npx vitest run tests/web/studio.browser.test.ts` com Chrome ou CHROME_PATH. A suíte confere o envio de uma grade editada e a revisão antes de abrir a cópia.

Na pasta studio, instale Playwright para Python e Chromium. A variável STUDIO_CHROME pode indicar o executável. Execute `python qa.py`, `python interaction.py`, `python qa.py file` e, com motor.py ativo, `python qa.py server`. A interação automatizada verifica a reorganização de painéis, a movimentação de notas e a reabertura da edição. Para validar os arquivos de qa.py em Linux, rode `node --import tsx checkstudio.mjs` na mesma pasta. Os scripts usam arquivos temporários em /tmp.

Os pesos do Demucs e o ambiente Python ficam fora do repositório. O servidor só processa a gravação enviada pela sua própria página local. Ele não publica um serviço na nuvem.
