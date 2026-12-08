// Copia Ronda (../ronda3) a www/ y le suma el puente con la alarma nativa de Android.
import { cpSync, rmSync, readFileSync, writeFileSync, copyFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const www = join(raiz, "www");
rmSync(www, { recursive: true, force: true });
cpSync(join(raiz, "..", "ronda3"), www, { recursive: true });
rmSync(join(www, "sw.js"), { force: true }); // dentro de la app no hace falta service worker
copyFileSync(join(raiz, "web-extra", "nativo.js"), join(www, "js", "nativo.js"));

const idx = join(www, "index.html");
let html = readFileSync(idx, "utf8");
const marca = '<script src="js/app.js"></script>';
if (!html.includes(marca)) throw new Error("No encontré app.js en index.html");
// «Ronda · Prueba» (RONDA_PRUEBA=1): la misma app, pero contra el entorno de pruebas (otro servidor, datos ficticios) y con una franja que lo dice.
const prueba = process.env.RONDA_PRUEBA === "1"
  ? 'window.RONDA_PRUEBA = true; window.RONDA_NUBE = { url: "https://lvycmdfamfpabenaaruc.supabase.co", key: "sb_publishable_6RupDYqMpn6MmVkgmmf30g_ZdV5-6bh", vapid: "" }; '
  : "";
html = html.replace(marca, '<script>' + prueba + 'window.RONDA_SINGLE = true; window.RONDA_NATIVA = true;</script>\n<script src="js/nativo.js"></script>\n' + marca);
writeFileSync(idx, html);
console.log(prueba ? "www listo (Ronda · Prueba, entorno de pruebas)" : "www listo");
