/* Ronda · Gervital — datos de ejemplo para presentar y probar */
"use strict";

async function cargarEjemplo(adminId) {
  const hoy = today();
  const inicio = addDays(hoy, -14);
  const equipo = [
    { id: "u-lucia", nombre: "Lucía Gómez", rol: "Enfermería", admin: false },
    { id: "u-martin", nombre: "Martín Acosta", rol: "Cuidado", admin: false },
    { id: "u-sofia", nombre: "Sofía Núñez", rol: "Psicomotricidad", admin: false, activo: false },
  ];
  for (const e of equipo) saveStaff({ id: e.id, nombre: e.nombre, rol: e.rol, admin: e.admin, activo: e.activo !== false, creado: Date.now() });

  const P = [
    ["p-elena", "Elena Rodríguez", [1, 3, 5], "Prefiere que le cuenten para qué es cada pastilla. Toma con jugo.",
      [["Losartán", "50 mg", "Con el desayuno", ["09:00"]], ["Metformina", "850 mg", "Con comida", ["09:00", "13:00"]]]],
    ["p-julio", "Julio Martínez", [1, 2, 3, 4, 5], "Usa audífono del lado derecho. Hablarle de frente.",
      [["Levotiroxina", "75 mcg", "Media hora antes de comer", ["09:00"]], ["Donepecilo", "10 mg", "", ["13:00"]]]],
    ["p-marta", "Marta Silva", [1, 3, 5], "Le cuesta tragar comprimidos grandes: se pueden partir.",
      [["Atorvastatina", "20 mg", "", ["13:00"]], ["Calcio + vitamina D", "600 mg", "Con el almuerzo", ["13:00"]]]],
    ["p-raul", "Raúl Fernández", [1, 2, 4], "Controlar presión los lunes.",
      [["Enalapril", "10 mg", "", ["09:00", "16:00"]], ["Aspirina", "100 mg", "Con el almuerzo", ["13:00"]]]],
    ["p-nelly", "Nelly Pereira", [2, 4], "Viene martes y jueves.",
      [["Omeprazol", "20 mg", "Antes del desayuno", ["09:00"]], ["Quetiapina", "25 mg", "", ["16:00"]]]],
    ["p-hector", "Héctor González", [1, 2, 3, 4, 5], "Le gusta tomar la medicación en el patio.",
      [["Furosemida", "40 mg", "Por la mañana", ["09:00"]], ["Memantina", "10 mg", "", ["09:00", "16:00"]]]],
    ["p-blanca", "Blanca Sosa", [1, 3, 5], "Dolor de rodilla: avisar si refiere más dolor.",
      [["Sertralina", "50 mg", "Con el desayuno", ["09:00"]], ["Paracetamol", "1 g", "", ["15:00"]]]],
    ["p-carlos", "Carlos Ramos", [1, 2, 3, 4, 5], "",
      [["Amlodipina", "5 mg", "", ["09:00"]], ["Metformina", "500 mg", "Con el almuerzo", ["13:00"]]]],
    ["p-rosa", "Rosa Díaz", [2, 4], "Dejó de venir en setiembre.",
      [["Enalapril", "5 mg", "", ["09:00"]]], false],
  ];
  // Sin alergias ni contactos ni teléfonos: el equipo pidió sacarlos (prueba del 19/11) y la app no los usa.
  for (const [id, nombre, dias, notas, meds, activo] of P) {
    savePersona({ id, nombre, dias, notas, activo: activo !== false, creado: Date.now() });
    meds.forEach(([n, dosis, indic, horas], i) => saveMed({ id: `${id}-m${i}`, pid: id, nombre: n, dosis, indicacion: indic, horas, activo: true, creado: Date.now() }));
  }

  // Historial de las últimas dos semanas
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const quienes = ["u-lucia", "u-lucia", "u-lucia", "u-martin", adminId];
  const regs = [];
  for (let d = inicio; d < hoy; d = addDays(d, 1)) {
    const wd = weekday(d);
    if (wd === 0 || wd === 6) continue;
    const faltan = new Set();
    if (rnd() < 0.5) { const act = S.personas.filter((p) => asisteEl(p, d)); const p = act[Math.floor(rnd() * act.length)]; if (p) { faltan.add(p.id); const a = { id: `${d}|${p.id}`, fecha: d, pid: p.id, motivo: "Avisó la familia", por: "u-lucia", ts: dateFromISO(d).getTime() }; S.aus.set(a.id, a); } }
    for (const t of tomasDe(d)) {
      if (faltan.has(t.p.id)) continue;
      const x = rnd();
      if (x < 0.035) continue; // quedó sin registrar
      const por = quienes[Math.floor(rnd() * quienes.length)];
      const real = hm(mins(t.hora) + Math.floor(rnd() * 14));
      const base = { id: t.id, fecha: d, pid: t.p.id, medId: t.m.id, hora: t.hora, pNombre: t.p.nombre, medNombre: t.m.nombre, medDosis: t.m.dosis, por };
      const ts = new Date(`${d}T${real}:00`).getTime();
      if (x < 0.075) regs.push({ ...base, estado: "nodada", motivo: MOTIVOS[Math.floor(rnd() * 3)], horaReal: real, ts });
      else regs.push({ ...base, estado: "dada", horaReal: real, ts });
    }
  }
  regs.forEach((r) => S.reg.set(r.id, r));
  await DB.putMany("registros", regs);
  await DB.putMany("ausencias", [...S.aus.values()]);
  saveCfg({ inicio });
}
