# Ronda · registro de rondas de medicación (Gervital)

Ronda avisa cuándo llega cada ronda de medicación del centro de día y registra lo que el equipo informa en cada toma:
si se dio, si no se dio y por qué, o si la persona no vino. Queda escrito quién lo anotó, a qué hora y cada corrección.

Ronda **registra lo que declara el equipo**. No comprueba que una persona haya recibido la medicación, no prescribe,
no calcula dosis y no cambia indicaciones médicas. **No está en uso en Gervital**: la validación con el equipo
(coordinación técnica y cuidadoras) está pendiente.

Proyecto Integrador, Licenciatura en Diseño Multimedia, Universidad ORT Uruguay (María Paz Cioli, 2026-2027).

## Qué hay en este repositorio

| Carpeta | Qué es | Estado |
|---|---|---|
| `ronda3/` | **Ronda 4.2**, la app actual (web instalable, sin dependencias). Versión y compilación en `ronda3/js/version.js`. | Versión candidata |
| `evaluacion/` | Demostración para docentes: la misma app con datos ficticios, sin servidor. Se arma con `herramientas/armar-evaluacion.py`. | Demo académica |
| `android-app/` | App de Android (Capacitor) que envuelve `ronda3/` y agrega una alarma nativa que suena con el celular bloqueado. | Prueba, sin tiendas |
| `supabase/` | Servidor: migraciones SQL, función de avisos (`functions/ronda-avisos`), copia de seguridad y recuperación (`operacion/`), restauración (`pruebas/`). | |
| `pruebas/` | Comprobaciones automáticas con datos ficticios y servidor local. Ver `pruebas/LEEME.md`. | |
| `herramientas/` | `armar-evaluacion.py` (arma la demo). `tema-bordo.py` ya se aplicó: **no volver a correrlo**. | |
| raíz (`index.html`, `css/`, `js/`…) y `simple/` | Versiones anteriores (noviembre de 2026), guardadas como historia del proyecto. | Históricas |

## Cómo funciona

- **Web instalable.** HTML, CSS y JavaScript sin bibliotecas externas. Guarda en el navegador (IndexedDB) lo necesario para
  funcionar sin conexión, y sincroniza con el servidor cuando vuelve internet. Un registro que todavía no llegó al servidor
  se marca «Sin enviar».
- **Servidor (Supabase).** Una base Postgres con funciones `security definer`: la app solo llama a esas funciones con una clave
  pública (la clave «publishable» de Supabase, que está pensada para ir en el cliente y no es un secreto). Las reglas importantes
  (permisos por rol, que un registro cerrado no se borre, el rastro de correcciones, el límite de intentos de ingreso,
  el vencimiento de sesiones) se cumplen en el servidor, no solo en la app.
- **Cuentas.** Cada persona del equipo entra con su usuario y contraseña. Coordinación crea los usuarios. No hay registro abierto.
- **Alarmas.** Con la app abierta suena dentro de la app. Con la app cerrada, en Android, la alarma nativa (AlarmManager)
  programa las rondas de los próximos 7 días. En otros celulares depende de los avisos del navegador, que pueden demorarse o no llegar:
  **ninguna alarma está garantizada**.

## Entornos

| Entorno | Para qué | Datos |
|---|---|---|
| Demo académica (`evaluacion/`) | Docentes y presentación | Ficticios, solo en el navegador de cada persona |
| Proyecto de prueba en Supabase (`ronda-prueba`) | Probar con dos celulares y la app de Android | Ficticios |
| Proyecto de producción en Supabase | Uso real, **todavía no habilitado** | No se cargan ni migran datos reales sin autorización de Gervital |

## Publicación

- La web se publica con GitHub Pages desde la rama `main` (carpetas `ronda3/` y `evaluacion/`).
- La app de Android la compila GitHub Actions (`.github/workflows/android.yml`) y la deja en los *releases* del repositorio:
  `ronda-prueba` (cada cambio, para probar) y `android-latest` (solo cuando se pide, con `[publicar-apk]` en el mensaje).
- La firma de la app de Android que está en el repositorio es **de prueba**. Para distribuirla de verdad hay que generar una firma
  propia y guardarla como secreto del repositorio, fuera del código.

## Correr la app en una computadora

```
python3 -m http.server 8765      # desde la raíz del repositorio
```
y abrir `http://localhost:8765/ronda3/` (app) o `http://localhost:8765/evaluacion/` (demo).

## Servidor: aplicar y volver atrás

Las migraciones están en `supabase/migrations/` y se aplican en orden de fecha. Antes de aplicar en producción: copia de
seguridad (`supabase/operacion/copia-de-seguridad.sql`). Para volver atrás la revisión del 16/12/2026:
`supabase/pruebas/volver-de-20261216.sql` (comprobado en la base local: deja las funciones exactamente como antes).

## Licencias

- Código: de la autora, desarrollado para el Proyecto Integrador.
- Tipografía Figtree: SIL Open Font License 1.1 (`ronda3/fonts/OFL-Figtree.txt`).
- Logo de Gervital: propiedad de Gervital.
- Capacitor: licencia MIT. Supabase: servicio externo, con sus propios términos y límites de uso.
