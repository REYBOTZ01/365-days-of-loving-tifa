# 365 Days of Loving Tifa

Aplikasi jurnal kalender publik: siapa pun bisa membaca, hanya akun admin dengan role Supabase `app_metadata.role = admin` yang bisa menulis, mengedit, dan menghapus.

## Stack
- React + Vite
- Supabase Database + Supabase Auth
- Cloudflare Pages (hosting gratis untuk frontend statis)

## 1. Buat database Supabase
1. Buat project gratis di https://supabase.com/.
2. Buka **SQL Editor** di dashboard.
3. Salin seluruh isi `supabase/schema.sql`, lalu jalankan.
4. Buka **Project Settings → API**. Salin Project URL dan anon/publishable key. Key ini memang boleh berada di frontend karena keamanan tulis-baca ditegakkan oleh RLS. Jangan pernah memakai `service_role` key di frontend.

## 2. Buat akun admin dan beri role
1. Buka **Authentication → Users → Add user**.
2. Buat user dengan email dan password milikmu. Aktifkan/konfirmasi email jika dashboard meminta.
3. Buka **SQL Editor**, lalu jalankan query berikut dengan email admin yang sama:

```sql
update auth.users
set raw_app_meta_data =
  coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"admin"}'::jsonb
where email = 'EMAIL_ADMIN_KAMU';
```

Ganti `EMAIL_ADMIN_KAMU` dengan email akun admin. Jangan menaruh password di SQL atau source code. Role disimpan di `app_metadata`, bukan `user_metadata`, sehingga user tidak bisa mengangkat dirinya sendiri menjadi admin.
4. Setelah role diubah, logout lalu login kembali agar JWT baru memuat role admin.

## 3. Jalankan di komputer
Pastikan Node.js 20+ sudah terpasang.

```bash
npm install
cp .env.example .env
```

Isi `.env`:

```env
VITE_SUPABASE_URL=https://PROJECT_ID.supabase.co
VITE_SUPABASE_ANON_KEY=SUPABASE_ANON_OR_PUBLISHABLE_KEY
```

Lalu:

```bash
npm run dev
```

Buka URL lokal yang ditampilkan Vite. Tes login admin, buat catatan, refresh, lalu pastikan catatan masih ada.

## 4. Deploy gratis ke Cloudflare Pages
Cara paling mudah:
1. Push project ini ke repository GitHub.
2. Masuk https://dash.cloudflare.com/ → **Workers & Pages** → **Create** → **Pages** → **Connect to Git**.
3. Pilih repository.
4. Build command: `npm run build`
5. Build output directory: `dist`
6. Tambahkan environment variables pada pengaturan Pages:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
7. Deploy. Cloudflare akan memberi URL `*.pages.dev` yang bisa dibuka publik.

Jika environment variables baru ditambahkan setelah deploy, lakukan redeploy agar nilainya masuk ke build frontend.

## Keamanan yang diterapkan
- Pengunjung `anon`: hanya `SELECT`.
- Pengguna login biasa: tetap hanya `SELECT`.
- Akun dengan klaim JWT `app_metadata.role = admin`: boleh `INSERT`, `UPDATE`, `DELETE`.
- `entry_date` adalah primary key, jadi satu tanggal tidak bisa memiliki dua catatan.
- Upsert memakai `entry_date` sebagai conflict key.
- Tidak ada service-role key atau password di frontend.

## Catatan statistik
Statistik tahunan dihitung untuk tahun yang sedang dipilih pada kalender. Hari kosong hanya berarti belum ada catatan. Streak dihitung mundur dari hari ini, atau dari kemarin jika hari ini belum diisi.

## Batasan / hal yang perlu kamu lakukan
Project ini sudah berisi aplikasi frontend dan SQL keamanan, tetapi belum bisa menyimpan data sampai kamu membuat project Supabase, menjalankan SQL, mengisi environment variables, dan membuat akun admin. Deployment juga membutuhkan akses akun Cloudflare/GitHub milikmu. Jangan membagikan password atau service-role key ke siapa pun.
