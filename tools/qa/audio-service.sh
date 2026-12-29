#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
out=build/qa/audio-service
mkdir -p "$out"
# Medir a mesma imagem executável e montar somente os controles por leitura.
docker build --iidfile "$out/image.id" .
image=$(cat "$out/image.id")
mounts=()
for file in tools/qa/audio-{service,cost}.ts tests/workers/audio/sample.ts tests/fixtures/ensemble.json; do
  mounts+=(--mount "type=bind,src=$PWD/$file,dst=/app/$file,readonly")
done
docker run --rm --pull=never --network none --read-only --cap-drop=ALL \
  --security-opt=no-new-privileges --cpus=1 --memory=2g --memory-swap=2g --pids-limit=192 \
  --tmpfs=/tmp:rw,nosuid,nodev,noexec,size=256m,mode=1777 "${mounts[@]}" \
  "$image" node --import tsx tools/qa/audio-service.ts \
  >"$out/service.mp3" 2>"$out/service.log" || { cat "$out/service.log" >&2; exit 1; }
cat "$out/service.log"
export SERVICE_REVISION=${SERVICE_REVISION:-$(git rev-parse HEAD)}
npx --no-install tsx tools/qa/audio-cost-report.ts
python3 tools/qa/audio-cost-check.py
