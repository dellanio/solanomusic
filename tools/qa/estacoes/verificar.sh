#!/usr/bin/env bash
set -euo pipefail

# Use somente o SMF de controle gerado em tools/qa/midi.ts.
cmp build/qa/ensaio.mid build/qa/ensaio-concerto.mid
test "$(id -u)" -ne 0 || { echo 'Rode a prova como usuário comum.' >&2; exit 1; }
dir=build/qa/estacoes
mkdir "$dir"
image=solano-estacoes:local
timeout 300 docker build --build-arg "TEST_UID=$(id -u)" --build-arg "TEST_GID=$(id -g)" \
  --tag "$image" tools/qa/estacoes
container="solano-i08-$$"
trap 'docker rm --force "$container" >/dev/null 2>&1 || true' EXIT
timeout --kill-after=5 130 docker run --name "$container" --rm --init \
  --cap-drop=ALL --network none --security-opt=no-new-privileges --read-only \
  --pids-limit=192 --cpus=2 --memory=2g --shm-size=128m \
  --tmpfs /tmp:rw,mode=1777,nosuid,nodev,size=256m \
  --mount "type=bind,src=$PWD/build/qa/ensaio.mid,dst=/input/ensaio.mid,readonly" \
  --mount "type=bind,src=$PWD/$dir,dst=/out" "$image"
