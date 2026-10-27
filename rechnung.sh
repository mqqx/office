#!/usr/bin/env bash
# Erzeugt das PDF zu einer Rechnungsdatei: ./rechnung.sh data/2026/900001.toml [issuer.toml]
set -euo pipefail
cd "$(dirname "$0")"
invoice=${1:?Rechnungsdatei angeben, z. B. examples/stunden.toml}
issuer=${2:-data/issuer.toml}
mkdir -p out
out="out/$(basename "${invoice%.toml}").pdf"
typst compile --root . --font-path fonts --ignore-system-fonts \
  --input issuer="$issuer" --input invoice="$invoice" invoice/main.typ "$out"
echo "$out"
