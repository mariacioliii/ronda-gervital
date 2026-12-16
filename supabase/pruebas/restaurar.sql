-- Para deshacer solo la revisión del 16/12/2026 (20261216_revision_final.sql) alcanza con volver-de-20261216.sql.
-- Este archivo es para volver a antes del 8/12: primero volver-de-20261216.sql (si se aplicó) y después lo de abajo.
-- RESTAURACIÓN: deja la base como estaba antes de las migraciones del 8/12 (20261208 y 20261209).
-- Requiere haber ejecutado antes respaldo-antes-de-migrar.sql.
--
-- Paso A (alcanza en casi todos los casos, no pierde nada): vuelve a abrir las funciones anteriores,
--   para que la versión publicada de la app siga funcionando, y quita lo nuevo.
--   Los registros hechos después de migrar NO se pierden: quedan en public.docs.
-- Paso B (solo si los datos quedaron mal): vuelve los datos al momento de la copia. Está comentado: pierde lo registrado después.
begin;
-- A1. Funciones anteriores otra vez disponibles para la app
grant execute on function public.ronda_entrar(text, text), public.ronda_bajar(text, bigint), public.ronda_subir(text, jsonb),
  public.ronda_cuenta_guardar(text, text, text, text, boolean), public.ronda_cambiar_pass(text, text, text),
  public.ronda_suscribir(text, jsonb, text), public.ronda_desuscribir(text, text), public.ronda_crear(text, text),
  public.ronda_primer_admin(text, text, text, text), public.ronda_hay_cuentas() to anon, authenticated;
-- A2. Quitar lo nuevo (la bitácora «eventos» se guarda en el esquema de respaldo antes de quitarla)
create table if not exists respaldo_20261208.eventos_al_restaurar as table public.eventos;
drop function if exists public.ronda_entrar2(text, text), public.ronda_salir(text), public.ronda_subir2(text, jsonb), public.ronda_bajar2(text, bigint),
  public.ronda_historia(text, text, text), public.ronda_cuenta_guardar2(text, text, text, text, boolean), public.ronda_cambiar_pass2(text, text, text),
  public.ronda_suscribir2(text, jsonb), public.ronda_desuscribir2(text, text), public.ronda_alarmas(text, int),
  public.ronda_sesion(text), public.ronda_pass_revisar(text, text), public.ronda_hash(text) cascade;
drop table if exists public.eventos, public.sesiones cascade;
drop function if exists public.eventos_solo_alta() cascade;
-- A3. Los registros que quedaron con marcas de la versión nueva (dos registros, revisión) siguen siendo válidos para la app anterior:
--     son campos extra dentro del mismo documento y la versión publicada los ignora.
commit;

-- Paso B: volver los DATOS al momento de la copia SIN perder lo registrado después.
-- Solo si los datos quedaron mal. Se hace en tres partes; leer el resultado de B1 antes de seguir.
--
-- B0. Antes de tocar nada, otra copia del estado actual (por si la restauración sale mal se puede volver acá)
-- begin;
-- create schema if not exists respaldo_antes_de_restaurar;
-- revoke all on schema respaldo_antes_de_restaurar from public, anon, authenticated;
-- create table respaldo_antes_de_restaurar.docs as table public.docs;
-- create table respaldo_antes_de_restaurar.cuentas as table public.cuentas;
-- commit;
--
-- B1. Qué se registró DESPUÉS de la copia (solo lectura). Si esta lista no está vacía, esos registros se conservan en B2.
-- select d.tienda, d.id, d.seq, d.actualizado, d.data->>'estado' as estado
--   from public.docs d left join respaldo_20261208.docs r using (centro, tienda, id)
--  where d.tienda in ('registros', 'ausencias') and (r.id is null or d.seq > r.seq)
--  order by d.seq;
--
-- B2. Restaurar: personas, medicación, usuarios y ajustes vuelven a la copia; los registros y ausencias
--     posteriores a la copia se vuelven a poner encima, con números de secuencia nuevos para que todos los celulares los bajen.
-- begin;
-- create temp table posteriores on commit drop as
--   select d.* from public.docs d left join respaldo_20261208.docs r using (centro, tienda, id)
--    where d.tienda in ('registros', 'ausencias') and (r.id is null or d.seq > r.seq);
-- truncate public.docs, public.cuentas, public.intentos, public.avisos_sub, public.avisos_enviados;
-- insert into public.cuentas select * from respaldo_20261208.cuentas;
-- insert into public.docs select * from respaldo_20261208.docs;
-- insert into public.avisos_sub select * from respaldo_20261208.avisos_sub;
-- insert into public.avisos_enviados select * from respaldo_20261208.avisos_enviados;
-- select setval('public.docs_seq', greatest((select docs_seq from respaldo_20261208.control), (select coalesce(max(seq), 1) from respaldo_antes_de_restaurar.docs)));
-- insert into public.docs (centro, tienda, id, data, borrado, seq, actualizado)
--   select centro, tienda, id, data, borrado, nextval('public.docs_seq'), actualizado from posteriores
--   on conflict (centro, tienda, id) do update set data = excluded.data, borrado = excluded.borrado, seq = excluded.seq, actualizado = excluded.actualizado;
-- commit;
-- Después de B2, en cada celular: cerrar sesión y volver a entrar (baja todo de nuevo).

-- Comprobación: tiene que listar solo las funciones anteriores, todas con permiso para anon menos ronda_centro.
select p.proname, has_function_privilege('anon', p.oid, 'execute') as anon from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'ronda\_%' order by 1;
