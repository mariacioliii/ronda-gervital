-- Esquema de Ronda tal como está en producción (leído el 8/12/2026 de pg_catalog, sin datos ni claves).
-- Sirve para armar un entorno de pruebas igual al real y como referencia para restaurar las funciones.
-- No incluye: la tabla resonancias_obras (es de otra pieza), el trabajo de pg_cron ni la función de avisos.

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

create sequence if not exists public.docs_seq;

create table public.centros (id uuid default gen_random_uuid() not null, clave_hash text not null, nombre text, creado timestamp with time zone default now() not null);
create table public.cuentas (usuario text not null, centro uuid not null, staff text not null, hash text not null, clave_centro text not null, activo boolean default true not null, creado timestamp with time zone default now() not null);
create table public.docs (centro uuid not null, tienda text not null, id text not null, data jsonb, borrado boolean default false not null, seq bigint default nextval('public.docs_seq'::regclass) not null, actualizado timestamp with time zone default now() not null);
create table public.intentos (usuario text not null, cuando timestamp with time zone default now() not null);
create table public.privado (k text not null, v text not null);
create table public.avisos_sub (endpoint text not null, centro uuid not null, sub jsonb not null, staff text, creado timestamp with time zone default now() not null);
create table public.avisos_enviados (centro uuid not null, clave text not null, enviado timestamp with time zone default now() not null);

alter table public.centros add constraint centros_pkey primary key (id);
alter table public.centros add constraint centros_clave_hash_key unique (clave_hash);
alter table public.cuentas add constraint cuentas_pkey primary key (usuario);
alter table public.cuentas add constraint cuentas_centro_staff_key unique (centro, staff);
alter table public.cuentas add constraint cuentas_centro_fkey foreign key (centro) references public.centros(id) on delete cascade;
alter table public.docs add constraint docs_pkey primary key (centro, tienda, id);
alter table public.docs add constraint docs_centro_fkey foreign key (centro) references public.centros(id) on delete cascade;
alter table public.docs add constraint docs_tienda_check check ((tienda = any (array['kv'::text, 'staff'::text, 'personas'::text, 'meds'::text, 'registros'::text, 'ausencias'::text])));
alter table public.privado add constraint privado_pkey primary key (k);
alter table public.avisos_sub add constraint avisos_sub_pkey primary key (endpoint);
alter table public.avisos_sub add constraint avisos_sub_centro_fkey foreign key (centro) references public.centros(id) on delete cascade;
alter table public.avisos_enviados add constraint avisos_enviados_pkey primary key (centro, clave);
alter table public.avisos_enviados add constraint avisos_enviados_centro_fkey foreign key (centro) references public.centros(id) on delete cascade;
create index avisos_sub_centro on public.avisos_sub using btree (centro);
create index docs_centro_seq on public.docs using btree (centro, seq);

-- Todas las tablas con seguridad por fila activada y sin políticas: nadie las lee desde la API.
alter table public.centros enable row level security;
alter table public.cuentas enable row level security;
alter table public.docs enable row level security;
alter table public.intentos enable row level security;
alter table public.privado enable row level security;
alter table public.avisos_sub enable row level security;
alter table public.avisos_enviados enable row level security;
revoke all on public.centros, public.cuentas, public.docs, public.intentos, public.privado, public.avisos_sub, public.avisos_enviados from anon, authenticated;

create or replace function public.ronda_centro(p_clave text) returns uuid language sql stable security definer set search_path to '' as $function$
  select id from public.centros where clave_hash = encode(sha256(convert_to(p_clave, 'UTF8')), 'hex')
$function$;

create or replace function public.ronda_suscribir(p_clave text, p_sub jsonb, p_staff text default null::text) returns boolean language plpgsql security definer set search_path to '' as $function$
declare c uuid := public.ronda_centro(p_clave);
begin
  if c is null then raise exception 'centro no encontrado'; end if;
  if p_sub->>'endpoint' is null or left(p_sub->>'endpoint', 8) <> 'https://' then raise exception 'suscripción inválida'; end if;
  insert into public.avisos_sub (endpoint, centro, sub, staff) values (p_sub->>'endpoint', c, p_sub, p_staff)
  on conflict (endpoint) do update set centro = excluded.centro, sub = excluded.sub, staff = excluded.staff;
  return true;
end $function$;

create or replace function public.ronda_bajar(p_clave text, p_desde bigint default 0) returns table(tienda text, id text, data jsonb, borrado boolean, seq bigint) language plpgsql stable security definer set search_path to '' as $function$
declare c uuid := public.ronda_centro(p_clave);
begin
  if c is null then raise exception 'centro no encontrado'; end if;
  return query select d.tienda, d.id, d.data, d.borrado, d.seq from public.docs d
    where d.centro = c and d.seq > coalesce(p_desde, 0) order by d.seq limit 5000;
end $function$;

create or replace function public.ronda_cambiar_pass(p_usuario text, p_actual text, p_nueva text) returns boolean language plpgsql security definer set search_path to '' as $function$
declare u text := lower(trim(coalesce(p_usuario, ''))); r record;
begin
  if length(coalesce(p_nueva, '')) < 4 then raise exception 'contraseña corta'; end if;
  select * into r from public.cuentas where usuario = u and activo;
  if r is null or r.hash <> extensions.crypt(coalesce(p_actual, ''), r.hash) then return false; end if;
  update public.cuentas set hash = extensions.crypt(p_nueva, extensions.gen_salt('bf')) where usuario = u;
  return true;
end $function$;

create or replace function public.ronda_crear(p_clave text, p_nombre text default 'Gervital'::text) returns boolean language plpgsql security definer set search_path to '' as $function$
begin
  if length(coalesce(p_clave, '')) < 24 then raise exception 'clave corta'; end if;
  insert into public.centros (clave_hash, nombre) values (encode(sha256(convert_to(p_clave, 'UTF8')), 'hex'), left(p_nombre, 80))
  on conflict (clave_hash) do nothing;
  return true;
end $function$;

create or replace function public.ronda_cuenta_guardar(p_clave text, p_staff text, p_usuario text, p_pass text default null::text, p_activo boolean default true) returns boolean language plpgsql security definer set search_path to '' as $function$
declare c uuid := public.ronda_centro(p_clave); u text := lower(trim(coalesce(p_usuario, '')));
begin
  if c is null then raise exception 'centro no encontrado'; end if;
  if length(u) < 3 then raise exception 'usuario corto'; end if;
  if exists (select 1 from public.cuentas where usuario = u and not (centro = c and staff = p_staff)) then raise exception 'usuario ocupado'; end if;
  if p_pass is not null and length(p_pass) < 4 then raise exception 'contraseña corta'; end if;
  if exists (select 1 from public.cuentas where centro = c and staff = p_staff) then
    update public.cuentas set usuario = u, activo = coalesce(p_activo, true),
      hash = case when p_pass is null then hash else extensions.crypt(p_pass, extensions.gen_salt('bf')) end
    where centro = c and staff = p_staff;
  else
    if p_pass is null then raise exception 'falta contraseña'; end if;
    insert into public.cuentas (usuario, centro, staff, hash, clave_centro, activo)
    values (u, c, p_staff, extensions.crypt(p_pass, extensions.gen_salt('bf')), p_clave, coalesce(p_activo, true));
  end if;
  return true;
end $function$;

create or replace function public.ronda_desuscribir(p_clave text, p_endpoint text) returns boolean language plpgsql security definer set search_path to '' as $function$
begin
  delete from public.avisos_sub where endpoint = p_endpoint and centro = public.ronda_centro(p_clave);
  return true;
end $function$;

create or replace function public.ronda_entrar(p_usuario text, p_pass text) returns jsonb language plpgsql security definer set search_path to '' as $function$
declare u text := lower(trim(coalesce(p_usuario, ''))); r record;
begin
  delete from public.intentos where cuando < now() - interval '15 minutes';
  if (select count(*) from public.intentos where usuario = u) >= 8 then raise exception 'muchos intentos'; end if;
  select * into r from public.cuentas where usuario = u and activo;
  if r is null or r.hash <> extensions.crypt(coalesce(p_pass, ''), r.hash) then
    insert into public.intentos (usuario) values (u);
    return null;
  end if;
  delete from public.intentos where usuario = u;
  return jsonb_build_object('clave', r.clave_centro, 'staff', r.staff);
end $function$;

create or replace function public.ronda_hay_cuentas() returns boolean language sql stable security definer set search_path to '' as $function$ select exists (select 1 from public.cuentas) $function$;

create or replace function public.ronda_primer_admin(p_clave text, p_usuario text, p_pass text, p_staff text) returns boolean language plpgsql security definer set search_path to '' as $function$
declare c uuid := public.ronda_centro(p_clave);
begin
  if c is null then raise exception 'centro no encontrado'; end if;
  if exists (select 1 from public.cuentas) then raise exception 'ya hay cuentas'; end if;
  if length(coalesce(p_pass, '')) < 4 then raise exception 'contraseña corta'; end if;
  insert into public.cuentas (usuario, centro, staff, hash, clave_centro)
  values (lower(trim(p_usuario)), c, p_staff, extensions.crypt(p_pass, extensions.gen_salt('bf')), p_clave);
  return true;
end $function$;

create or replace function public.ronda_subir(p_clave text, p_docs jsonb) returns bigint language plpgsql security definer set search_path to '' as $function$
declare c uuid := public.ronda_centro(p_clave); d jsonb;
begin
  if c is null then raise exception 'centro no encontrado'; end if;
  if jsonb_array_length(p_docs) > 2000 then raise exception 'demasiados'; end if;
  for d in select * from jsonb_array_elements(p_docs) loop
    insert into public.docs (centro, tienda, id, data, borrado)
    values (c, d->>'tienda', d->>'id', d->'data', coalesce((d->>'borrado')::boolean, false))
    on conflict (centro, tienda, id) do update
      set data = excluded.data, borrado = excluded.borrado, seq = nextval('public.docs_seq'), actualizado = now();
  end loop;
  return (select coalesce(max(seq), 0) from public.docs where centro = c);
end $function$;

-- Permisos de las funciones en producción: todas abiertas a la API menos ronda_centro.
revoke all on function public.ronda_centro(text) from public, anon, authenticated;
