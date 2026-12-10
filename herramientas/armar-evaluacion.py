#!/usr/bin/env python3
"""Arma la carpeta evaluacion/ (demo para docentes) a partir de ronda3/.
La copia queda marcada con RONDA_EVAL: siempre es demostración, guarda sus datos en el navegador de cada persona
(base y claves propias) y nunca habla con ningún servidor. No toca ronda3/ ni la app publicada.
Uso: python3 herramientas/armar-evaluacion.py   (desde la raíz del repositorio)"""
import shutil, pathlib, re
raiz = pathlib.Path(__file__).resolve().parent.parent
src, dst = raiz / "ronda3", raiz / "evaluacion" / "app"
if dst.exists(): shutil.rmtree(dst)
shutil.copytree(src, dst)
i = dst / "index.html"; h = i.read_text()
assert '<script src="js/version.js"></script>' in h
h = h.replace('<script src="js/version.js"></script>', '<script>window.RONDA_EVAL = true;</script>\n<script src="js/version.js"></script>')
h = h.replace("<title>Ronda · Gervital</title>", "<title>Ronda · Demostración para evaluación</title>")
h = h.replace('<meta name="viewport"', '<meta name="robots" content="noindex">\n<meta name="viewport"', 1)
i.write_text(h)
s = dst / "sw.js"; t = s.read_text(); assert '"ronda3-c"' in t
s.write_text(t.replace('"ronda3-c"', '"ronda-eval-c"'))
m = dst / "manifest.webmanifest"; t = m.read_text()
m.write_text(t.replace('"name": "Ronda · Gervital"', '"name": "Ronda · Demostración"').replace('"short_name": "Ronda"', '"short_name": "Ronda demo"'))
print("evaluacion/app lista:", sum(1 for _ in dst.rglob("*") if _.is_file()), "archivos")
