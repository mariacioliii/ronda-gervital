-- Ronda 4.2 · registros sin sobrescritura silenciosa, sesiones y bitácora
-- Es ADITIVA: no cambia las funciones que usa la versión publicada, así que se puede aplicar antes de publicar la app.
-- Qué agrega:
--   sesiones  → cada ingreso deja un token; el servidor sabe QUIÉN manda cada cambio (no se lo cree al celular)
--   eventos   → bitácora que solo crece: cada intento de guardar un registro o una ausencia, quién, cuándo y qué pasó
--   ronda_subir2 → un registro solo se reemplaza si quien lo manda vio la última versión; si no, queda marcado
--                  «conflicto» junto al registro original, sin pisarlo

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.sesiones (
  token_hash text primary key,
  centro uuid not null references public.centros(id) on delete cascade,
  staff text not null,
  creado timestamptz not null default now(),
  visto timestamptz not null default now()
);
create index if not exists sesiones_centro_staff on public.sesiones (centro, staff);
alter table public.sesiones enable row level security;
revoke all on public.sesiones from anon, authenticated;

create table if not exists public.eventos (
  n bigint generated always as identity primary key,
  centro uuid not null references public.centros(id) on delete cascade,
  tienda text not null,
  id text not null,
  staff text,
  cuando timestamptz not null default now(),
  resultado text not null,          -- guardado · igual · conflicto · descartado · borrado · sin permiso
  base bigint,                      -- versión que había visto el celular (null = creía que no existía)
  data jsonb
);
create index if not exists eventos_doc on public.eventos (centro, tienda, id, n);
alter table public.eventos enable row level security;
revoke all on public.eventos from anon, authenticated;

-- La bitácora no se edita ni se borra, ni siquiera desde otras funciones
create or replace function public.eventos_solo_alta() returns trigger language plpgsql set search_path = '' as $$
begin raise exception 'la bitácora no se modifica'; end $$;
drop trigger if exists eventos_inmutable on public.eventos;
create trigger eventos_inmutable before update or delete on public.eventos for each row execute function public.eventos_solo_alta();

create or replace function public.ronda_hash(p text) returns text language sql immutable set search_path = ''
as $$ select encode(sha256(convert_to(coalesce(p, ''), 'UTF8')), 'hex') $$;

-- Ingreso: igual que ronda_entrar, y además abre una sesión
create or replace function public.ronda_entrar2(p_usuario text, p_pass text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare u text := lower(trim(coalesce(p_usuario, ''))); r record; t text;
begin
  delete from public.intentos where cuando < now() - interval '15 minutes';
  if (select count(*) from public.intentos where usuario = u) >= 8 then raise exception 'muchos intentos'; end if;
  select * into r from public.cuentas where usuario = u and activo;
  if r is null or r.hash <> extensions.crypt(coalesce(p_pass, ''), r.hash) then
    insert into public.intentos (usuario) values (u);
    return null;
  end if;
  delete from public.intentos where usuario = u;
  delete from public.sesiones where visto < now() - interval '90 days';
  t := translate(encode(extensions.gen_random_bytes(32), 'base64'), '+/=', '-_');
  insert into public.sesiones (token_hash, centro, staff) values (public.ronda_hash(t), r.centro, r.staff);
  return jsonb_build_object('clave', r.clave_centro, 'staff', r.staff, 'token', t);
end $$;

create or replace function public.ronda_salir(p_token text)
returns boolean language plpgsql security definer set search_path = ''
as $$ begin delete from public.sesiones where token_hash = public.ronda_hash(p_token); return true; end $$;

-- Guardar cambios. Devuelve { seq, aceptados: [{tienda,id,seq}], conflictos: [{tienda,id,data,seq}], rechazados: [{tienda,id,motivo}] }
create or replace function public.ronda_subir2(p_token text, p_docs jsonb)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  ses record; c uuid; s text; d jsonb; cur record; hay boolean;
  t text; i text; dat jsonb; bor boolean; base bigint; nseq bigint; es_admin boolean; igual boolean; ms bigint;
  est_cur text; est_new text;
  ok jsonb := '[]'; conf jsonb := '[]'; rech jsonb := '[]';
begin
  select se.centro, se.staff into ses from public.sesiones se
    join public.cuentas cu on cu.centro = se.centro and cu.staff = se.staff and cu.activo
    where se.token_hash = public.ronda_hash(p_token);
  if ses is null then raise exception 'sesion vencida'; end if;
  c := ses.centro; s := ses.staff;
  update public.sesiones set visto = now() where token_hash = public.ronda_hash(p_token) and visto < now() - interval '1 hour';
  if jsonb_array_length(p_docs) > 2000 then raise exception 'demasiados'; end if;
  es_admin := coalesce((select (dd.data->>'admin')::boolean from public.docs dd where dd.centro = c and dd.tienda = 'staff' and dd.id = s and not dd.borrado), false);
  ms := (extract(epoch from clock_timestamp()) * 1000)::bigint;

  for d in select * from jsonb_array_elements(p_docs) loop
    t := d->>'tienda'; i := d->>'id'; dat := d->'data'; bor := coalesce((d->>'borrado')::boolean, false);
    base := nullif(d->>'base', '')::bigint;
    if t is null or i is null or t not in ('kv', 'staff', 'personas', 'meds', 'registros', 'ausencias') then continue; end if;

    -- Los usuarios del equipo solo los cambia quien administra
    if t = 'staff' and not es_admin then
      insert into public.eventos (centro, tienda, id, staff, resultado, base, data) values (c, t, i, s, 'sin permiso', base, dat);
      rech := rech || jsonb_build_object('tienda', t, 'id', i, 'motivo', 'permiso');
      continue;
    end if;

    select * into cur from public.docs dd where dd.centro = c and dd.tienda = t and dd.id = i for update;
    hay := found;

    if t in ('registros', 'ausencias') then
      -- ¿Alguien guardó otra cosa después de la versión que vio este celular?
      if hay and (base is null or base <> cur.seq) then
        igual := (cur.borrado and bor) or (not cur.borrado and not bor and t = 'ausencias')
          or (not cur.borrado and not bor
              and coalesce(cur.data->>'estado', '') = coalesce(dat->>'estado', '')
              and coalesce(cur.data->>'horaReal', '') = coalesce(dat->>'horaReal', '')
              and coalesce(cur.data->>'motivo', '') = coalesce(dat->>'motivo', '')
              and coalesce(cur.data->>'por', '') = coalesce(dat->>'por', ''));
        if igual then
          insert into public.eventos (centro, tienda, id, staff, resultado, base, data) values (c, t, i, s, 'igual', base, dat);
          ok := ok || jsonb_build_object('tienda', t, 'id', i, 'seq', cur.seq);
          continue;
        end if;
        est_cur := coalesce(cur.data->>'estado', ''); est_new := coalesce(dat->>'estado', '');
        -- Lo que no es un registro cerrado nunca compite con uno que sí lo es:
        -- un «deshacer» de algo que este celular nunca subió, o un «posponer» que llega tarde, se descartan sin tocar nada.
        if t = 'registros' and not cur.borrado and ((bor and base is null)
            or (not bor and est_new not in ('dada', 'nodada', 'anulada') and est_cur in ('dada', 'nodada', 'anulada'))) then
          insert into public.eventos (centro, tienda, id, staff, resultado, base, data) values (c, t, i, s, 'descartado', base, dat);
          conf := conf || jsonb_build_object('tienda', t, 'id', i, 'data', cur.data, 'seq', cur.seq, 'silencioso', true);
          continue;
        end if;
        -- Hay conflicto solo entre dos registros cerrados distintos. Sobre un «pospuesta», lo que llega se guarda normalmente.
        if not cur.borrado and (t <> 'registros' or est_cur in ('dada', 'nodada', 'anulada')) then
          -- No se pisa: el registro que estaba queda, y el que llega se guarda al lado para revisar
          nseq := nextval('public.docs_seq');
          update public.docs dd set
            data = jsonb_set(cur.data, '{conflicto}', coalesce(cur.data->'conflicto', '[]'::jsonb) || jsonb_build_array(
              jsonb_build_object('por', s, 'ts', ms, 'borrado', bor, 'estado', dat->>'estado', 'horaReal', dat->>'horaReal',
                                 'motivo', dat->>'motivo', 'nota', dat->>'nota', 'tsCel', dat->'ts'))),
            seq = nseq, actualizado = now()
            where dd.centro = c and dd.tienda = t and dd.id = i
            returning dd.data into dat;
          insert into public.eventos (centro, tienda, id, staff, resultado, base, data) values (c, t, i, s, 'conflicto', base, d->'data');
          conf := conf || jsonb_build_object('tienda', t, 'id', i, 'data', dat, 'seq', nseq);
          continue;
        end if;
        -- lo que había era un borrado: lo que llega se guarda como registro nuevo (queda en la bitácora)
      end if;
      if not bor then dat := dat || jsonb_build_object('porSrv', s, 'tsSrv', ms); end if;
    end if;

    nseq := nextval('public.docs_seq');
    insert into public.docs (centro, tienda, id, data, borrado, seq) values (c, t, i, dat, bor, nseq)
    on conflict (centro, tienda, id) do update set data = excluded.data, borrado = excluded.borrado, seq = excluded.seq, actualizado = now();
    if t in ('registros', 'ausencias') then
      insert into public.eventos (centro, tienda, id, staff, resultado, base, data) values (c, t, i, s, case when bor then 'borrado' else 'guardado' end, base, dat);
    end if;
    ok := ok || jsonb_build_object('tienda', t, 'id', i, 'seq', nseq);
  end loop;

  return jsonb_build_object('seq', (select coalesce(max(dd.seq), 0) from public.docs dd where dd.centro = c),
                            'aceptados', ok, 'conflictos', conf, 'rechazados', rech);
end $$;

-- Historia de un registro (para revisar un conflicto o una corrección)
create or replace function public.ronda_historia(p_token text, p_tienda text, p_id text)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare ses record;
begin
  select se.centro, se.staff into ses from public.sesiones se where se.token_hash = public.ronda_hash(p_token);
  if ses is null then raise exception 'sesion vencida'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('n', e.n, 'staff', e.staff, 'cuando', e.cuando, 'resultado', e.resultado, 'data', e.data) order by e.n)
    from public.eventos e where e.centro = ses.centro and e.tienda = p_tienda and e.id = p_id), '[]'::jsonb);
end $$;

-- Cuentas: solo quien administra crea o cambia usuarios; contraseña de 6 o más
create or replace function public.ronda_cuenta_guardar2(p_token text, p_staff text, p_usuario text, p_pass text default null, p_activo boolean default true)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare ses record; c uuid; u text := lower(trim(coalesce(p_usuario, ''))); clave text;
begin
  select se.centro, se.staff into ses from public.sesiones se
    join public.cuentas cu on cu.centro = se.centro and cu.staff = se.staff and cu.activo
    where se.token_hash = public.ronda_hash(p_token);
  if ses is null then raise exception 'sesion vencida'; end if;
  c := ses.centro;
  if not coalesce((select (dd.data->>'admin')::boolean from public.docs dd where dd.centro = c and dd.tienda = 'staff' and dd.id = ses.staff and not dd.borrado), false)
    then raise exception 'sin permiso'; end if;
  if length(u) < 3 then raise exception 'usuario corto'; end if;
  if exists (select 1 from public.cuentas where usuario = u and not (centro = c and staff = p_staff)) then raise exception 'usuario ocupado'; end if;
  if p_pass is not null and length(p_pass) < 6 then raise exception 'contraseña corta'; end if;
  if exists (select 1 from public.cuentas where centro = c and staff = p_staff) then
    update public.cuentas set usuario = u, activo = coalesce(p_activo, true),
      hash = case when p_pass is null then hash else extensions.crypt(p_pass, extensions.gen_salt('bf')) end
    where centro = c and staff = p_staff;
    -- si le cambian la contraseña o le sacan el acceso, sus sesiones abiertas se cierran
    if p_pass is not null or not coalesce(p_activo, true) then delete from public.sesiones where centro = c and staff = p_staff and staff <> ses.staff; end if;
  else
    if p_pass is null then raise exception 'falta contraseña'; end if;
    select clave_centro into clave from public.cuentas where centro = c limit 1;
    insert into public.cuentas (usuario, centro, staff, hash, clave_centro, activo)
    values (u, c, p_staff, extensions.crypt(p_pass, extensions.gen_salt('bf')), clave, coalesce(p_activo, true));
  end if;
  return true;
end $$;

create or replace function public.ronda_cambiar_pass2(p_token text, p_actual text, p_nueva text)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare ses record; r record;
begin
  select se.centro, se.staff into ses from public.sesiones se where se.token_hash = public.ronda_hash(p_token);
  if ses is null then raise exception 'sesion vencida'; end if;
  if length(coalesce(p_nueva, '')) < 6 then raise exception 'contraseña corta'; end if;
  select * into r from public.cuentas where centro = ses.centro and staff = ses.staff and activo;
  if r is null then return false; end if;
  delete from public.intentos where cuando < now() - interval '15 minutes';
  if (select count(*) from public.intentos where usuario = r.usuario) >= 8 then raise exception 'muchos intentos'; end if;
  if r.hash <> extensions.crypt(coalesce(p_actual, ''), r.hash) then
    insert into public.intentos (usuario) values (r.usuario);
    return false;
  end if;
  update public.cuentas set hash = extensions.crypt(p_nueva, extensions.gen_salt('bf')) where usuario = r.usuario;
  delete from public.sesiones where centro = ses.centro and staff = ses.staff and token_hash <> public.ronda_hash(p_token);
  return true;
end $$;

revoke all on function public.ronda_hash(text) from public, anon, authenticated;
revoke all on function public.eventos_solo_alta() from public, anon, authenticated;
grant execute on function public.ronda_entrar2(text, text) to anon;
grant execute on function public.ronda_salir(text) to anon;
grant execute on function public.ronda_subir2(text, jsonb) to anon;
grant execute on function public.ronda_historia(text, text, text) to anon;
grant execute on function public.ronda_cuenta_guardar2(text, text, text, text, boolean) to anon;
grant execute on function public.ronda_cambiar_pass2(text, text, text) to anon;
