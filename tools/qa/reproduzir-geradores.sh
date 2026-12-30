#!/usr/bin/env bash
# Uso a partir da raiz do projeto. Somente a coleta requer acesso ao GitHub.
set -euo pipefail
image=$(cat "${1:?Informe o arquivo de identificação da imagem da prova}")
[[ "$image" =~ ^sha256:[0-9a-f]{64}$ ]] || exit 1
base=$(mktemp -d)
trap 'rm -rf -- "$base"' EXIT
mkdir -p "$base/tools/qa" "$base/docs/qa/medicoes/origem-52549126472" "$base/compiler"
cp tools/qa/{coffee,dfa,ucd}.mjs tools/qa/ucd.json "$base/tools/qa/"
cp docs/qa/medicoes/origem-52549126472/fontkit-auditoria.json "$base/docs/qa/medicoes/origem-52549126472/"
chmod 755 "$base"

download_source() {
  local remote=$1 dest=$2
  mkdir -p "$(dirname "$base/$dest")"
  curl --proto '=https' --fail --silent --show-error --max-time 40 --retry 3 --max-filesize 524288 \
    "https://raw.githubusercontent.com/$remote" -o "$base/$dest"
}
download_source jashkenas/coffeescript/4ab8503e5afc567f784d0e69c75a75a6e2bbab38/extras/coffee-script.js compiler/1.7.1.js
download_source foliojs/dfa/3f5e603e5082caedabefefdf53e8a6ca3111e966/src/StateMachine.js dfa/src/StateMachine.js
download_source foliojs/unicode-trie/0e19655c9c291c133e577bcacd2c25b7c82455f7/index.coffee unicode-trie/index.coffee
for file in index src/{Array,Bitfield,Boolean,Buffer,DecodeStream,EncodeStream,Enum,LazyArray,Number,Optional,Pointer,Reserved,String,Struct,VersionedStruct,utils}; do
  download_source "Hopding/restructure/8af8c49f3a63681d90554be1600d1b381ff9114d/$file.coffee" "restructure/$file.coffee"
done

# A imagem já existe e não precisa baixar mais nenhum pacote.
reproduce_module() {
  docker run --rm --pull=never --network=none --read-only --cap-drop=ALL \
    --security-opt=no-new-privileges --user=1000:1000 --pids-limit=64 --memory=512m --cpus=2 \
    --mount "type=bind,src=$base,dst=/prova,readonly" --workdir=/prova \
    --entrypoint=/usr/local/bin/node "$image" "$@"
}
mkdir -p build/qa/origem
reproduce_module tools/qa/ucd.mjs | tee build/qa/origem/ucd.json
reproduce_module tools/qa/coffee.mjs /prova > build/qa/origem/coffee.json
reproduce_module tools/qa/dfa.mjs /prova/dfa/src/StateMachine.js > build/qa/origem/dfa.json
cmp build/qa/origem/coffee.json docs/qa/medicoes/coffee-1.7.1.json
cmp build/qa/origem/dfa.json docs/qa/medicoes/dfa-1.2.0.json
echo "SM-61 · 18 módulos CoffeeScript e 1 transformação textual conferidos."
