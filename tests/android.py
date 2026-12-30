"""Recorre la app instalada en un emulador de Android. Lo usa .github/workflows/android-prueba.yml."""
import re
import subprocess
import sys
import time
import xml.etree.ElementTree as ET

APP = 'cl.felipe.mibiblioteca'


def adb(*args):
    return subprocess.run(['adb', *args], capture_output=True, text=True, timeout=90).stdout


def nodes():
    adb('shell', 'uiautomator', 'dump', '/sdcard/ui.xml')
    xml = adb('shell', 'cat', '/sdcard/ui.xml')
    try:
        return list(ET.fromstring(xml[xml.index('<?xml'):]).iter('node'))
    except (ValueError, ET.ParseError):
        return []


def find(text, exact=True):
    for n in reversed(nodes()):
        for value in (n.get('text', ''), n.get('content-desc', '')):
            if value == text or (not exact and text in value):
                return n
    return None


def wait(text, exact=True, seconds=40):
    end = time.time() + seconds
    while time.time() < end:
        node = find(text, exact)
        if node is not None:
            return node
        time.sleep(1)
    seen = [n.get('text') or n.get('content-desc') for n in nodes()]
    print(f'::error::No apareció "{text}". En pantalla: {[s for s in seen if s][:40]}', flush=True)
    raise SystemExit(1)


def tap(text, exact=True):
    x1, y1, x2, y2 = map(int, re.findall(r'\d+', wait(text, exact).get('bounds')))
    adb('shell', 'input', 'tap', str((x1 + x2) // 2), str((y1 + y2) // 2))
    time.sleep(1.5)


def write(label, text):
    tap(label)
    adb('shell', 'input', 'text', text)
    time.sleep(1)


def hide_keyboard():
    if 'mInputShown=true' in adb('shell', 'dumpsys', 'input_method'):
        adb('shell', 'input', 'keyevent', '4')
        time.sleep(1)


def step(name):
    print(f'::notice::OK {name}', flush=True)


def main():
    print(f"::notice::Instalada: {adb('shell', 'pm', 'path', APP).strip()}", flush=True)
    adb('logcat', '-c')
    adb('shell', 'monkey', '-p', APP, '-c', 'android.intent.category.LAUNCHER', '1')
    wait('Todavía no hay libros aquí', seconds=90)
    step('abre')
    tap('Añadir libro')
    write('Título', 'Rayuela')
    hide_keyboard()
    write('Autor/a', 'Cortazar')
    hide_keyboard()
    write('Total de páginas', '600')
    hide_keyboard()
    for _ in range(4):
        if find('Añadir a Mis libros') is not None:
            break
        adb('shell', 'input', 'swipe', '500', '1400', '500', '500')
        time.sleep(1)
    adb('shell', 'input', 'swipe', '500', '1400', '500', '500')
    time.sleep(1)
    tap('Añadir a Mis libros')
    tap('Empezar a leer')
    step('guarda un libro')
    tap('Leyendo')
    write('Página actual de Rayuela', '600')
    hide_keyboard()
    tap('Guardar página de Rayuela')
    wait('¡Terminaste el libro!')
    tap('Más tarde')
    step('termina un libro')
    adb('shell', 'am', 'force-stop', APP)
    adb('shell', 'monkey', '-p', APP, '-c', 'android.intent.category.LAUNCHER', '1')
    tap('Leídos')
    wait('Rayuela', exact=False)
    step('conserva los datos al cerrar')
    tap('Juntos')
    tap('Entrar o crear cuenta')
    write('Correo', 'nadie@example.com')
    hide_keyboard()
    write('Contraseña', 'incorrecta123')
    adb('shell', 'input', 'keyevent', '66')
    wait('El correo o la contraseña no son correctos.', seconds=45)
    step('se comunica con Supabase')


try:
    main()
except Exception as error:
    print(f'::error::{type(error).__name__}: {error}', flush=True)
    raise
finally:
    crash = [line for line in adb('logcat', '-d').splitlines() if 'FATAL EXCEPTION' in line or 'ReactNativeJS' in line and ' E ' in line or ' E AndroidRuntime' in line]
    for line in crash[:8]:
        print(f'::error::{line[:300]}')
if crash:
    sys.exit(1)
