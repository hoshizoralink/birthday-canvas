-- Update 001: pemilik halaman bisa menghapus kiriman. Aman dijalankan pada database yang sudah berisi.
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
