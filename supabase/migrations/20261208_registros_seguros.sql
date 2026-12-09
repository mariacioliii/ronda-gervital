-- Ronda 4.2 · registros sin sobrescritura silenciosa, sesiones y bitácora
-- Es ADITIVA: no cambia las funciones que usa la versión publicada, así que se puede aplicar antes de publicar la app.
-- Qué agrega:
--   sesiones  → cada ingreso deja un token; el servidor sabe QUIÉN manda cada cambio (no se lo cree al celular)
--   eventos   → bitácora que solo crece: cada intento de guardar un registro o una ausencia, quién, cuándo y qué pasó
--   ronda_subir2 → un registro solo se reemplaza si quien lo manda vio la última versión; si no, queda marcado
--                  «conflicto» junto al registro original, sin pisarlo. Si los dos dicen «la tomó» (posible doble
--                  toma), solo coordinación puede cerrar la revisión, y queda escrita.
--   ronda_bajar2, ronda_suscribir2, ronda_desuscribir2, ronda_alarmas → lo mismo que antes pero con sesión,
--                  para poder cerrar después las funciones viejas (ver 20261209_cierre_funciones_viejas.sql)
--   contraseñas  → 8 caracteres o más, sin las más comunes, guardadas con bcrypt de costo 10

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

-- Quién es esta sesión. Solo vale si la cuenta sigue activa.
create or replace function public.ronda_sesion(p_token text)
returns table(centro uuid, staff text, admin boolean) language sql stable security definer set search_path = ''
as $$
  select se.centro, se.staff,
    coalesce((select (dd.data->>'admin')::boolean from public.docs dd where dd.centro = se.centro and dd.tienda = 'staff' and dd.id = se.staff and not dd.borrado), false)
  from public.sesiones se
  join public.cuentas cu on cu.centro = se.centro and cu.staff = se.staff and cu.activo
  where p_token is not null and length(p_token) >= 20 and se.token_hash = public.ronda_hash(p_token)
$$;

-- Contraseña nueva: 8 o más, hasta 72 (límite de bcrypt), sin reglas de mayúsculas ni símbolos, y fuera las más adivinables
create or replace function public.ronda_pass_revisar(p_pass text, p_usuario text) returns void language plpgsql immutable set search_path = ''
as $$
declare x text := lower(coalesce(p_pass, '')); u text := lower(trim(coalesce(p_usuario, '')));
begin
  if char_length(x) < 8 then raise exception 'contraseña corta'; end if;
  if octet_length(p_pass) > 72 then raise exception 'contraseña larga'; end if;
  if x ~ '^(.)\1+$' or position(x in '0123456789012345678909876543210987654321') > 0
     or position(x in 'abcdefghijklmnopqrstuvwxyz') > 0 or position(x in 'qwertyuiopasdfghjklñzxcvbnm') > 0
     or x in ('password', 'password1', 'contraseña', 'contrasena', 'contraseña1', 'gervital', 'gervital1', 'gervital123', 'rondagervital',
              'ronda123', 'ronda1234', '11223344', '12341234', '12121212', 'admin123', 'admin1234', 'administrador', 'cuidadora', 'cuidadoras',
              'uruguay1', 'montevideo', 'iloveyou', 'teamo123', 'hola1234', 'holahola', 'medicacion', 'medicación', 'usuario1', 'usuario123')
     or (char_length(u) >= 3 and (x = u or x = u || u or x like u || '%' and char_length(x) <= char_length(u) + 4 and substr(x, char_length(u) + 1) ~ '^[0-9]*$'))
  then raise exception 'contraseña comun'; end if;
end $$;

-- Ingreso: igual que ronda_entrar, y además abre una sesión
create or replace function public.ronda_entrar2(p_usuario text, p_pass text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare u text := left(lower(trim(coalesce(p_usuario, ''))), 64); r record; t text; -- el usuario se recorta: nadie puede llenar la tabla de intentos con textos enormes
begin
  delete from public.intentos where cuando < now() - interval '15 minutes';
  if (select count(*) from public.intentos where usuario = u) >= 8 then raise exception 'muchos intentos'; end if;
  select * into r from public.cuentas where usuario = u and activo;
  if r is null then
    -- Usuario que no existe: se hace la misma cuenta que con uno real, para que el tiempo de respuesta no delate qué usuarios existen
    perform extensions.crypt(coalesce(p_pass, ''), extensions.gen_salt('bf', 10));
  end if;
  if r is null or r.hash <> extensions.crypt(coalesce(p_pass, ''), r.hash) then
    if (select count(*) from public.intentos) < 2000 then insert into public.intentos (usuario) values (u); end if;
    return null;
  end if;
  delete from public.intentos where usuario = u;
  delete from public.sesiones where visto < now() - interval '90 days';
  t := translate(encode(extensions.gen_random_bytes(32), 'base64'), '+/=', '-_');
  insert into public.sesiones (token_hash, centro, staff) values (public.ronda_hash(t), r.centro, r.staff);
  -- Ya no se entrega la clave del centro: el celular trabaja solo con su sesión
  return jsonb_build_object('centro', r.centro, 'staff', r.staff, 'token', t);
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
  est_cur text; est_new text; edicion_todas boolean;
  ok jsonb := '[]'; conf jsonb := '[]'; rech jsonb := '[]';
begin
  select * into ses from public.ronda_sesion(p_token);
  if ses.centro is null then raise exception 'sesion vencida'; end if;
  c := ses.centro; s := ses.staff; es_admin := ses.admin;
  update public.sesiones set visto = now() where token_hash = public.ronda_hash(p_token) and visto < now() - interval '1 hour';
  if jsonb_array_length(p_docs) > 2000 then raise exception 'demasiados'; end if;
  ms := (extract(epoch from clock_timestamp()) * 1000)::bigint;
  -- Quién puede cambiar personas, medicamentos y horarios: coordinación, salvo que el centro lo haya abierto (cfg.edicion = 'todas')
  edicion_todas := coalesce((select dd.data->>'edicion' from public.docs dd where dd.centro = c and dd.tienda = 'kv' and dd.id = 'cfg' and not dd.borrado), '') = 'todas';

  for d in select * from jsonb_array_elements(p_docs) loop
    t := d->>'tienda'; i := d->>'id'; dat := d->'data'; bor := coalesce((d->>'borrado')::boolean, false);
    base := nullif(d->>'base', '')::bigint;
    if t is null or i is null or t not in ('kv', 'staff', 'personas', 'meds', 'registros', 'ausencias') then continue; end if;

    -- Permisos, en el servidor (no alcanza con esconder botones en la app):
    --   usuarios del equipo y ajustes del centro → solo coordinación
    --   personas, medicamentos, dosis y horarios → solo coordinación, salvo que el centro lo haya abierto
    if not es_admin and (t = 'staff' or (t = 'kv' and i = 'cfg') or (t in ('personas', 'meds') and not edicion_todas)) then
      insert into public.eventos (centro, tienda, id, staff, resultado, base, data) values (c, t, i, s, 'sin permiso', base, dat);
      rech := rech || jsonb_build_object('tienda', t, 'id', i, 'motivo', 'permiso');
      continue;
    end if;

    select * into cur from public.docs dd where dd.centro = c and dd.tienda = t and dd.id = i for update;
    hay := found;

    -- Quitar un registro cerrado (la toma vuelve a figurar sin registrar): solo quien lo anotó, el mismo día, o coordinación
    if t = 'registros' and hay and not cur.borrado and cur.data->>'estado' in ('dada', 'nodada') and not es_admin
       and (bor or coalesce(dat->>'estado', '') = 'anulada')
       and (coalesce(cur.data->>'porSrv', cur.data->>'por', '') <> s
            or split_part(i, '|', 1) <> to_char(now() at time zone 'America/Montevideo', 'YYYY-MM-DD')) then
      insert into public.eventos (centro, tienda, id, staff, resultado, base, data) values (c, t, i, s, 'sin permiso', base, dat);
      conf := conf || jsonb_build_object('tienda', t, 'id', i, 'data', cur.data, 'seq', cur.seq, 'silencioso', true, 'motivo', 'permiso');
      continue;
    end if;

    -- Posible doble toma: el registro dice «la tomó» y el que quedó al lado también. Hasta que coordinación lo revise,
    -- nadie más puede cambiarlo ni hacer desaparecer el aviso. La revisión queda firmada por el servidor.
    if t = 'registros' and hay and not cur.borrado and cur.data->>'estado' = 'dada' and base is not distinct from cur.seq
       and exists (select 1 from jsonb_array_elements(coalesce(cur.data->'conflicto', '[]'::jsonb)) x where x->>'estado' = 'dada' and not coalesce((x->>'borrado')::boolean, false)) then
      if not es_admin or bor or jsonb_array_length(coalesce(dat->'conflicto', '[]'::jsonb)) > 0 or coalesce(dat->'revision'->>'resultado', '') not in ('una', 'dos') then
        insert into public.eventos (centro, tienda, id, staff, resultado, base, data) values (c, t, i, s, 'sin permiso', base, dat);
        conf := conf || jsonb_build_object('tienda', t, 'id', i, 'data', cur.data, 'seq', cur.seq, 'silencioso', true, 'motivo', 'coordinacion');
        continue;
      end if;
      nseq := nextval('public.docs_seq');
      dat := dat || jsonb_build_object('revision', (dat->'revision') || jsonb_build_object('porSrv', s, 'tsSrv', ms));
      update public.docs dd set data = dat, seq = nseq, actualizado = now() where dd.centro = c and dd.tienda = t and dd.id = i;
      insert into public.eventos (centro, tienda, id, staff, resultado, base, data) values (c, t, i, s, 'revisado', base, dat);
      ok := ok || jsonb_build_object('tienda', t, 'id', i, 'seq', nseq);
      continue;
    end if;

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
  select * into ses from public.ronda_sesion(p_token);
  if ses.centro is null then raise exception 'sesion vencida'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('n', e.n, 'staff', e.staff, 'cuando', e.cuando, 'resultado', e.resultado, 'data', e.data) order by e.n)
    from public.eventos e where e.centro = ses.centro and e.tienda = p_tienda and e.id = p_id), '[]'::jsonb);
end $$;

-- Cuentas: solo quien administra crea o cambia usuarios; contraseña de 8 o más
create or replace function public.ronda_cuenta_guardar2(p_token text, p_staff text, p_usuario text, p_pass text default null, p_activo boolean default true)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare ses record; c uuid; u text := lower(trim(coalesce(p_usuario, ''))); clave text;
begin
  select * into ses from public.ronda_sesion(p_token);
  if ses.centro is null then raise exception 'sesion vencida'; end if;
  c := ses.centro;
  if not ses.admin then raise exception 'sin permiso'; end if;
  if length(u) < 3 then raise exception 'usuario corto'; end if;
  if exists (select 1 from public.cuentas where usuario = u and not (centro = c and staff = p_staff)) then raise exception 'usuario ocupado'; end if;
  if p_pass is not null then perform public.ronda_pass_revisar(p_pass, u); end if;
  if exists (select 1 from public.cuentas where centro = c and staff = p_staff) then
    update public.cuentas set usuario = u, activo = coalesce(p_activo, true),
      hash = case when p_pass is null then hash else extensions.crypt(p_pass, extensions.gen_salt('bf', 10)) end
    where centro = c and staff = p_staff;
    -- si le cambian la contraseña o le sacan el acceso, sus sesiones abiertas se cierran
    if p_pass is not null or not coalesce(p_activo, true) then delete from public.sesiones where centro = c and staff = p_staff and staff <> ses.staff; end if;
  else
    if p_pass is null then raise exception 'falta contraseña'; end if;
    select clave_centro into clave from public.cuentas where centro = c limit 1;
    insert into public.cuentas (usuario, centro, staff, hash, clave_centro, activo)
    values (u, c, p_staff, extensions.crypt(p_pass, extensions.gen_salt('bf', 10)), clave, coalesce(p_activo, true));
  end if;
  return true;
end $$;

create or replace function public.ronda_cambiar_pass2(p_token text, p_actual text, p_nueva text)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare ses record; r record;
begin
  select * into ses from public.ronda_sesion(p_token);
  if ses.centro is null then raise exception 'sesion vencida'; end if;
  select * into r from public.cuentas where centro = ses.centro and staff = ses.staff and activo;
  if r is null then return false; end if;
  perform public.ronda_pass_revisar(p_nueva, r.usuario);
  delete from public.intentos where cuando < now() - interval '15 minutes';
  if (select count(*) from public.intentos where usuario = r.usuario) >= 8 then raise exception 'muchos intentos'; end if;
  if r.hash <> extensions.crypt(coalesce(p_actual, ''), r.hash) then
    insert into public.intentos (usuario) values (r.usuario);
    return false;
  end if;
  update public.cuentas set hash = extensions.crypt(p_nueva, extensions.gen_salt('bf', 10)) where usuario = r.usuario;
  delete from public.sesiones where centro = ses.centro and staff = ses.staff and token_hash <> public.ronda_hash(p_token);
  return true;
end $$;

-- Bajar cambios, con sesión
create or replace function public.ronda_bajar2(p_token text, p_desde bigint default 0)
returns table(tienda text, id text, data jsonb, borrado boolean, seq bigint) language plpgsql stable security definer set search_path = ''
as $$
declare ses record;
begin
  select * into ses from public.ronda_sesion(p_token);
  if ses.centro is null then raise exception 'sesion vencida'; end if;
  return query select d.tienda, d.id, d.data, d.borrado, d.seq from public.docs d
    where d.centro = ses.centro and d.seq > coalesce(p_desde, 0) order by d.seq limit 5000;
end $$;

-- Avisos web (Web Push), con sesión
create or replace function public.ronda_suscribir2(p_token text, p_sub jsonb)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare ses record;
begin
  select * into ses from public.ronda_sesion(p_token);
  if ses.centro is null then raise exception 'sesion vencida'; end if;
  if p_sub->>'endpoint' is null or left(p_sub->>'endpoint', 8) <> 'https://' then raise exception 'suscripción inválida'; end if;
  insert into public.avisos_sub (endpoint, centro, sub, staff) values (p_sub->>'endpoint', ses.centro, p_sub, ses.staff)
  on conflict (endpoint) do update set centro = excluded.centro, sub = excluded.sub, staff = excluded.staff;
  return true;
end $$;
create or replace function public.ronda_desuscribir2(p_token text, p_endpoint text)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare ses record;
begin
  select * into ses from public.ronda_sesion(p_token);
  if ses.centro is null then raise exception 'sesion vencida'; end if;
  delete from public.avisos_sub where endpoint = p_endpoint and centro = ses.centro;
  return true;
end $$;

-- Rondas con tomas sin registrar, de hoy y los próximos días, calculadas en el servidor (hora de Uruguay).
-- La usa el celular Android con la app cerrada: para poner al día sus alarmas si cambió un horario,
-- y para preguntar, justo antes de sonar, si esa ronda sigue teniendo tomas pendientes.
create or replace function public.ronda_alarmas(p_token text, p_dias int default 7)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare ses record; c uuid; hoy date := (now() at time zone 'America/Montevideo')::date; margen int; res jsonb;
begin
  select * into ses from public.ronda_sesion(p_token);
  if ses.centro is null then raise exception 'sesion vencida'; end if;
  c := ses.centro;
  margen := coalesce((select (d.data->>'margen')::int from public.docs d where d.centro = c and d.tienda = 'kv' and d.id = 'cfg' and not d.borrado), 30);
  with dias as (select (hoy + g)::date f from generate_series(0, least(greatest(coalesce(p_dias, 7), 1), 14) - 1) g),
  pers as (select d.id, d.data from public.docs d where d.centro = c and d.tienda = 'personas' and not d.borrado and coalesce(d.data->>'activo', 'true') <> 'false'),
  meds as (select d.id, d.data from public.docs d where d.centro = c and d.tienda = 'meds' and not d.borrado and coalesce(d.data->>'activo', 'true') <> 'false'),
  tomas as (
    select to_char(di.f, 'YYYY-MM-DD') fecha, h.hora, p.id pid, p.data->>'nombre' nombre, m.id mid
    from dias di
    join pers p on (p.data->'dias') @> to_jsonb(extract(dow from di.f)::int)
      and (p.data->>'desde' is null or to_char(di.f, 'YYYY-MM-DD') >= p.data->>'desde')
    join meds m on m.data->>'pid' = p.id
      and (m.data->>'desde' is null or to_char(di.f, 'YYYY-MM-DD') >= m.data->>'desde')
      and (jsonb_typeof(m.data->'dias') is distinct from 'array' or jsonb_array_length(m.data->'dias') = 0 or (m.data->'dias') @> to_jsonb(extract(dow from di.f)::int))
    cross join lateral (
      -- horario vigente ese día: el último tramo que empezó ese día o antes; si ninguno empezó todavía, el primero
      select coalesce(
        (select x.h->'horas' from jsonb_array_elements(case when jsonb_typeof(m.data->'horarios') = 'array' then m.data->'horarios' else '[]'::jsonb end) with ordinality x(h, n)
          where x.h->>'desde' <= to_char(di.f, 'YYYY-MM-DD') order by x.n desc limit 1),
        (m.data->'horarios'->0->'horas'),
        m.data->'horas', '[]'::jsonb) hs
    ) hv
    cross join lateral (select distinct jsonb_array_elements_text(hv.hs) hora) h
  ),
  pend as (
    select t.* from tomas t
    where not exists (select 1 from public.docs r where r.centro = c and r.tienda = 'registros' and r.id = t.fecha || '|' || t.mid || '|' || t.hora
                        and not r.borrado and r.data->>'estado' in ('dada', 'nodada'))
      and not exists (select 1 from public.docs a where a.centro = c and a.tienda = 'ausencias' and a.id = t.fecha || '|' || t.pid and not a.borrado)
  )
  select coalesce(jsonb_agg(x order by x->>'fecha', x->>'hora'), '[]'::jsonb) into res from (
    select jsonb_build_object('fecha', fecha, 'hora', hora,
      'at', (extract(epoch from ((fecha || ' ' || hora)::timestamp at time zone 'America/Montevideo')) * 1000)::bigint,
      'tomas', count(*), 'personas', count(distinct pid),
      'nombres', (select jsonb_agg(n order by n) from (select distinct split_part(p2.nombre, ' ', 1) n from pend p2 where p2.fecha = pend.fecha and p2.hora = pend.hora) q),
      'ids', jsonb_agg(fecha || '|' || mid || '|' || hora order by nombre, mid)) x
    from pend where hora ~ '^[0-2][0-9]:[0-5][0-9]$' group by fecha, hora) y;
  return jsonb_build_object('ahora', (extract(epoch from clock_timestamp()) * 1000)::bigint, 'margen', margen, 'seq',
    (select coalesce(max(d.seq), 0) from public.docs d where d.centro = c), 'rondas', res);
end $$;

revoke all on function public.ronda_hash(text) from public, anon, authenticated;
revoke all on function public.ronda_sesion(text) from public, anon, authenticated;
revoke all on function public.ronda_pass_revisar(text, text) from public, anon, authenticated;
grant execute on function public.ronda_bajar2(text, bigint) to anon;
grant execute on function public.ronda_suscribir2(text, jsonb) to anon;
grant execute on function public.ronda_desuscribir2(text, text) to anon;
grant execute on function public.ronda_alarmas(text, int) to anon;
revoke all on function public.eventos_solo_alta() from public, anon, authenticated;
grant execute on function public.ronda_entrar2(text, text) to anon;
grant execute on function public.ronda_salir(text) to anon;
grant execute on function public.ronda_subir2(text, jsonb) to anon;
grant execute on function public.ronda_historia(text, text, text) to anon;
grant execute on function public.ronda_cuenta_guardar2(text, text, text, text, boolean) to anon;
grant execute on function public.ronda_cambiar_pass2(text, text, text) to anon;

-- En Postgres toda función nueva queda abierta a PUBLIC: se cierra, y se deja solo lo que usa la app (rol anon de la API).
do $$ declare f text; begin
  foreach f in array array['ronda_entrar2(text, text)', 'ronda_salir(text)', 'ronda_subir2(text, jsonb)', 'ronda_historia(text, text, text)',
    'ronda_cuenta_guardar2(text, text, text, text, boolean)', 'ronda_cambiar_pass2(text, text, text)', 'ronda_bajar2(text, bigint)',
    'ronda_suscribir2(text, jsonb)', 'ronda_desuscribir2(text, text)', 'ronda_alarmas(text, int)'] loop
    execute format('revoke all on function public.%s from public, authenticated', f);
    execute format('grant execute on function public.%s to anon', f);
  end loop;
end $$;
