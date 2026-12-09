-- ============================================================
-- NOTAS DE VOZ DE OBRA · migración aditiva
-- 9 de diciembre de 2026
--
-- QUÉ HACE, EN UNA LÍNEA: crea un depósito privado y una tabla nueva
-- para las notas de voz, donde solo las escucha quien graba y la
-- persona que tú marques como receptora. Nadie más.
--
-- NO TOCA NADA DE LO QUE YA EXISTE. Ni `messages`, ni `project-files`,
-- ni una sola política de las que ya están. Si no te convence, se
-- deshace con el bloque del final y el portal queda igual que hoy.
--
-- POR QUÉ UN DEPÓSITO APARTE Y NO `project-files`:
-- en `project-files` están las fotos y los recibos, y los ve la gente
-- de la obra. Una nota privada ahí dentro no sería privada. Por eso va
-- en su propio depósito cerrado.
--
-- CAMBIO RESPECTO AL BORRADOR QUE TE MANDÉ ANTES:
-- aquel dejaba escuchar a toda la oficina (`is_staff()`). Me dijiste
-- mínimo privilegio, así que ahora NO escucha la oficina, NI finanzas,
-- NI administración por el solo hecho de serlo. Solo escucha quien
-- tenga la llave `voz_rx` que tú pongas a mano, una persona.
--
-- Se corre una sola vez, en el editor SQL de Supabase.
-- ============================================================

-- ------------------------------------------------------------
-- 1) El depósito privado. `false` es lo que lo hace privado.
--    Límite de 20 MB y solo audio: una nota de voz no es un video.
-- ------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('voice-notes', 'voice-notes', false, 20971520,
        array['audio/webm','audio/mp4','audio/mpeg','audio/ogg','audio/wav'])
on conflict (id) do update
   set public             = false,
       file_size_limit    = 20971520,
       allowed_mime_types = excluded.allowed_mime_types;

-- ------------------------------------------------------------
-- 2) Quién recibe. Una sola persona, marcada a mano por ti:
--      update public.profiles
--         set perms = coalesce(perms,'{}'::jsonb) || '{"voz_rx":true}'::jsonb
--       where id = '<tu id>';
--    Ser admin, oficina o finanzas NO alcanza. Tiene que ser esta llave.
-- ------------------------------------------------------------
create or replace function public.voz_receptor()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(
    (select (p.perms->>'voz_rx')::boolean
       from public.profiles p
      where p.id = auth.uid()), false);
$$;
revoke all on function public.voz_receptor() from public, anon;
grant execute on function public.voz_receptor() to authenticated;

-- ------------------------------------------------------------
-- 3) La tabla.
--    `client_token` es la llave de idempotencia: si al celular se le
--    cae la señal y reintenta, la nota NO se duplica.
-- ------------------------------------------------------------
create table if not exists public.voice_notes (
  id           uuid primary key default gen_random_uuid(),
  project_id   uuid not null references public.projects(id) on delete cascade,
  author_id    uuid not null references public.profiles(id) on delete cascade,
  file_path    text not null,
  seconds      int,
  note         text not null default '',
  client_token uuid not null unique,
  created_at   timestamptz not null default now()
);
create index if not exists voice_notes_rx_idx on public.voice_notes (created_at desc);

alter table public.voice_notes enable row level security;
revoke all on public.voice_notes from public, anon;
grant select, insert, delete on public.voice_notes to authenticated;

-- Graba: quien esté en esa obra, y solo a su propio nombre.
drop policy if exists vn_ins on public.voice_notes;
create policy vn_ins on public.voice_notes for insert to authenticated with check (
  author_id = auth.uid()
  and exists (select 1 from public.project_members m
               where m.project_id = voice_notes.project_id
                 and m.worker_id  = auth.uid())
);

-- Escucha: quien la grabó, y la receptora. NADIE MÁS.
-- Ni cuadrilla, ni clientes, ni oficina, ni finanzas.
drop policy if exists vn_sel on public.voice_notes;
create policy vn_sel on public.voice_notes for select to authenticated using (
  author_id = auth.uid() or public.voz_receptor()
);

-- Borra: solo la receptora.
drop policy if exists vn_del on public.voice_notes;
create policy vn_del on public.voice_notes for delete to authenticated using (
  public.voz_receptor()
);

-- A propósito NO hay política de update: una nota enviada no se edita.

-- ------------------------------------------------------------
-- 4) El audio en sí. Cada quien escribe solo dentro de su carpeta,
--    que lleva su propio id. Nadie puede escribir en la de otro.
-- ------------------------------------------------------------
drop policy if exists vn_obj_ins on storage.objects;
create policy vn_obj_ins on storage.objects for insert to authenticated with check (
  bucket_id = 'voice-notes' and (storage.foldername(name))[1] = auth.uid()::text
);

drop policy if exists vn_obj_sel on storage.objects;
create policy vn_obj_sel on storage.objects for select to authenticated using (
  bucket_id = 'voice-notes'
  and ((storage.foldername(name))[1] = auth.uid()::text or public.voz_receptor())
);

drop policy if exists vn_obj_del on storage.objects;
create policy vn_obj_del on storage.objects for delete to authenticated using (
  bucket_id = 'voice-notes' and public.voz_receptor()
);

-- ============================================================
-- 5) COMPROBACIÓN DE PRIVACIDAD. Córrela y mírala.
--    Las dos primeras líneas tienen que decir CORRECTO.
-- ============================================================
select case when public is false then 'CORRECTO · el depósito es privado'
            else 'ALTO · EL DEPÓSITO ES PÚBLICO, NO PRENDAS LA GRABACIÓN'
       end as deposito
  from storage.buckets where id = 'voice-notes';

select case when count(*) = 3 then 'CORRECTO · 3 políticas en la tabla'
            else 'ALTO · faltan políticas: ' || count(*)::text
       end as tabla
  from pg_policies where schemaname = 'public' and tablename = 'voice_notes';

-- Quién puede escuchar hoy. Debe salir UNA sola fila, la tuya.
select full_name from public.profiles where (perms->>'voz_rx')::boolean is true;

-- ============================================================
-- PARA DESHACERLO POR COMPLETO
--   drop policy if exists vn_obj_ins on storage.objects;
--   drop policy if exists vn_obj_sel on storage.objects;
--   drop policy if exists vn_obj_del on storage.objects;
--   drop table if exists public.voice_notes;
--   drop function if exists public.voz_receptor();
--   delete from storage.buckets where id = 'voice-notes';
-- `messages`, `project-files` y todo lo demás quedan intactos.
-- ============================================================
