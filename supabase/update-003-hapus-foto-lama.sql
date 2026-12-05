-- Update 003: pemilik boleh menghapus foto halamannya sendiri (pages/<id user>/...).
-- Aman dijalankan pada database yang sudah berisi.
drop policy if exists "baca foto halaman sendiri" on storage.objects;
create policy "baca foto halaman sendiri" on storage.objects for select to authenticated
using (bucket_id = 'kado' and (storage.foldername(name))[1] = 'pages' and (storage.foldername(name))[2] = auth.uid()::text);

drop policy if exists "hapus foto halaman sendiri" on storage.objects;
create policy "hapus foto halaman sendiri" on storage.objects for delete to authenticated
using (bucket_id = 'kado' and (storage.foldername(name))[1] = 'pages' and (storage.foldername(name))[2] = auth.uid()::text);
