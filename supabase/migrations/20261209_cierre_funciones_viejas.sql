-- Ronda 4.2 · segundo paso: cerrar las funciones anteriores
-- Aplicar DESPUÉS de 20261208_registros_seguros.sql y cuando todos los celulares tengan Ronda 4.2.
-- Desde ese momento la versión anterior de la app deja de sincronizar y pide actualizar.
-- Por qué: las funciones viejas aceptan la clave del centro (la misma para todos) y el nombre que manda el celular.
-- Mientras sigan abiertas, quien tenga esa clave puede saltearse la sesión nueva.
-- No borra nada: las funciones quedan en la base, sin permiso para llamarlas desde afuera. Para volver atrás, ver restaurar.sql.

revoke all on function public.ronda_entrar(text, text) from public, anon, authenticated;
revoke all on function public.ronda_bajar(text, bigint) from public, anon, authenticated;
revoke all on function public.ronda_subir(text, jsonb) from public, anon, authenticated;
revoke all on function public.ronda_cuenta_guardar(text, text, text, text, boolean) from public, anon, authenticated;
revoke all on function public.ronda_cambiar_pass(text, text, text) from public, anon, authenticated;
revoke all on function public.ronda_suscribir(text, jsonb, text) from public, anon, authenticated;
revoke all on function public.ronda_desuscribir(text, text) from public, anon, authenticated;
revoke all on function public.ronda_crear(text, text) from public, anon, authenticated;
revoke all on function public.ronda_primer_admin(text, text, text, text) from public, anon, authenticated;

-- Las sesiones abiertas antes del cierre siguen valiendo. Las contraseñas no cambian.
