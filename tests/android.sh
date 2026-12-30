#!/bin/bash
# Crea un emulador, instala el APK y corre el recorrido. El resultado queda en informe.txt.
apk=android/app/build/outputs/apk/release/app-release.apk
image='system-images;android-34;google_apis;x86_64'
sdk=$ANDROID_HOME
export PATH="$sdk/cmdline-tools/latest/bin:$sdk/emulator:$sdk/platform-tools:$PATH"
: > informe.txt

run() { # nombre, comando...
  local name=$1; shift
  if ! "$@" > paso.txt 2>&1; then
    echo "::error::$name: $(tr '\r' '\n' < paso.txt | grep -v '% ' | tail -c 1200 | tr '\n' ' ') | $(df -h / | tail -1)" | tee -a informe.txt
    exit 1
  fi
}

install_image() { yes | sdkmanager --install "$image" emulator platform-tools; }
create_avd() { echo no | avdmanager create avd --force -n prueba -k "$image"; }
wait_boot() {
  for _ in $(seq 150); do
    [ "$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = 1 ] && return 0
    sleep 2
  done
  tail -20 emulador.txt; return 1
}

run "Imagen del emulador" install_image
run "Crear emulador" create_avd
config=$(find "$HOME/.android/avd" "$HOME/.config/.android/avd" -name config.ini 2>/dev/null | head -1)
printf 'hw.lcd.width=1080\nhw.lcd.height=2400\nhw.lcd.density=420\nhw.keyboard=no\nhw.ramSize=3072\ndisk.dataPartition.size=4G\n' >> "$config"
nohup emulator -avd prueba -no-window -no-audio -no-boot-anim -no-snapshot -gpu swiftshader_indirect > emulador.txt 2>&1 &
run "Iniciar emulador" wait_boot
adb shell settings put global window_animation_scale 0
adb shell settings put global transition_animation_scale 0
adb shell settings put global animator_duration_scale 0
run "Instalar APK" adb install -r "$apk"
python3 tests/android.py 2>&1 | tee -a informe.txt
exit "${PIPESTATUS[0]}"
