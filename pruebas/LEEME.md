# Comprobaciones automáticas de Ronda

Todo corre con **datos ficticios** y un **servidor local** que usa las mismas funciones SQL que Supabase.
Ninguna prueba se conecta a la base real de Gervital ni a la de prueba en la nube.

## Qué hace falta

- Node 22, Python 3 y PostgreSQL 16 en la misma máquina, con permiso de administrador (los scripts usan `su postgres`).
- `npm install` en esta carpeta (Playwright 1.63 y axe-core 4.14.1). Si Playwright no encuentra el navegador: `npx playwright install chromium`.
- La raíz del repositorio servida en el puerto 8765: `python3 -m http.server 8765` (desde la raíz).

## Cómo se corren

| Qué | Comando | Cuántas |
|---|---|---|
| Funcionamiento: registro, conflictos, sin conexión, sesión, roles, demo | `sh correr-todo.sh` | 143 |
| Revisión final (app y servidor del 16/12) | `node prueba5.js` | 54 |
| La misma revisión contra el servidor anterior (tiene que fallar) | `SIN_REVISION=1 node prueba5.js servidor` | 21 de 28 fallan |
| Las 47 pantallas: captura, zonas tocables, contraste de texto, desborde | `node walk.js salida/w390 390 844` | 47 |
| Lo mismo con letra del sistema al 200 % | `node walk.js salida/z200 360 740 '' '' 200` | 47 |
| Lo mismo con la letra más grande de la app | `node walk.js salida/mayor320 320 568 mayor` | 47 |
| Lo mismo con espaciado de texto ampliado (WCAG 1.4.12) | `ESPACIADO=1 node walk.js salida/esp 360 740` | 47 |
| Análisis automático de accesibilidad (axe-core) | `node acc.js salida/axe 390 844` | 47 |
| Teclado, foco, contraste de controles | `node acc2.js` y `node foco.js 390 844` | |
| Qué se sale de la pantalla con letra del sistema ampliada | `node zoom.js 200 360 740` | |
| Hojas de contacto para revisar las capturas a ojo | `python3 hoja3.py salida/w390 salida/hojas 4 420 920` | |

`srv/reset.sh` arma la base local desde cero: el esquema de producción (`supabase/pruebas/produccion-esquema.sql`, solo estructura, sin datos)
más las migraciones. `srv/nube-local.js` atiende las llamadas de la app a Supabase con esa base.

## Lo que estas pruebas no demuestran

- No reemplazan una prueba en los celulares del centro ni con el equipo de Gervital.
- No prueban la alarma nativa de Android con el celular bloqueado (eso necesita un celular real).
- Un resultado favorable de axe-core no demuestra accesibilidad completa: no reemplaza probar con TalkBack o VoiceOver.
