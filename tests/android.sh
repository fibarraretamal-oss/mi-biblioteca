#!/bin/bash
# Instala el APK en el emulador y corre el recorrido. El informe lo muestra un paso aparte del flujo.
set -o pipefail
apk=android/app/build/outputs/apk/release/app-release.apk
if ! adb install -r "$apk" > instalar.txt 2>&1; then
  echo "::error::$(tr '\n' ' ' < instalar.txt)" | tee informe.txt
  exit 1
fi
python3 tests/android.py 2>&1 | tee informe.txt
