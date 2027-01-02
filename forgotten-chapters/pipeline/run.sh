#!/usr/bin/env bash
cd "$(dirname "$0")/.."; PY=.venv/bin/python; [ -x $PY ] || PY=python3; s=$1; shift; exec $PY pipeline/$s.py "$@"
