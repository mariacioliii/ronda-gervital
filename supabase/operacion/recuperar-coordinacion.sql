-- Ronda · recuperar una cuenta de coordinación cuando nadie puede entrar para cambiarle la contraseña.
-- Lo corre quien administra el proyecto de Supabase (editor SQL). No hay otra forma de recuperarla: no se piden mails.
-- 1) Cambiá los dos textos entre comillas. 2) Ejecutá. 3) La persona entra y la cambia en Perfil.
-- Cierra todas las sesiones abiertas de esa cuenta y deja el cambio anotado en la bitácora.
do $$
declare
  v_usuario text := 'USUARIO';                 -- el usuario de coordinación, en minúscula y sin tildes
  v_nueva   text := 'CONTRASEÑA NUEVA PROVISORIA';
  r record;
begin
  select cu.* into r from public.cuentas cu where cu.usuario = lower(trim(v_usuario));
  if r is null then raise exception 'No existe el usuario %', v_usuario; end if;
  if not coalesce((select (d.data->>'admin')::boolean from public.docs d where d.centro = r.centro and d.tienda = 'staff' and d.id = r.staff and not d.borrado), false)
    then raise exception 'El usuario % no es de coordinación. A las cuidadoras les cambia la contraseña coordinación desde la app.', v_usuario; end if;
  perform public.ronda_pass_revisar(v_nueva, r.usuario);
  update public.cuentas set hash = extensions.crypt(v_nueva, extensions.gen_salt('bf', 10)), activo = true where usuario = r.usuario;
  delete from public.sesiones where centro = r.centro and staff = r.staff;
  delete from public.intentos where usuario = r.usuario;
  insert into public.eventos (centro, tienda, id, staff, resultado, data) values (r.centro, 'cuentas', r.staff, r.staff, 'recuperacion', jsonb_build_object('via', 'sql'));
  raise notice 'Listo: % ya puede entrar con la contraseña provisoria. Sus sesiones anteriores quedaron cerradas.', r.usuario;
end $$;
