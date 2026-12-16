-- Ronda 4.2 · revisión final del servidor (16/12/2026)
-- Se aplica DESPUÉS de 20261208_registros_seguros.sql. Solo reemplaza funciones y agrega auxiliares:
-- no crea ni cambia tablas y no toca ningún dato guardado. Para volver atrás: supabase/pruebas/volver-de-20261216.sql.
--
-- Qué corrige (cada punto tiene su comprobación en el registro de pruebas):
--   1. Ingreso: el límite de intentos fallidos de una cuenta real ya no se puede saltear llenando la tabla de intentos.
--   2. Sesiones: una sesión sin contacto con el servidor durante 30 días deja de valer. Mientras el celular se use
--      (o siga consultando sus alarmas con la app cerrada) la sesión no vence: una alarma nunca se corta por esto.
--   3. Contraseñas viejas: al ingresar, las guardadas con un cifrado más débil se vuelven a guardar con el actual.
--   4. Forma de los datos: el servidor revisa lo que llega (identificador, estado, horas, fecha, tamaño) y no guarda
--      lo que no tiene la forma que usa Ronda. Antes eso lo cuidaba solo la app.
--   5. Un registro cerrado («Dada» / «No dada») o quitado no se puede borrar. Se corrige o se quita con motivo, y queda el rastro.
--      Tampoco se borra un recordatorio puesto sobre una toma con historia, y el aviso de «registro quitado» sigue hasta que la toma vuelva a quedar registrada.
--   6. El rastro de correcciones de un registro solo crece: el servidor conserva lo que ya tenía aunque el celular mande menos.
--   7. Las alarmas no se rompen por un horario o un tiempo mal guardado.
--   8. Siempre queda al menos una persona de coordinación con acceso, y nadie se quita a sí misma la coordinación o el acceso.
--      La app ya lo impedía; ahora lo exige también el servidor (usuarios del equipo y cuentas).

-- ---------- Auxiliares ----------

-- Fecha AAAA-MM-DD válida, o null (2026-02-30 no es una fecha)
create or replace function public.ronda_fecha(p text) returns date language plpgsql stable set search_path = ''
as $$
begin
  if p is null or p !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then return null; end if;
  return p::date;
exception when others then return null;
end $$;

-- Minutos enteros dentro de un rango, o null si el valor no sirve (un texto, un decimal, un número fuera de rango)
create or replace function public.ronda_minutos(v jsonb, lo int, hi int) returns int language sql immutable set search_path = ''
as $$
  select case when jsonb_typeof(v) = 'number' and (v #>> '{}') ~ '^[0-9]{1,4}$'
              then case when (v #>> '{}')::int between lo and hi then (v #>> '{}')::int end end
$$;

-- ¿Lo que manda el celular tiene la forma que Ronda guarda? Devuelve null si está bien, o qué falló.
-- La app ya lo cuida. Esto existe para que el servidor no dependa de la app: un celular modificado o un error de programación.
create or replace function public.ronda_doc_revisar(t text, i text, dat jsonb, bor boolean) returns text
language plpgsql stable set search_path = ''
as $$
declare
  hoy date := (now() at time zone 'America/Montevideo')::date; f date; x jsonb;
  hhmm constant text := '^([01][0-9]|2[0-3]):[0-5][0-9]$';
  parte constant text := '[A-Za-z0-9_.:-]{1,80}';
begin
  if i is null or i !~ '^[A-Za-z0-9_.:|-]{1,160}$' then return 'id'; end if;
  if t = 'registros' and i !~ ('^[0-9]{4}-[0-9]{2}-[0-9]{2}\|' || parte || '\|([01][0-9]|2[0-3]):[0-5][0-9]$') then return 'id'; end if;
  if t = 'ausencias' and i !~ ('^[0-9]{4}-[0-9]{2}-[0-9]{2}\|' || parte || '$') then return 'id'; end if;
  if t in ('registros', 'ausencias') then
    f := public.ronda_fecha(split_part(i, '|', 1));
    if f is null then return 'fecha'; end if;
  end if;
  if bor then return null; end if; -- un borrado no trae datos
  if dat is null or jsonb_typeof(dat) <> 'object' then return 'forma'; end if;
  if octet_length(dat::text) > 65536 then return 'tamaño'; end if;
  if coalesce(dat->>'id', '') <> i then return 'id'; end if;

  if t in ('registros', 'ausencias') then
    -- Un registro con fecha de pasado mañana en adelante sale de un celular con la fecha mal puesta.
    -- Un día de margen cubre cualquier zona horaria mal configurada.
    if f > hoy + 1 then return 'fecha futura'; end if;
    if coalesce(dat->>'fecha', '') <> split_part(i, '|', 1) then return 'id'; end if;
  end if;

  if t = 'registros' then
    if coalesce(dat->>'medId', '') <> split_part(i, '|', 2) or coalesce(dat->>'hora', '') <> split_part(i, '|', 3) then return 'id'; end if;
    if coalesce(dat->>'estado', '') not in ('dada', 'nodada', 'pospuesta', 'anulada') then return 'estado'; end if;
    if coalesce(dat->>'horaReal', '') <> '' and dat->>'horaReal' !~ hhmm then return 'hora'; end if;
    if coalesce(dat->>'posp', '') <> '' and dat->>'posp' !~ hhmm then return 'hora'; end if;
    if char_length(coalesce(dat->>'motivo', '')) > 200 or char_length(coalesce(dat->>'nota', '')) > 2000 then return 'texto'; end if;
    if dat ? 'ediciones' and jsonb_typeof(dat->'ediciones') not in ('array', 'null') then return 'forma'; end if;
    if dat ? 'conflicto' and jsonb_typeof(dat->'conflicto') not in ('array', 'null') then return 'forma'; end if;
    if dat ? 'quitado' and jsonb_typeof(dat->'quitado') not in ('object', 'null') then return 'forma'; end if;
  elsif t = 'ausencias' then
    if coalesce(dat->>'pid', '') <> split_part(i, '|', 2) then return 'id'; end if;
  elsif t = 'meds' then
    -- Los horarios arman las rondas y las alarmas: una hora que no es HH:MM no entra
    if jsonb_typeof(dat->'nombre') is distinct from 'string' or char_length(dat->>'nombre') > 160 then return 'nombre'; end if;
    if dat ? 'horas' then
      if jsonb_typeof(dat->'horas') <> 'array' then return 'hora'; end if;
      if exists (select 1 from jsonb_array_elements(dat->'horas') h where jsonb_typeof(h) <> 'string' or (h #>> '{}') !~ hhmm) then return 'hora'; end if;
    end if;
    if dat ? 'horarios' and jsonb_typeof(dat->'horarios') not in ('array', 'null') then return 'hora'; end if;
    if jsonb_typeof(dat->'horarios') = 'array' then
      for x in select * from jsonb_array_elements(dat->'horarios') loop
        if jsonb_typeof(x) <> 'object' or public.ronda_fecha(x->>'desde') is null or jsonb_typeof(x->'horas') is distinct from 'array' then return 'hora'; end if;
        if exists (select 1 from jsonb_array_elements(x->'horas') h where jsonb_typeof(h) <> 'string' or (h #>> '{}') !~ hhmm) then return 'hora'; end if;
      end loop;
    end if;
  elsif t = 'personas' then
    if jsonb_typeof(dat->'nombre') is distinct from 'string' or char_length(dat->>'nombre') > 160 then return 'nombre'; end if;
    if dat ? 'dias' and jsonb_typeof(dat->'dias') not in ('array', 'null') then return 'forma'; end if;
  elsif t = 'staff' then
    if jsonb_typeof(dat->'nombre') is distinct from 'string' or char_length(dat->>'nombre') > 160 then return 'nombre'; end if;
    -- «admin» decide los permisos: tiene que ser verdadero o falso, no un texto
    if dat ? 'admin' and jsonb_typeof(dat->'admin') not in ('boolean', 'null') then return 'forma'; end if;
    if dat ? 'activo' and jsonb_typeof(dat->'activo') not in ('boolean', 'null') then return 'forma'; end if;
  elsif t = 'kv' and i = 'cfg' then
    -- Los tres tiempos de la app: números enteros de minutos, dentro de límites amplios
    if dat ? 'antes' and public.ronda_minutos(dat->'antes', 0, 240) is null then return 'tiempos'; end if;
    if dat ? 'margen' and public.ronda_minutos(dat->'margen', 1, 720) is null then return 'tiempos'; end if;
    if dat ? 'limite' and public.ronda_minutos(dat->'limite', 1, 1440) is null then return 'tiempos'; end if;
  end if;
  return null;
end $$;

-- El rastro de correcciones de un registro solo crece: lo guardado va primero, y de lo que llega se agrega lo que no estaba.
create or replace function public.ronda_rastro(p_guardado jsonb, p_nuevo jsonb) returns jsonb language sql immutable set search_path = ''
as $$
  select case
    when jsonb_typeof(p_guardado) is distinct from 'array' or jsonb_array_length(p_guardado) = 0 then p_nuevo
    else p_guardado || coalesce((
      select jsonb_agg(x.e order by x.n)
      from jsonb_array_elements(case when jsonb_typeof(p_nuevo) = 'array' then p_nuevo else '[]'::jsonb end) with ordinality x(e, n)
      where not exists (select 1 from jsonb_array_elements(p_guardado) g where g = x.e)), '[]'::jsonb)
  end
$$;

-- ---------- Sesiones ----------

-- Quién es esta sesión. Vale si la cuenta sigue activa y el celular tuvo contacto con el servidor en los últimos 30 días.
create or replace function public.ronda_sesion(p_token text)
returns table(centro uuid, staff text, admin boolean) language sql stable security definer set search_path = ''
as $$
  select se.centro, se.staff,
    coalesce((select dd.data->'admin' = 'true'::jsonb
              from public.docs dd where dd.centro = se.centro and dd.tienda = 'staff' and dd.id = se.staff and not dd.borrado), false)
  from public.sesiones se
  join public.cuentas cu on cu.centro = se.centro and cu.staff = se.staff and cu.activo
  where p_token is not null and length(p_token) >= 20 and se.token_hash = public.ronda_hash(p_token)
    and se.visto > now() - interval '30 days'
$$;

-- Anota que la sesión sigue en uso (a lo sumo una escritura por hora)
create or replace function public.ronda_sesion_tocar(p_token text) returns void language sql security definer set search_path = ''
as $$ update public.sesiones set visto = now() where token_hash = public.ronda_hash(p_token) and visto < now() - interval '1 hour' $$;

-- ---------- Ingreso ----------

create or replace function public.ronda_entrar2(p_usuario text, p_pass text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare u text := left(lower(trim(coalesce(p_usuario, ''))), 64); r record; hay boolean; t text;
begin
  delete from public.intentos where cuando < now() - interval '15 minutes';
  if (select count(*) from public.intentos where usuario = u) >= 8 then raise exception 'muchos intentos'; end if;
  select * into r from public.cuentas where usuario = u and activo;
  hay := found;
  if not hay then
    -- Usuario que no existe: se hace la misma cuenta que con uno real, para que el tiempo de respuesta no delate qué usuarios existen
    perform extensions.crypt(coalesce(p_pass, ''), extensions.gen_salt('bf', 10));
  end if;
  if not hay or r.hash <> extensions.crypt(coalesce(p_pass, ''), r.hash) then
    -- Los intentos fallidos sobre una cuenta que existe se anotan SIEMPRE: son a lo sumo 8 por cuenta cada 15 minutos.
    -- Los de usuarios que no existen se anotan hasta un tope, para que nadie llene la tabla. Pasado ese tope dejan de
    -- anotarse, y eso ya no afloja el límite de las cuentas reales (antes sí: era la forma de saltearlo).
    if hay or (select count(*) from public.intentos) < 2000 then insert into public.intentos (usuario) values (u); end if;
    return null;
  end if;
  delete from public.intentos where usuario = u;
  -- Contraseña guardada con un cifrado más débil (cuentas creadas antes de la 4.2): se vuelve a guardar con el actual
  if r.hash ~ '^\$2[aby]\$0[4-9]\$' then
    update public.cuentas set hash = extensions.crypt(p_pass, extensions.gen_salt('bf', 10)) where usuario = u;
  end if;
  delete from public.sesiones where visto < now() - interval '30 days';
  t := translate(encode(extensions.gen_random_bytes(32), 'base64'), '+/=', '-_');
  insert into public.sesiones (token_hash, centro, staff) values (public.ronda_hash(t), r.centro, r.staff);
  return jsonb_build_object('centro', r.centro, 'staff', r.staff, 'token', t);
end $$;

-- ¿Queda otra persona de coordinación con acceso, sin contar a p_sin? (usuario del equipo activo, marcado como coordinación y con cuenta activa)
create or replace function public.ronda_otra_coordinacion(p_centro uuid, p_sin text) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.docs dd
    join public.cuentas cu on cu.centro = dd.centro and cu.staff = dd.id and cu.activo
    where dd.centro = p_centro and dd.tienda = 'staff' and dd.id <> p_sin and not dd.borrado
      and dd.data->'admin' = 'true'::jsonb and coalesce(dd.data->>'activo', 'true') <> 'false');
$$;

-- ---------- Guardar cambios ----------
-- Devuelve { seq, aceptados: [{tienda,id,seq}], conflictos: [{tienda,id,data,seq}], rechazados: [{tienda,id,motivo,detalle}] }
create or replace function public.ronda_subir2(p_token text, p_docs jsonb)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  ses record; c uuid; s text; d jsonb; cur record; hay boolean;
  t text; i text; dat jsonb; bor boolean; base bigint; nseq bigint; es_admin boolean; igual boolean; ms bigint;
  est_cur text; est_new text; edicion_todas boolean; falla text; rastro jsonb;
  ok jsonb := '[]'; conf jsonb := '[]'; rech jsonb := '[]';
begin
  select * into ses from public.ronda_sesion(p_token);
  if ses.centro is null then raise exception 'sesion vencida'; end if;
  c := ses.centro; s := ses.staff; es_admin := ses.admin;
  perform public.ronda_sesion_tocar(p_token);
  if jsonb_typeof(p_docs) is distinct from 'array' then raise exception 'datos'; end if;
  if jsonb_array_length(p_docs) > 2000 or octet_length(p_docs::text) > 4000000 then raise exception 'demasiados'; end if;
  ms := (extract(epoch from clock_timestamp()) * 1000)::bigint;
  -- Quién puede cambiar personas, medicamentos y horarios: coordinación, salvo que el centro lo haya abierto (cfg.edicion = 'todas')
  edicion_todas := coalesce((select dd.data->>'edicion' from public.docs dd where dd.centro = c and dd.tienda = 'kv' and dd.id = 'cfg' and not dd.borrado), '') = 'todas';

  for d in select * from jsonb_array_elements(p_docs) loop
    if jsonb_typeof(d) <> 'object' then continue; end if;
    t := d->>'tienda'; i := d->>'id'; dat := d->'data';
    bor := coalesce(d->>'borrado', '') = 'true';
    base := case when coalesce(d->>'base', '') ~ '^[0-9]{1,18}$' then (d->>'base')::bigint end;
    if t is null or i is null or t not in ('kv', 'staff', 'personas', 'meds', 'registros', 'ausencias') then continue; end if;

    -- Forma de los datos: lo que no la tiene no se guarda, y queda anotado sin copiar su contenido
    falla := public.ronda_doc_revisar(t, i, dat, bor);
    if falla is not null then
      insert into public.eventos (centro, tienda, id, staff, resultado, base, data) values (c, t, left(i, 160), s, 'datos', base, jsonb_build_object('falla', falla));
      rech := rech || jsonb_build_object('tienda', t, 'id', i, 'motivo', 'datos', 'detalle', falla);
      continue;
    end if;

    -- Permisos, en el servidor (no alcanza con esconder botones en la app):
    --   usuarios del equipo y ajustes del centro → solo coordinación
    --   personas, medicamentos, dosis y horarios → solo coordinación, salvo que el centro lo haya abierto
    if not es_admin and (t = 'staff' or (t = 'kv' and i = 'cfg') or (t in ('personas', 'meds') and not edicion_todas)) then
      insert into public.eventos (centro, tienda, id, staff, resultado, base, data) values (c, t, i, s, 'sin permiso', base, dat);
      rech := rech || jsonb_build_object('tienda', t, 'id', i, 'motivo', 'permiso');
      continue;
    end if;

    -- Coordinación no se queda sin nadie: nadie se quita a sí misma la coordinación o el acceso (como en la app),
    -- y a otra persona de coordinación solo se le quitan si queda alguien más con coordinación y acceso.
    if t = 'staff' and (bor or dat->'admin' is distinct from 'true'::jsonb or coalesce(dat->>'activo', 'true') = 'false')
       and (i = s or (exists (select 1 from public.docs dd where dd.centro = c and dd.tienda = 'staff' and dd.id = i and not dd.borrado
                                and dd.data->'admin' = 'true'::jsonb and coalesce(dd.data->>'activo', 'true') <> 'false')
                      and not public.ronda_otra_coordinacion(c, i))) then
      insert into public.eventos (centro, tienda, id, staff, resultado, base, data) values (c, t, i, s, 'sin permiso', base, dat);
      rech := rech || jsonb_build_object('tienda', t, 'id', i, 'motivo', 'coordinacion');
      continue;
    end if;

    select * into cur from public.docs dd where dd.centro = c and dd.tienda = t and dd.id = i for update;
    hay := found;

    if t = 'registros' and hay and not cur.borrado then
      -- Un registro cerrado o quitado no se borra, lo pida quien lo pida: se corrige o se quita con motivo, y queda el rastro.
      -- Si llega un borrado (un «deshacer» tardío, un celular que no vio el registro), no se aplica y el celular recibe lo que vale.
      -- Tampoco se borra un recordatorio puesto sobre una toma que ya tuvo historia (un registro quitado o correcciones):
      -- borrarlo se llevaría el rastro. La app lo devuelve a «registro quitado»; acá se exige lo mismo.
      if bor and (coalesce(cur.data->>'estado', '') in ('dada', 'nodada', 'anulada')
                  or jsonb_typeof(cur.data->'quitado') = 'object'
                  or (case when jsonb_typeof(cur.data->'ediciones') = 'array' then jsonb_array_length(cur.data->'ediciones') > 0 else false end)) then
        insert into public.eventos (centro, tienda, id, staff, resultado, base, data) values (c, t, i, s, 'descartado', base, null);
        conf := conf || jsonb_build_object('tienda', t, 'id', i, 'data', cur.data, 'seq', cur.seq, 'silencioso', true);
        continue;
      end if;
      -- El rastro de correcciones solo crece: se conserva lo guardado aunque el celular mande menos
      if not bor then
        rastro := public.ronda_rastro(cur.data->'ediciones', dat->'ediciones');
        if rastro is not null and jsonb_typeof(rastro) = 'array' then dat := jsonb_set(dat, '{ediciones}', rastro); end if;
        -- El aviso de «registro quitado» no se pierde por poner un recordatorio: sigue hasta que la toma vuelva a quedar registrada
        if jsonb_typeof(cur.data->'quitado') = 'object' and coalesce(dat->>'estado', '') not in ('dada', 'nodada')
           and jsonb_typeof(dat->'quitado') is distinct from 'object' then
          dat := jsonb_set(dat, '{quitado}', cur.data->'quitado');
        end if;
      end if;
    end if;

    -- Quitar un registro cerrado (la toma vuelve a figurar sin registrar): solo quien lo anotó, el mismo día, o coordinación
    if t = 'registros' and hay and not cur.borrado and cur.data->>'estado' in ('dada', 'nodada') and not es_admin
       and coalesce(dat->>'estado', '') = 'anulada'
       and (coalesce(cur.data->>'porSrv', cur.data->>'por', '') <> s
            or split_part(i, '|', 1) <> to_char(now() at time zone 'America/Montevideo', 'YYYY-MM-DD')) then
      insert into public.eventos (centro, tienda, id, staff, resultado, base, data) values (c, t, i, s, 'sin permiso', base, dat);
      conf := conf || jsonb_build_object('tienda', t, 'id', i, 'data', cur.data, 'seq', cur.seq, 'silencioso', true, 'motivo', 'permiso');
      continue;
    end if;

    -- Posible doble toma: el registro dice «dada» y el que quedó al lado también. Hasta que coordinación lo revise,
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

-- ---------- Bajar cambios ----------
-- Igual que antes, y además cuenta como uso de la sesión (por eso deja de ser «stable»)
create or replace function public.ronda_bajar2(p_token text, p_desde bigint default 0)
returns table(tienda text, id text, data jsonb, borrado boolean, seq bigint) language plpgsql security definer set search_path = ''
as $$
declare ses record;
begin
  select * into ses from public.ronda_sesion(p_token);
  if ses.centro is null then raise exception 'sesion vencida'; end if;
  perform public.ronda_sesion_tocar(p_token);
  return query select d.tienda, d.id, d.data, d.borrado, d.seq from public.docs d
    where d.centro = ses.centro and d.seq > coalesce(p_desde, 0) order by d.seq limit 5000;
end $$;

-- ---------- Alarmas ----------
-- Rondas con tomas sin registrar, de hoy y los próximos días, calculadas en el servidor (hora de Uruguay).
-- La usa el celular Android con la app cerrada. Cambios de esta revisión:
--   · cuenta como uso de la sesión: un celular que solo hace sonar las alarmas no pierde su sesión;
--   · un tiempo o un horario mal guardado no hace fallar la consulta (se ignora ese valor, no todas las alarmas).
create or replace function public.ronda_alarmas(p_token text, p_dias int default 7)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare ses record; c uuid; hoy date := (now() at time zone 'America/Montevideo')::date; margen int; res jsonb;
begin
  select * into ses from public.ronda_sesion(p_token);
  if ses.centro is null then raise exception 'sesion vencida'; end if;
  perform public.ronda_sesion_tocar(p_token);
  c := ses.centro;
  margen := coalesce((select public.ronda_minutos(d.data->'margen', 1, 720)
                      from public.docs d where d.centro = c and d.tienda = 'kv' and d.id = 'cfg' and not d.borrado), 30);
  with dias as (select (hoy + g)::date f from generate_series(0, least(greatest(coalesce(p_dias, 7), 1), 14) - 1) g),
  pers as (select d.id, d.data from public.docs d where d.centro = c and d.tienda = 'personas' and not d.borrado and coalesce(d.data->>'activo', 'true') <> 'false'),
  meds as (select d.id, d.data from public.docs d where d.centro = c and d.tienda = 'meds' and not d.borrado and coalesce(d.data->>'activo', 'true') <> 'false'),
  tomas as (
    select to_char(di.f, 'YYYY-MM-DD') fecha, h.hora, p.id pid, p.data->>'nombre' nombre, m.id mid
    from dias di
    join pers p on jsonb_typeof(p.data->'dias') = 'array' and (p.data->'dias') @> to_jsonb(extract(dow from di.f)::int)
      and (p.data->>'desde' is null or to_char(di.f, 'YYYY-MM-DD') >= p.data->>'desde')
    join meds m on m.data->>'pid' = p.id
      and (m.data->>'desde' is null or to_char(di.f, 'YYYY-MM-DD') >= m.data->>'desde')
      and (jsonb_typeof(m.data->'dias') is distinct from 'array' or jsonb_array_length(m.data->'dias') = 0 or (m.data->'dias') @> to_jsonb(extract(dow from di.f)::int))
    cross join lateral (
      -- horario vigente ese día: el último tramo que empezó ese día o antes; si ninguno empezó todavía, el primero
      select coalesce(
        (select x.h->'horas' from jsonb_array_elements(case when jsonb_typeof(m.data->'horarios') = 'array' then m.data->'horarios' else '[]'::jsonb end) with ordinality x(h, n)
          where x.h->>'desde' <= to_char(di.f, 'YYYY-MM-DD') order by x.n desc limit 1),
        (case when jsonb_typeof(m.data->'horarios') = 'array' then m.data->'horarios'->0->'horas' end),
        m.data->'horas', '[]'::jsonb) hs
    ) hv
    cross join lateral (select distinct jsonb_array_elements_text(case when jsonb_typeof(hv.hs) = 'array' then hv.hs else '[]'::jsonb end) hora) h
    where h.hora ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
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
    from pend group by fecha, hora) y;
  return jsonb_build_object('ahora', (extract(epoch from clock_timestamp()) * 1000)::bigint, 'margen', margen, 'seq',
    (select coalesce(max(d.seq), 0) from public.docs d where d.centro = c), 'rondas', res);
end $$;

-- ---------- Cuentas ----------
-- Igual que en 20261208, y además: nadie se quita el acceso a sí misma, y a otra persona de coordinación
-- solo se le quita si queda alguien más con coordinación y acceso.
create or replace function public.ronda_cuenta_guardar2(p_token text, p_staff text, p_usuario text, p_pass text default null, p_activo boolean default true)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare ses record; c uuid; u text := lower(trim(coalesce(p_usuario, ''))); clave text;
begin
  select * into ses from public.ronda_sesion(p_token);
  if ses.centro is null then raise exception 'sesion vencida'; end if;
  c := ses.centro;
  if not ses.admin then raise exception 'sin permiso'; end if;
  perform public.ronda_sesion_tocar(p_token);
  if not coalesce(p_activo, true) and (p_staff = ses.staff
     or (exists (select 1 from public.docs dd where dd.centro = c and dd.tienda = 'staff' and dd.id = p_staff and not dd.borrado and dd.data->'admin' = 'true'::jsonb)
         and not public.ronda_otra_coordinacion(c, p_staff))) then
    raise exception 'ultima coordinacion';
  end if;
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

-- Las auxiliares no se llaman desde afuera
revoke all on function public.ronda_fecha(text) from public, anon, authenticated;
revoke all on function public.ronda_minutos(jsonb, int, int) from public, anon, authenticated;
revoke all on function public.ronda_doc_revisar(text, text, jsonb, boolean) from public, anon, authenticated;
revoke all on function public.ronda_rastro(jsonb, jsonb) from public, anon, authenticated;
revoke all on function public.ronda_sesion_tocar(text) from public, anon, authenticated;
revoke all on function public.ronda_otra_coordinacion(uuid, text) from public, anon, authenticated;
grant execute on function public.ronda_cuenta_guardar2(text, text, text, text, boolean) to anon;
