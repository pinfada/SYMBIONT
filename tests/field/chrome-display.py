"""Lancer Playwright sur un affichage jetable et y confirmer la boîte native de Chrome."""
import ctypes
import os
from pathlib import Path
import subprocess
import sys


def send_native_keys(action):
    # Refuser tout événement clavier sur le bureau ordinaire de l'utilisateur.
    if not os.environ.get("FIELD_DISPLAY") or os.environ["FIELD_DISPLAY"] != os.environ.get("DISPLAY"):
        raise RuntimeError("Écran de test isolé requis")
    x11 = ctypes.CDLL("libX11.so.6")
    xtest = ctypes.CDLL("libXtst.so.6")
    x11.XOpenDisplay.restype = ctypes.c_void_p
    display = ctypes.c_void_p(x11.XOpenDisplay(None))
    if not display:
        raise RuntimeError("Écran de test inaccessible")
    try:
        if action == "--open-action":
            # Raccourci configuré dans le profil jetable du test.
            keys = [(0xFFE9, 1), (0xFFE1, 1), (0x79, 1), (0x79, 0), (0xFFE1, 0), (0xFFE9, 0)]
        else:
            keys = [(0xFF51, 1), (0xFF51, 0), (0xFF0D, 1), (0xFF0D, 0)]  # Gauche, Entrée
        for symbol, pressed in keys:
            key = x11.XKeysymToKeycode(display, symbol)
            xtest.XTestFakeKeyEvent(display, key, pressed, 0)
        x11.XSync(display, False)
    finally:
        x11.XCloseDisplay(display)


def run():
    with subprocess.Popen(["Xvfb", "-displayfd", "1", "-nolisten", "tcp", "-ac",
                           "-screen", "0", "1280x900x24"], stdout=subprocess.PIPE, text=True) as server:
        try:
            display = ":" + server.stdout.readline().strip()
            env = dict(os.environ, DISPLAY=display, FIELD_DISPLAY=display)
            cli = Path("node_modules/playwright/cli.js")
            return subprocess.call(["node", str(cli), "test", "-c", "playwright.field.config.ts", *sys.argv[1:]], env=env)
        finally:
            server.terminate()


if __name__ == "__main__":
    if sys.argv[1:] in (["--confirm-permission"], ["--open-action"]):
        send_native_keys(sys.argv[1])
    else:
        sys.exit(run())
