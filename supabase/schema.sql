-- Jalankan sekali di Supabase > SQL Editor.
create table public.items (
  id uuid primary key,
  type text not null check (type in ('letter','drawing','sticker')),
  x real not null check (x between -6000 and 6000),
  y real not null check (y between -6000 and 6000),
  rot real not null default 0,
  w real not null check (w between 40 and 600),
  z bigint not null default 0,
  data jsonb not null check (jsonb_typeof(data) = 'object' and pg_column_size(data) < 12000),
  created_at timestamptz not null default now()
);

alter table public.items enable row level security;

-- Pengunjung: boleh membaca, menambah, dan memindahkan posisi. Tidak boleh edit isi/hapus.
revoke all on public.items from anon, authenticated;
grant select on public.items to anon, authenticated;
grant insert (id, type, x, y, rot, w, z, data) on public.items to anon, authenticated;
grant update (x, y, z) on public.items to anon, authenticated;

create policy "baca" on public.items for select to anon, authenticated using (true);
create policy "tambah" on public.items for insert to anon, authenticated with check (true);
create policy "pindah" on public.items for update to anon, authenticated using (true) with check (true);

alter publication supabase_realtime add table public.items;

-- Bucket gambar (maks 2 MB per file)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('kado', 'kado', true, 2097152, array['image/png','image/webp','image/jpeg']);

create policy "upload kado" on storage.objects for insert to anon, authenticated
with check (bucket_id = 'kado');
