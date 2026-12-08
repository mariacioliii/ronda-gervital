-- COPIA DE SEGURIDAD dentro de la misma base, para ejecutar en producción JUSTO ANTES de la migración.
-- Queda en un esquema aparte (respaldo_20261208) que la API no expone: nadie lo lee desde la app.
-- No saca datos de Supabase ni deja contraseñas en archivos. Se borra cuando la versión nueva esté validada.
begin;
create schema if not exists respaldo_20261208;
revoke all on schema respaldo_20261208 from public, anon, authenticated;
create table respaldo_20261208.centros as table public.centros;
create table respaldo_20261208.cuentas as table public.cuentas;
create table respaldo_20261208.docs as table public.docs;
create table respaldo_20261208.intentos as table public.intentos;
create table respaldo_20261208.avisos_sub as table public.avisos_sub;
create table respaldo_20261208.avisos_enviados as table public.avisos_enviados;
create table respaldo_20261208.privado as table public.privado;
create table respaldo_20261208.funciones as
  select p.oid::regprocedure::text as firma, pg_get_functiondef(p.oid) as definicion, p.proacl::text as permisos
  from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'ronda\_%';
create table respaldo_20261208.control as
  select now() as hecho, (select count(*) from public.docs) as docs, (select coalesce(max(seq), 0) from public.docs) as seq_max,
         (select count(*) from public.cuentas) as cuentas, (select last_value from public.docs_seq) as docs_seq;
commit;
select * from respaldo_20261208.control;
