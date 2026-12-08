-- Migración 11: cada persona puede borrar su propia cuenta (F7, D30).
--
-- Solo agrega una función: ninguna tabla, columna ni dato cambia.
--
-- Por qué una función y no la API de administración: borrar un usuario de
-- auth.users necesita permisos que la clave anónima no tiene, y la clave
-- service_role nunca sale de los paneles (CLAUDE.md). Una función security
-- definer corre con los permisos de su dueño, pero solo puede borrar a quien
-- la llama: el id sale de auth.uid(), nunca de un parámetro.
--
-- Qué borra: la fila de auth.users. Todo lo demás cuelga de ella con
-- `on delete cascade` (regla 5 de MODELO_DATOS.md): perfil, sobres,
-- movimientos, tareas, horario, gimnasio e importaciones. Las referencias
-- `no action` (movimientos → sobres, series → ejercicios) se revisan al final
-- de la sentencia, cuando ya no queda nada huérfano. Supabase borra además
-- las identidades y sesiones de esa persona.
--
-- La doble confirmación (D30) vive en la interfaz: exportar primero y
-- escribir «BORRAR». Lo que protege los datos de OTRA persona es la base.

create function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
begin
  if me is null then
    raise exception 'Hace falta una sesión para borrar la cuenta'
      using errcode = '42501';
  end if;
  delete from auth.users where id = me;
end;
$$;

-- Mínimo privilegio: la migración 7 hace que las funciones nuevas nazcan sin
-- execute; igual se revoca explícito por si esta corre en otra instancia, y
-- solo una sesión iniciada la puede llamar (/rest/v1/rpc/delete_my_account).
revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
