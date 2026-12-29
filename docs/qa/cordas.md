# Cifras, afinação e TAB

## Como conferir a última corda do violão tenor

1. Em **Instrumentos**, escolha **Violão tenor**. Na afinação de fábrica, as quatro cordas abertas soam em Lá4, Ré4, Sol3 e Dó3. A primeira fica no alto da TAB.
2. Selecione a nota ou o acorde e abra **Afinação e TAB**. Os campos de afinação mostram alturas MIDI reais antes do capotraste. A casa zero é a corda solta com o capotraste atual.
3. Confira a posição de cada nota do acorde. Escolher uma corda fixa essa preferência. **Automática** permite buscar outra corda disponível. Em **Cordas duplas e ordens**, uma segunda corda pode acompanhar a primeira em uníssono ou em oitava. As duas compartilham a mesma casa e a mesma linha da TAB.
4. Na corda 4, troque 48 por 46 e ajuste o capotraste para 1. Escolha como afinar e use **Conferir afinação**. A prévia confere a parte inteira e detalha a seleção ou um exemplo em outra posição quando o cursor está numa pausa. Alterar o formulário apaga a prévia antiga.
5. Use **Confirmar** para gravar a variante na parte atual ou **Cancelar** para sair. Para reaproveitá-la em outra obra, abra **Instrumentos**, expanda **Perfis pessoais**, preencha **Nome do perfil** e escolha **Salvar perfil atual** quando o armazenamento pessoal estiver disponível.

No controle C1, a voz 3 toca Sol3 e Ré4 no compasso impresso 27, em 7/8 agrupado em 3 + 2 + 2. Cada nota caberia na corda vizinha solta. A escolha manual inicial é a casa 7 das cordas 4 e 3, respectivamente.

| Escolha em **Ao afinar** | Corda 4 | Corda 3 | Ataques MIDI |
| --- | --- | --- | --- |
| Manter altura e ajustar a casa | Casa 8 | Casa 6 | 55 e 62 |
| Manter posição e alterar o som | Casa 7 | Casa 7 | 54 e 63 |

A segunda corda da ordem grave fica uma oitava acima no controle. O projeto registra as duas alturas físicas da ordem. O ensaio e o MIDI emitem um ataque por nota escrita. O MIDI guarda altura e tempo. Para recuperar corda, casa, pares e preferências manuais, use o arquivo `.solano`.

Se a escolha for impossível, a mensagem aponta o número impresso e a voz. O controle também tenta elevar a corda 4 para 56 mantendo o som e para 110 mantendo as casas com um par acima. No segundo caso a corda pareada excederia o limite MIDI na casa usada. A obra inteira e a parte que usa o mesmo perfil continuam intactas nas duas recusas.

## Violão de seis cordas e guitarra elétrica

A prova M07 em Chromium começa com Lá2 na corda 6, casa 5, e Si3 na corda 3, casa 4. Em 5/8, a corda 6 passa de 40 para 38 e o capotraste de 0 para 1. A segunda nota do acorde permanece na terceira corda por escolha do músico. A tela distingue a escrita uma oitava acima do som real.

| Captura gerada em `build/qa/` | Escolha | Casas após recarregar | Alturas no MIDI baixado |
| --- | --- | --- | --- |
| `cordas-360.png` | Violão, manter altura | 6 e 3 | 45 e 59 |
| `cordas-1440.png` | Guitarra, manter posição | 5 e 4 | 44 e 60 |

O diagrama da cifra conserva sua própria afinação e capotraste. A prévia avisa quando diferem da parte. Confira a digitação antes de exportar. No MusicXML, o diagrama divergente é omitido com aviso. As posições das notas da TAB continuam vinculadas aos eventos.

## Cifras e ligaduras

- Transpor **Ré/Fá sustenido** dois semitons produz **Mi/Sol sustenido**. A edição conserva a grafia digitada, inclusive acentos combinantes, espaços, bequadros e acidentes duplos. Uma oitava conserva o texto inteiro. Uma cifra livre permanece intacta e pede revisão. Um diagrama exige conferência após mudança de tom.
- O **Guia de cifras** começa desligado. **Ré/Fá♯** e **D/F#** no mesmo ataque geram uma só realização. O baixo vai para o grave e a inversão conserva a quantidade de notas. Um baixo que não pertence ao acorde acrescenta uma nota. Cifras conflitantes ou qualidades sem realização, como uma décima terceira, pedem revisão. O guia fica fora do MIDI e do MP3. A prova compara os bytes das duas exportações com o guia ligado e desligado.
- Em MusicXML e MXL, a raiz e o baixo usam os graus e acidentes da escrita da parte. Quando a conversão perderia a grafia original, um identificador guarda a referência. Se outro editor mudar os graus, acidentes, qualidade ou apresentação, a leitura respeita os dados musicais do arquivo e avisa. Símbolos sem correspondência completa seguem como texto. Confira também os [limites de intercâmbio](musicxml.md).
- A prova de ligação atravessa 5/8 e 7/8 na terceira voz. O Mi4 muda da primeira corda solta para a segunda, casa 5. Um Sol3 também se prolonga. A troca de afinação é recusada se criar ou desfizer uma ligação parcial, mesmo que a outra altura continue sustentada. Uma ligadura de expressão mantém os ataques separados.

## Reprodução das provas

Na raiz do repositório com as dependências instaladas, execute em Bash. Quando o Chrome estiver fora do caminho padrão, defina `CHROME_PATH` com o executável do Chromium.

```sh
npm run typecheck
npm test -- --maxWorkers=3
npx vite build
npx vitest run --maxWorkers=2 --hookTimeout=35000 tests/web/{cordas,courses,tab,regressoes-escrita,personal-profiles,ensemble}.browser.test.ts
```

Na base local `307531d9` com as alterações até `1568d4c9`, passaram 863 testes sem navegador e 19 nos seis arquivos de navegador acima. Os cinco controles de emuladores dependem de sua execução própria. As capturas usam dados sintéticos, 360 × 800 e 1440 × 960 pixels CSS. A prova verifica o armazenamento antes de confirmar, recarrega sem reinserir a obra, lê as casas na TAB e abre o arquivo MIDI baixado.

### Leitura independente com Mido

Com Node 24 e Python com Mido 1.3.3, os quatro arquivos MIDI de controle tiveram dois inícios no tick 1440 e dois fins no tick 3840, com resolução de 960 ticks por semínima. Manter som produziu 64 e 55. Manter casas com capotraste 2 produziu 66 e 57. A leitura XML independente confere as quatro posições, a raiz e o baixo. Essa verificação usa o leitor de eventos e a estrutura XML. A interpretação sonora de programas externos pode variar.

<details>
<summary>Gerar e conferir os controles sintéticos</summary>

```sh
set -e
node --import tsx --input-type=module <<'JS'
import { mkdirSync, writeFileSync } from "node:fs";
import { tiedGuitar } from "./tests/web/strings-fixture.ts";
import { tunePart } from "./src/web/ensemble/formation.ts";
import { midiBytes } from "./src/core/play/midi.ts";
import { readProject, writeProject } from "./src/core/archive.ts";
import { readXml } from "./src/workers/import/xml.ts";
import { writeXml } from "./src/workers/export/xml.ts";
mkdirSync("build/qa/cordas",{recursive:true});
for (const mode of ["pitch","position"]) {
  const keep = mode === "pitch";
  const p = tiedGuitar(keep ? "guitar" : "electric-guitar");
  tunePart(p,p.score.parts[0].id,[keep ? 63 : 64,59,55,50,45,40],keep ? 0 : 2,mode);
  const file = "build/qa/cordas/" + mode;
  const native = await readProject(await writeProject(p));
  if (native.status !== "ok") throw Error("Falha na leitura de controle");
  writeFileSync(file+".mid",midiBytes(native.project));
  const xml = writeXml(p).bytes;
  writeFileSync(file+".musicxml",xml);
  writeFileSync(file+"-xml.mid",midiBytes(readXml(xml).project));
}
JS
python - <<'PY'
from importlib.metadata import version
from xml.etree import ElementTree as ET
import mido
print("Mido",version("mido"))
for mode,heads in (("pitch",[64,55]),("position",[66,57])):
    stem="build/qa/cordas/"+mode
    for suffix in (".mid","-xml.mid"):
        m=mido.MidiFile(stem+suffix)
        notes=[]
        for track in m.tracks:
            tick=0
            for event in track:
                tick+=event.time
                if event.type in ("note_on","note_off"):
                    on=event.type=="note_on" and event.velocity>0
                    notes.append((tick,on,event.note))
        assert m.type==1 and m.ticks_per_beat==960
        assert sorted(notes)==sorted((tick,on,pitch) for tick,on in [(1440,True),(3840,False)] for pitch in heads),notes
        print(mode,suffix,notes)
    part=ET.parse(stem+".musicxml").find("part")
    assert part.findtext(".//harmony/root/root-step")=="E"
    assert part.findtext(".//harmony/bass/bass-step")=="G"
    tabs=[(int(e.findtext("string")),int(e.findtext("fret"))) for e in part.findall(".//note/notations/technical")]
    assert tabs==[(1,1 if mode=="pitch" else 0),(3,0),(2,5),(3,0)],tabs
    print(mode,tabs)
PY
```

</details>
