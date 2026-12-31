-- Mi Biblioteca: base de datos compartida entre dos cuentas.
-- Se pega completo en Supabase > SQL Editor > New query > Run. Se puede ejecutar más de una vez.

begin;

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

-- Tablas ---------------------------------------------------------------------------

create table if not exists public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60)
);

-- Un vínculo son dos filas, una por persona. Las claves impiden que alguien tenga más de uno.
create table if not exists public.links (
  user_id uuid primary key references auth.users (id) on delete cascade,
  partner_id uuid not null unique references auth.users (id) on delete cascade,
  check (user_id <> partner_id)
);

create table if not exists private.invites (
  user_id uuid primary key references auth.users (id) on delete cascade,
  code text not null unique,
  expires_at timestamptz not null
);

create sequence if not exists private.change_seq;

create table if not exists public.books (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null check (id ~ '^[A-Za-z0-9_-]{1,64}$'),
  title text not null check (char_length(title) between 1 and 300),
  author text not null check (char_length(author) <= 300),
  genre text not null default '' check (char_length(genre) <= 60),
  publisher text not null default '' check (char_length(publisher) <= 200),
  total_pages integer not null check (total_pages > 0),
  current_page integer not null check (current_page between 0 and total_pages),
  status text not null check (status in ('inventario', 'deseado', 'leyendo', 'leido')),
  cover_file text check (cover_file ~ '^[A-Za-z0-9_-]{1,80}\.jpg$'),
  created_at bigint not null,
  moved_at bigint not null,
  started_at bigint,
  finished_at bigint,
  rating numeric(2, 1) check (rating between 0 and 5 and rating * 2 = trunc(rating * 2)),
  review text not null default '' check (char_length(review) <= 20000),
  updated_at bigint not null,
  deleted boolean not null default false,
  seq bigint not null default 0,
  primary key (user_id, id)
);
create index if not exists books_changes on public.books (user_id, seq);

-- Datos agregados en la versión 1.2: varios géneros, de quién es el libro y metas de lectura.
alter table public.books add column if not exists ownership text not null default 'propio';
alter table public.books add column if not exists source_id text;
alter table public.books drop constraint if exists books_genre_check;
alter table public.books add constraint books_genre_check check (char_length(genre) <= 320);
alter table public.books drop constraint if exists books_ownership_check;
alter table public.books add constraint books_ownership_check check (ownership in ('propio', 'ajeno', 'compartido'));
alter table public.books drop constraint if exists books_source_check;
alter table public.books add constraint books_source_check check (source_id ~ '^[A-Za-z0-9_-]{1,64}$');

-- Meta de libros leídos por año. Con target 0, la meta está quitada.
create table if not exists public.goals (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  year integer not null check (year between 2000 and 2200),
  target integer not null check (target between 0 and 9999),
  updated_at bigint not null,
  primary key (user_id, year)
);

create table if not exists public.movements (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null check (id ~ '^[A-Za-z0-9_-]{1,64}$'),
  book_id text not null check (book_id ~ '^[A-Za-z0-9_-]{1,64}$'),
  from_status text check (from_status in ('inventario', 'deseado', 'leyendo', 'leido')),
  to_status text not null check (to_status in ('inventario', 'deseado', 'leyendo', 'leido')),
  at bigint not null,
  seq bigint not null default 0,
  primary key (user_id, id)
);
create index if not exists movements_changes on public.movements (user_id, seq);

-- Orden de los cambios -----------------------------------------------------------------

-- Cada cambio recibe un número creciente; los equipos piden "lo posterior al último que vi".
-- El bloqueo hace que los números se confirmen en orden y ningún cambio quede sin entregar.
create or replace function private.stamp_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtext('mi-biblioteca'), hashtext(new.user_id::text));
  if tg_table_name = 'books' and tg_op = 'UPDATE' then
    -- Un equipo atrasado no puede pisar un cambio más nuevo: se conserva el más reciente.
    -- Se relee la fila porque pudo cambiar mientras se esperaba el bloqueo.
    if new.updated_at <= (select b.updated_at from public.books b where b.user_id = new.user_id and b.id = new.id) then
      return null;
    end if;
  end if;
  new.seq := nextval('private.change_seq');
  return new;
end $$;

create or replace function private.keep_newest_goal() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.updated_at <= old.updated_at then return null; end if;
  return new;
end $$;
revoke all on function private.keep_newest_goal() from public, anon;

drop trigger if exists keep_newest_goal on public.goals;
create trigger keep_newest_goal before update on public.goals
  for each row execute function private.keep_newest_goal();
drop trigger if exists stamp_change on public.books;
create trigger stamp_change before insert or update on public.books
  for each row execute function private.stamp_change();
drop trigger if exists stamp_change on public.movements;
create trigger stamp_change before insert on public.movements
  for each row execute function private.stamp_change();

-- Permisos ----------------------------------------------------------------------------

create or replace function private.partner() returns uuid
language sql stable security definer set search_path = '' as $$
  select partner_id from public.links where user_id = auth.uid()
$$;
revoke all on function private.partner() from public, anon;
grant execute on function private.partner() to authenticated;
revoke all on function private.stamp_change() from public, anon;

alter table public.profiles enable row level security;
alter table public.links enable row level security;
alter table private.invites enable row level security;
alter table public.books enable row level security;
alter table public.movements enable row level security;
alter table public.goals enable row level security;

revoke all on public.profiles, public.links, public.books, public.movements, public.goals from anon, authenticated;
revoke all on private.invites from anon, authenticated;
grant select, insert, update on public.profiles, public.books, public.goals to authenticated;
grant select, insert on public.movements to authenticated;

drop policy if exists "ver perfiles" on public.profiles;
create policy "ver perfiles" on public.profiles for select to authenticated
  using (user_id = (select auth.uid()) or user_id = (select private.partner()));
drop policy if exists "crear mi perfil" on public.profiles;
create policy "crear mi perfil" on public.profiles for insert to authenticated
  with check (user_id = (select auth.uid()));
drop policy if exists "editar mi perfil" on public.profiles;
create policy "editar mi perfil" on public.profiles for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists "ver libros" on public.books;
create policy "ver libros" on public.books for select to authenticated
  using (user_id = (select auth.uid()) or user_id = (select private.partner()));
drop policy if exists "crear mis libros" on public.books;
create policy "crear mis libros" on public.books for insert to authenticated
  with check (user_id = (select auth.uid()));
drop policy if exists "editar mis libros" on public.books;
create policy "editar mis libros" on public.books for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists "ver mis movimientos" on public.movements;
create policy "ver mis movimientos" on public.movements for select to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists "crear mis movimientos" on public.movements;
create policy "crear mis movimientos" on public.movements for insert to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists "ver metas" on public.goals;
create policy "ver metas" on public.goals for select to authenticated
  using (user_id = (select auth.uid()) or user_id = (select private.partner()));
drop policy if exists "crear mis metas" on public.goals;
create policy "crear mis metas" on public.goals for insert to authenticated
  with check (user_id = (select auth.uid()));
drop policy if exists "editar mis metas" on public.goals;
create policy "editar mis metas" on public.goals for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Vínculo entre las dos cuentas --------------------------------------------------------------

-- Con quién estoy vinculado y mi código vigente, si tengo.
create or replace function public.link_state() returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object(
    'partner_id', (select partner_id from public.links where user_id = auth.uid()),
    'partner_name', (select p.name from public.links l join public.profiles p on p.user_id = l.partner_id where l.user_id = auth.uid()),
    'code', (select code from private.invites where user_id = auth.uid() and expires_at > now())
  )
$$;

create or replace function public.create_invite() returns text
language plpgsql security definer set search_path = '' as $$
declare
  letters constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  random_bytes bytea := decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
  new_code text := '';
begin
  if auth.uid() is null then raise exception 'Inicia sesión.'; end if;
  if exists (select 1 from public.links where user_id = auth.uid()) then
    raise exception 'Tu cuenta ya está vinculada.';
  end if;
  -- Los bytes 6 y 8 de un uuid tienen bits fijos: se usan otros.
  for i in 0..7 loop
    new_code := new_code || substr(letters, 1 + get_byte(random_bytes, case when i < 6 then i else i + 3 end) % 31, 1);
  end loop;
  insert into private.invites (user_id, code, expires_at) values (auth.uid(), new_code, now() + interval '7 days')
  on conflict (user_id) do update set code = excluded.code, expires_at = excluded.expires_at;
  return new_code;
end $$;

create or replace function public.accept_invite(invite_code text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  owner_id uuid;
begin
  if auth.uid() is null then raise exception 'Inicia sesión.'; end if;
  delete from private.invites
    where code = upper(regexp_replace(invite_code, '[^A-Za-z0-9]', '', 'g')) and expires_at > now() and user_id <> auth.uid()
    returning user_id into owner_id;
  if owner_id is null then raise exception 'El código no existe o ya venció.'; end if;
  if exists (select 1 from public.links where user_id in (auth.uid(), owner_id)) then
    raise exception 'Una de las dos cuentas ya está vinculada.';
  end if;
  insert into public.links (user_id, partner_id) values (auth.uid(), owner_id), (owner_id, auth.uid());
  delete from private.invites where user_id = auth.uid();
end $$;

create or replace function public.leave_link() returns void
language sql security definer set search_path = '' as $$
  delete from public.links where user_id = auth.uid() or partner_id = auth.uid()
$$;

revoke all on function public.link_state(), public.create_invite(), public.accept_invite(text), public.leave_link() from public, anon;
grant execute on function public.link_state(), public.create_invite(), public.accept_invite(text), public.leave_link() to authenticated;

-- Portadas ------------------------------------------------------------------------------

-- Carpeta privada: cada archivo va en "<id de la cuenta>/<nombre>.jpg".
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('portadas', 'portadas', false, 2097152, array['image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "ver portadas" on storage.objects;
create policy "ver portadas" on storage.objects for select to authenticated
  using (bucket_id = 'portadas' and (storage.foldername(name))[1] in ((select auth.uid())::text, (select private.partner())::text));
drop policy if exists "subir mis portadas" on storage.objects;
create policy "subir mis portadas" on storage.objects for insert to authenticated
  with check (bucket_id = 'portadas' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "borrar mis portadas" on storage.objects;
create policy "borrar mis portadas" on storage.objects for delete to authenticated
  using (bucket_id = 'portadas' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Avisa a la API que hay columnas nuevas.
notify pgrst, 'reload schema';

commit;

select 'Listo: base de datos en la versión 1.2' as resultado;
