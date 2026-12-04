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
