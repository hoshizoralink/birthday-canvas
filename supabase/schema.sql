-- Skema v2. Jalankan sekali di Supabase > SQL Editor.
-- PERHATIAN: tabel items versi lama (v1) dihapus beserta isinya.
drop table if exists public.items cascade;

-- Batas halaman per user. Disiapkan untuk fitur langganan: hanya diubah lewat server/dashboard.
create table public.profiles (
  user_id uuid primary key references auth.users on delete cascade,
  page_limit int not null default 2 check (page_limit between 0 and 100)
);

create table public.pages (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users on delete cascade,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) between 3 and 40),
  name text not null check (length(name) between 1 and 40),
  title text not null check (length(title) between 1 and 60),
  subtitle text not null default '' check (length(subtitle) <= 120),
  caption text not null default '' check (length(caption) <= 40),
  photo_style text not null default 'polaroid' check (photo_style in ('polaroid','strip','plain','cutout','stack')),
  photos text[] not null default '{}' check (cardinality(photos) <= 3 and length(array_to_string(photos, '')) <= 900),
  created_at timestamptz not null default now()
);
create index on public.pages (owner);

create table public.items (
  id uuid primary key,
  page_id uuid not null references public.pages on delete cascade,
  type text not null check (type in ('letter','drawing','sticker')),
  x real not null check (x between -6000 and 6000),
  y real not null check (y between -6000 and 6000),
  rot real not null default 0 check (rot between -30 and 30),
  w real not null check (w between 40 and 600),
  z bigint not null default 0 check (z between 0 and 1000000),
  data jsonb not null check (jsonb_typeof(data) = 'object' and pg_column_size(data) < 12000),
  created_at timestamptz not null default now()
);
create index on public.items (page_id, created_at);

alter table public.profiles enable row level security;
alter table public.pages enable row level security;
alter table public.items enable row level security;

revoke all on public.profiles, public.pages, public.items from anon, authenticated;
grant select on public.profiles to authenticated;
grant select, delete on public.pages to authenticated;
grant insert (slug, name, title, subtitle, caption, photo_style, photos) on public.pages to authenticated;
grant update (name, title, subtitle, caption, photo_style, photos) on public.pages to authenticated;

create policy "profil sendiri" on public.profiles for select to authenticated using (user_id = auth.uid());
create policy "halaman sendiri: baca" on public.pages for select to authenticated using (owner = auth.uid());
create policy "halaman sendiri: buat" on public.pages for insert to authenticated with check (owner = auth.uid());
create policy "halaman sendiri: ubah" on public.pages for update to authenticated using (owner = auth.uid()) with check (owner = auth.uid());
create policy "halaman sendiri: hapus" on public.pages for delete to authenticated using (owner = auth.uid());
-- items tidak punya policy: aksesnya hanya lewat fungsi di bawah (harus tahu slug).

create function public.enforce_page_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare max_pages int;
begin
  perform pg_advisory_xact_lock(hashtext(new.owner::text));
  select page_limit into max_pages from public.profiles where user_id = new.owner;
  if (select count(*) from public.pages where owner = new.owner) >= coalesce(max_pages, 2) then
    raise exception 'PAGE_LIMIT';
  end if;
  return new;
end $$;
create trigger page_limit before insert on public.pages for each row execute function public.enforce_page_limit();

-- Akses publik per slug (tidak bisa mendaftar semua halaman)
create function public.get_page(p_slug text)
returns table (id uuid, slug text, name text, title text, subtitle text, caption text, photo_style text, photos text[])
language sql stable security definer set search_path = '' as $$
  select id, slug, name, title, subtitle, caption, photo_style, photos from public.pages where pages.slug = p_slug
$$;

create function public.get_items(p_slug text)
returns table (id uuid, type text, x real, y real, rot real, w real, z bigint, data jsonb)
language sql stable security definer set search_path = '' as $$
  select i.id, i.type, i.x, i.y, i.rot, i.w, i.z, i.data
  from public.items i join public.pages p on p.id = i.page_id
  where p.slug = p_slug order by i.created_at limit 300
$$;

create function public.add_item(p_slug text, p_id uuid, p_type text, p_x real, p_y real, p_rot real, p_w real, p_z bigint, p_data jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare target uuid;
begin
  select id into target from public.pages where slug = p_slug;
  if target is null then raise exception 'PAGE_NOT_FOUND'; end if;
  perform pg_advisory_xact_lock(hashtext(target::text));
  if (select count(*) from public.items where page_id = target) >= 300 then raise exception 'ITEM_LIMIT'; end if;
  insert into public.items (id, page_id, type, x, y, rot, w, z, data)
  values (p_id, target, p_type, p_x, p_y, p_rot, p_w, p_z, p_data);
end $$;

create function public.move_item(p_slug text, p_id uuid, p_x real, p_y real, p_z bigint)
returns void language sql security definer set search_path = '' as $$
  update public.items i set x = p_x, y = p_y, z = p_z
  from public.pages p where p.id = i.page_id and p.slug = p_slug and i.id = p_id
$$;

create function public.page_exists(p_id text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.pages where id::text = p_id)
$$;

revoke execute on function public.enforce_page_limit() from public, anon, authenticated;
grant execute on function public.get_page(text), public.get_items(text), public.page_exists(text),
  public.add_item(text, uuid, text, real, real, real, real, bigint, jsonb),
  public.move_item(text, uuid, real, real, bigint) to anon, authenticated;

-- Storage: bucket publik, maks 2 MB per file
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('kado', 'kado', true, 2097152, array['image/png','image/webp','image/jpeg'])
on conflict (id) do nothing;

drop policy if exists "upload kado" on storage.objects;
-- Gambar kiriman pengunjung: items/<id halaman>/...
create policy "upload item" on storage.objects for insert to anon, authenticated
with check (bucket_id = 'kado' and (storage.foldername(name))[1] = 'items' and public.page_exists((storage.foldername(name))[2]));
-- Foto halaman: pages/<id user>/...
create policy "upload foto halaman" on storage.objects for insert to authenticated
with check (bucket_id = 'kado' and (storage.foldername(name))[1] = 'pages' and (storage.foldername(name))[2] = auth.uid()::text);

-- Hapus kiriman oleh pemilik halaman
create or replace function public.delete_item(p_slug text, p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from public.items i using public.pages p
  where p.id = i.page_id and p.slug = p_slug and i.id = p_id and p.owner = auth.uid();
  if not found then raise exception 'NOT_ALLOWED'; end if;
end $$;
revoke execute on function public.delete_item(text, uuid) from public, anon;
grant execute on function public.delete_item(text, uuid) to authenticated;

-- File gambar kiriman: hanya pemilik halaman yang boleh melihat daftar dan menghapusnya
drop policy if exists "pemilik baca file item" on storage.objects;
create policy "pemilik baca file item" on storage.objects for select to authenticated
using (bucket_id = 'kado' and (storage.foldername(name))[1] = 'items'
  and exists (select 1 from public.pages p where p.id::text = (storage.foldername(objects.name))[2] and p.owner = auth.uid()));

drop policy if exists "pemilik hapus file item" on storage.objects;
create policy "pemilik hapus file item" on storage.objects for delete to authenticated
using (bucket_id = 'kado' and (storage.foldername(name))[1] = 'items'
  and exists (select 1 from public.pages p where p.id::text = (storage.foldername(objects.name))[2] and p.owner = auth.uid()));

-- Update 002: posisi hanya disimpan oleh pemilik; pengunjung bisa menghapus kirimannya sendiri.
-- Aman dijalankan pada database yang sudah berisi.

-- Bukti kepemilikan kiriman: hash dari token acak yang disimpan di browser pengirim
alter table public.items add column if not exists token_hash bytea;

-- Antrean file gambar yang boleh dibuang setelah kirimannya dihapus
create table if not exists public.file_trash (name text primary key);
alter table public.file_trash enable row level security;
revoke all on public.file_trash from anon, authenticated;

create or replace function public.is_trashed(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.file_trash where name = p_name)
$$;

drop function if exists public.add_item(text, uuid, text, real, real, real, real, bigint, jsonb);
create or replace function public.add_item(p_slug text, p_id uuid, p_type text, p_x real, p_y real, p_rot real, p_w real, p_z bigint, p_data jsonb, p_token text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare target uuid;
begin
  select id into target from public.pages where slug = p_slug;
  if target is null then raise exception 'PAGE_NOT_FOUND'; end if;
  perform pg_advisory_xact_lock(hashtext(target::text));
  if (select count(*) from public.items where page_id = target) >= 300 then raise exception 'ITEM_LIMIT'; end if;
  insert into public.items (id, page_id, type, x, y, rot, w, z, data, token_hash)
  values (p_id, target, p_type, p_x, p_y, p_rot, p_w, p_z, p_data,
    case when length(p_token) >= 32 then sha256(convert_to(p_token, 'UTF8')) end);
end $$;

-- Hapus: pemilik halaman, atau pengirimnya (token cocok)
drop function if exists public.delete_item(text, uuid);
create or replace function public.delete_item(p_slug text, p_id uuid, p_token text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare target uuid; image text; path text;
begin
  delete from public.items i using public.pages p
  where p.id = i.page_id and p.slug = p_slug and i.id = p_id
    and (p.owner = auth.uid() or i.token_hash = sha256(convert_to(p_token, 'UTF8')))
  returning i.page_id, i.data->>'image' into target, image;
  if not found then raise exception 'NOT_ALLOWED'; end if;
  path := split_part(image, '/object/public/kado/', 2);
  -- hanya file kiriman halaman ini yang tidak dipakai kiriman lain
  if path like 'items/' || target::text || '/%'
     and not exists (select 1 from public.items where split_part(data->>'image', '/object/public/kado/', 2) = path) then
    insert into public.file_trash (name) values (path) on conflict do nothing;
  end if;
end $$;

-- Menyimpan posisi hanya untuk pemilik halaman
create or replace function public.move_item(p_slug text, p_id uuid, p_x real, p_y real, p_z bigint)
returns void language sql security definer set search_path = '' as $$
  update public.items i set x = p_x, y = p_y, z = p_z
  from public.pages p where p.id = i.page_id and p.slug = p_slug and i.id = p_id and p.owner = auth.uid()
$$;

revoke execute on function public.move_item(text, uuid, real, real, bigint) from public, anon;
grant execute on function public.move_item(text, uuid, real, real, bigint) to authenticated;
grant execute on function public.is_trashed(text),
  public.add_item(text, uuid, text, real, real, real, real, bigint, jsonb, text),
  public.delete_item(text, uuid, text) to anon, authenticated;

drop policy if exists "baca file terbuang" on storage.objects;
create policy "baca file terbuang" on storage.objects for select to anon, authenticated
using (bucket_id = 'kado' and public.is_trashed(name));
drop policy if exists "hapus file terbuang" on storage.objects;
create policy "hapus file terbuang" on storage.objects for delete to anon, authenticated
using (bucket_id = 'kado' and public.is_trashed(name));

-- Update 003: pemilik boleh menghapus foto halamannya sendiri (pages/<id user>/...).
-- Aman dijalankan pada database yang sudah berisi.
drop policy if exists "baca foto halaman sendiri" on storage.objects;
create policy "baca foto halaman sendiri" on storage.objects for select to authenticated
using (bucket_id = 'kado' and (storage.foldername(name))[1] = 'pages' and (storage.foldername(name))[2] = auth.uid()::text);

drop policy if exists "hapus foto halaman sendiri" on storage.objects;
create policy "hapus foto halaman sendiri" on storage.objects for delete to authenticated
using (bucket_id = 'kado' and (storage.foldername(name))[1] = 'pages' and (storage.foldername(name))[2] = auth.uid()::text);
