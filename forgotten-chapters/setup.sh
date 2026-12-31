#!/usr/bin/env bash
# Installs everything needed to render. Needs Node 20+, Python 3.10+ and ffmpeg.
set -euo pipefail; cd "$(dirname "$0")"
command -v ffmpeg >/dev/null || { echo "Please install ffmpeg first"; exit 1; }
command -v fluidsynth >/dev/null || echo "Note: the Soothing History score also needs fluidsynth and the FluidR3 soundfont (Debian/Ubuntu: sudo apt-get install fluidsynth fluid-soundfont-gm)"
npm ci
[ -d .venv ] || python3 -m venv .venv
.venv/bin/pip install -q -r requirements.txt
mkdir -p models public; K=https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0
for f in kokoro-v1.0.onnx voices-v1.0.bin; do [ -s models/$f ] || { curl -fL -o models/$f.part $K/$f && mv models/$f.part models/$f; }; done
A=sherpa-onnx-nemo-ctc-en-conformer-medium
[ -s models/$A/model.onnx ] || curl -fL https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/$A.tar.bz2 | tar xj -C models
# natural narrator (Bermuda Triangle episode onwards): Pocket TTS, speaks in the manner of assets/voices/*.wav
P=sherpa-onnx-pocket-tts-2026-01-26
[ -e models/pocket-tts ] || { curl -fL https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/$P.tar.bz2 | tar xj -C models && mv models/$P models/pocket-tts; }
echo "Ready: npm run make -- anglo-zanzibar-war"
