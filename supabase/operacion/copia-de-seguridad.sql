-- Ronda · copia de seguridad fuera de Supabase (el plan gratis no hace copias automáticas).
-- Ejecutar en el editor SQL y usar «Export → CSV». Guardar el archivo con la fecha en una carpeta de Gervital.
-- Contiene personas, remedios, registros, ausencias, usuarios (sin contraseñas) y la bitácora. No contiene contraseñas ni claves.
-- Los datos vuelven a cargarse desde la columna «data» de las filas «docs» (insert en public.docs con el mismo centro, tienda e id).
select 'docs' as tabla, d.centro::text, d.tienda, d.id, d.data::text as data, d.borrado, d.seq::text as seq, null::text as extra
  from public.docs d
union all
select 'eventos', e.centro::text, e.tienda, e.id, e.data::text, null, e.n::text, coalesce(e.staff, '') || ' · ' || e.resultado || ' · ' || e.cuando::text
  from public.eventos e
order by 1, 2, 3, 4;
