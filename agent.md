# agent.md — Kontrak Kerja Agen Backend ArenaBook

## 1. Project Identity
- **Nama Proyek:** ArenaBook Backend REST API
- **Domain:** Sistem Informasi Booking Lapangan Olahraga Berbasis Web (Single-Venue: **Arena Panggulaan**, 2 Lapangan: Futsal *Ben Stadium* `FUT-01` & Badminton *Lapangan Bulu Tangkis Panggulaan* `BDM-01`).
- **Tech Stack Wajib:** Node.js + Express.js + MySQL 8+ (`mysql2/promise`).
- **Karakteristik Kode:** Modular, bersih, mudah dipelajari mahasiswa, komentar berbahasa Indonesia pada fungsi bisnis dan query inti.

---

## 2. Urutan Prioritas Source of Truth (SOT)
Jika terjadi perbedaan penafsiran, ikuti urutan prioritas berikut:
1. `sot_backend/docs/prd.md` — Spesifikasi produk & aturan bisnis backend.
2. `sot_backend/docs/API_SPECH.md` — Kontrak endpoint, status HTTP, dan format JSON.
3. `sot_backend/database/demoData.sql` — Struktur tabel, tipe data, nama kolom, dan seed data.
4. `sot_backend/docs/implementation_plan.md` — Tahapan fase dan arsitektur folder.
5. `SOT.md` & `AGENTS.md` (frontend root) — Konteks batasan prototipe.

---

## 3. Larangan Keras (Hard Prohibitions)
1. **DILARANG Menggunakan ORM:** Tidak boleh memasang atau memakai Prisma, Sequelize, TypeORM, Objection, atau Knex. Gunakan `mysql2/promise` secara langsung.
2. **DILARANG String Concatenation pada SQL:** Dilarang menyisipkan input pengguna langsung ke string query (misal `` `WHERE id = '${id}'` ``). Wajib gunakan *parameterized query* (`?`) di semua repository.
3. **DILARANG Mencampur Layer:**
   - `routes/` hanya mendefinisikan path dan middleware.
   - `controllers/` hanya membaca `req`, memanggil `service`, dan mengirim respons melalui `apiResponse`.
   - `services/` berisi logika bisnis, validasi aturan, transaksi SQL (`beginTransaction`, `commit`, `rollback`), dan kalkulasi harga.
   - `repositories/` hanya menjalankan query SQL ke `mysql2/promise`.
4. **DILARANG Memercayai Role atau Harga dari Client:**
   - Registrasi publik wajib memaksa `user_role = 'Pelanggan'`.
   - Total biaya pemesanan (`total_amount`) wajib dihitung di server dari `courts.hourly_rate * duration_hours`.
5. **DILARANG Mengklaim Payment Gateway Nyata:** Endpoint simulasi pembayaran wajib ditandai secara eksplisit sebagai simulasi (`is_simulation: true`) dan tidak boleh menyimpan kredensial/API key payment gateway nyata.
6. **DILARANG Melompati Phase Gate:** Setiap selesai 1 fase pada `implementation_plan.md`, agen wajib berhenti, melaporkan file yang dibuat/diubah dan hasil uji, lalu menunggu persetujuan user sebelum melanjutkan ke fase berikutnya.

---

## 4. Aturan Wajib Implementasi
- **Transaksi & Row Locking:** Operasi buat booking dan update pembayaran wajib menggunakan koneksi transaksi (`const conn = await pool.getConnection()`) serta penguncian baris (`FOR UPDATE`) untuk mencegah *double booking*.
- **Response Envelope Seragam:** Seluruh respons sukses dan error menggunakan format `{ success, message, data, meta }`.
- **Keamanan Sandi & Token:** Kata sandi wajib di-hash dengan `bcryptjs`; endpoint terproteksi wajib menggunakan JWT middleware dan RBAC `requireAdmin` untuk seluruh rute `/api/v1/admin/*`.
- **Audit Pendapatan Ketat:** Total pendapatan laporan hanya menjumlahkan transaksi dengan `payment_status = 'Berhasil'`.
- **Akurasi Laporan:** Jangan pernah mengklaim pengujian/endpoint berjalan atau lolos jika belum benar-benar dieksekusi dan diamati hasilnya.
