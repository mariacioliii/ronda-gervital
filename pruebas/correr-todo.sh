#!/bin/sh
# Corre los seis grupos de comprobaciones funcionales (143) y deja un resumen por grupo.
# Antes: servir la raíz del repositorio en http://localhost:8765 (python3 -m http.server 8765) y tener PostgreSQL 16 local.
cd "$(dirname "$0")"
out=${1:-salida/pruebas}
mkdir -p $out
node prueba.js $out/p1 > $out/p1.txt 2>&1; echo "p1 $(tail -1 $out/p1.txt)"
sh srv/reset.sh; node prueba2.js una > $out/p2una.txt 2>&1; echo "p2una $(tail -1 $out/p2una.txt)"
sh srv/reset.sh cierre; node prueba2.js dos > $out/p2dos.txt 2>&1; echo "p2dos $(tail -1 $out/p2dos.txt)"
sh srv/reset.sh; node prueba3.js una > $out/p3una.txt 2>&1; echo "p3una $(tail -1 $out/p3una.txt)"
sh srv/reset.sh cierre; node prueba3.js dos > $out/p3dos.txt 2>&1; echo "p3dos $(tail -1 $out/p3dos.txt)"
sh srv/reset.sh; node prueba4.js > $out/p4.txt 2>&1; echo "p4 $(tail -1 $out/p4.txt)"
