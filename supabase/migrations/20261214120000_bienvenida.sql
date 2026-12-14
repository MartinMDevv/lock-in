-- Migración 13: la bienvenida de una cuenta nueva (paquete de diseño del 14-dic).
--
-- Solo agrega columnas a profiles: nada se borra ni se renombra, y no hay
-- tablas nuevas (así que RLS, grants y topes por cuenta no cambian).
--
-- Igual que en Gimnasio (migración 10), acá va solo lo que la persona
-- eligió. Qué primeros pasos están hechos NO se guarda: se calcula de los
-- datos (regla 4).
--
-- No se reutiliza onboarded_at: esa marca la app sola, la primera vez que
-- toma la zona horaria del dispositivo, sin que la persona haya visto nada.

alter table public.profiles
  add column onboarding_seen_at timestamptz,
  add column onboarding_hidden_at timestamptz,
  add column onboarding_dismissed_at timestamptz,
  -- Lista cerrada: un consejo nuevo se agrega acá con su migración.
  add column tips_seen text[] not null default '{}'
             constraint profiles_tips_seen_known check (tips_seen <@ array['fab']::text[]);

comment on column public.profiles.onboarding_seen_at is
  'Cuándo vio (o saltó) la bienvenida. Null = mostrarla.';
comment on column public.profiles.onboarding_hidden_at is
  'Cuándo tocó «Ahora no» en los primeros pasos de Hoy. Queda la franja con el avance.';
comment on column public.profiles.onboarding_dismissed_at is
  'Cuándo tocó «No mostrar más». Se vuelve a abrir en Ajustes › Ayuda.';
comment on column public.profiles.tips_seen is
  'Consejos que ya se mostraron. fab = el del botón + (o «Registrar»).';

-- Las cuentas que ya existen no son nuevas: no se les interrumpe con la
-- bienvenida. Pueden verla en Ajustes › Ayuda.
update public.profiles
set onboarding_seen_at = now(),
    onboarding_dismissed_at = now(),
    tips_seen = array['fab']::text[];

-- No hace falta un grant nuevo: el de profiles es por tabla.
