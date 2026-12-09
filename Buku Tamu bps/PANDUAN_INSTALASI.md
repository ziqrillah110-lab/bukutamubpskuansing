# Panduan Instalasi, Konfigurasi, dan Deployment
## Aplikasi Buku Tamu Digital — BPS Kabupaten Kuantan Singingi

Dokumen ini berisi panduan langkah demi langkah untuk memasang dan menjalankan aplikasi **Buku Tamu Digital** menggunakan Google Apps Script, Google Sheets, dan Google Drive.

---

### Daftar File Project
Pastikan seluruh file berikut disalin ke dalam project Google Apps Script Anda:
- `Code.gs` (Backend Google Apps Script)
- `appsscript.json` (Manifest Apps Script — aktifkan tampilan file manifes di *Project Settings*)
- `Index.html` (Halaman Utama & Formulir Pengunjung + Kiosk Mode)
- `Admin.html` (Shell Halaman Administrator)
- `Login.html` (Halaman Login Administrator)
- `Dashboard.html` (Dashboard Statistik, Tabel Data, Rekap Bulanan, QR Code & Poster A4)
- `Styles.html` (Desain & Responsivitas Tema Oranye BPS)
- `Scripts.html` (Logika Frontend, Canvas Tanda Tangan, Chart.js, QR Code, Export Excel/CSV/PDF)
- `BpsLogo.html` (Logo Resmi BPS Vektor SVG)

---

### Langkah 1: Membuat Google Spreadsheet
1. Buka [Google Sheets](https://sheets.google.com) menggunakan akun Google resmi pengelola/admin BPS Kabupaten Kuantan Singingi.
2. Buat spreadsheet baru dan beri nama:
   **`BUKU TAMU BPS KABUPATEN KUANTAN SINGINGI`**
3. Biarkan akses berbagi spreadsheet tetap **Terbatas / Private** (jangan dibuka untuk publik).

### Langkah 2: Mengambil Spreadsheet ID
1. Perhatikan URL spreadsheet di address bar browser:
   `https://docs.google.com/spreadsheets/d/SPREADSHEET_ID_ANDA/edit`
2. Salin bagian **`SPREADSHEET_ID_ANDA`** (teks panjang di antara `/d/` dan `/edit`).

### Langkah 3: Membuat Folder Google Drive untuk Tanda Tangan
1. Buka [Google Drive](https://drive.google.com) dengan akun Google yang sama.
2. Klik **Baru (+)** → **Folder baru**, lalu beri nama misalnya:
   `Tanda Tangan Buku Tamu BPS Kuansing`
3. Pastikan folder tetap **Terbatas / Private** (tidak dibagikan ke publik).

### Langkah 4: Mengambil Folder ID
1. Buka folder yang baru dibuat.
2. Perhatikan URL di address bar browser:
   `https://drive.google.com/drive/folders/FOLDER_ID_ANDA`
3. Salin bagian **`FOLDER_ID_ANDA`**.

### Langkah 5 & 6: Menghubungkan Google Apps Script dan Mengatur Akun Administrator
1. Buka [Google Apps Script](https://script.google.com) → klik **Project Baru**.
2. Beri nama project: `Buku Tamu Digital BPS Kuansing`.
3. Di menu **Project Settings** (ikon gerigi), centang **Show "appsscript.json" manifest file in editor**.
4. Salin isi file `appsscript.json` dan `Code.gs` ke editor.
5. Buat file HTML baru (**+ → HTML**) untuk setiap file berikut (nama file **tanpa** ekstensi `.html` di panel Apps Script):
   - `Index` (salin isi `Index.html`)
   - `Admin` (salin isi `Admin.html`)
   - `Login` (salin isi `Login.html`)
   - `Dashboard` (salin isi `Dashboard.html`)
   - `Styles` (salin isi `Styles.html`)
   - `Scripts` (salin isi `Scripts.html`)
   - `BpsLogo` (salin isi `BpsLogo.html`)
6. Di bagian bawah `Code.gs` (sementara untuk inisialisasi awal), tambahkan fungsi berikut lalu ganti nilai `TEMPEL_FOLDER_ID_ANDA`, username, dan password kuat Anda *(Spreadsheet ID Anda `11-RjpP5veaN-Ib8nFVRLMAoe0Bn71oIqjIPzAIJoZtU` sudah terpasang otomatis)*:
   ```javascript
   function jalankanSetupAwal() {
     return setupInitialConfig(
       '11-RjpP5veaN-Ib8nFVRLMAoe0Bn71oIqjIPzAIJoZtU',
       'TEMPEL_FOLDER_ID_ANDA',
       'admin_kuansing',
       'GantiDenganPasswordKuatAnda!'
     );
   }
   ```
7. Pilih fungsi `jalankanSetupAwal` di toolbar Apps Script Editor, klik **Run**.
8. Setelah berhasil, **hapus fungsi `jalankanSetupAwal()`** tersebut agar password plaintext tidak tertinggal di kode sumber (kredensial sudah tersimpan aman sebagai hash di `PropertiesService`).

### Langkah 7: Mengatur Izin Akses Google Sheets dan Google Drive
1. Saat pertama kali menjalankan `jalankanSetupAwal()`, Google akan menampilkan dialog **Authorization Required**.
2. Klik **Review Permissions** → pilih akun Google Anda → jika muncul peringatan *Google hasn't verified this app*, klik **Advanced** → **Go to Buku Tamu Digital BPS Kuansing (unsafe)** → klik **Allow**.
3. Pastikan sheet `Data Buku Tamu` beserta kolom **A sampai L** (`Nomor`, `Timestamp`, `Hari`, `Tanggal`, `Nama Lengkap`, `Jabatan`, `No. Telepon`, `Alamat Email`, `Alamat`, `Maksud dan Tujuan`, `Keterangan Tujuan Lainnya`, `Tanda Tangan`) telah otomatis terbuat di Google Sheets Anda.
4. Pastikan Google Sheets dan Folder Google Drive tetap berstatus **Private** (tidak *Anyone with the link*).

### Langkah 8, 9, 10: Pengujian Formulir, Tanda Tangan, dan Penyimpanan Data
Sebelum dipublikasikan luas atau setelah deployment pertama:
1. Buka URL Web App halaman pengunjung.
2. Periksa **Hari/Tanggal** (`DD-MM-YYYY`) dan jam real-time zona `Asia/Jakarta`.
3. Isi seluruh kolom wajib (Nama Lengkap, Jabatan, No. Telepon, Alamat, Maksud & Tujuan, dan kolom penjelasan jika memilih **Lainnya**) serta **Alamat Email** (opsional).
4. Uji **Tanda Tangan Digital** menggunakan mouse/touchpad/layar sentuh serta tombol **Ulangi** dan **Hapus**.
5. Klik **Kirim Buku Tamu** dan pastikan muncul modal **Bukti Kunjungan Digital** beserta nomor kunjungan.
6. Periksa Google Sheets (`Data Buku Tamu`) dan pastikan baris baru muncul tanpa menimpa data sebelumnya, serta file PNG tanda tangan tersimpan di folder Google Drive dengan status akses terbatas.

### Langkah 12 & 13: Deployment sebagai Google Apps Script Web App (Tanpa Login Google bagi Pengunjung)
1. Di Apps Script Editor, klik **Deploy** → **New deployment**.
2. Pada ikon gerigi (*Select type*), pilih **Web app**.
3. Isi deskripsi (misalnya: `Rilis Produksi v1.0`).
4. Atur konfigurasi penting berikut:
   - **Execute as**: `Me (email_anda@gmail.com)`
   - **Who has access**: `Anyone` *(agar pengunjung dapat membuka formulir dari HP/tablet tanpa wajib login akun Google)*
5. Klik **Deploy** dan salin **Web App URL** yang berakhiran `/exec`.
6. *(Opsional namun disarankan)*: Jalankan sekali `PropertiesService` atau login ke Dashboard Admin → menu **QR Code Buku Tamu**, tempelkan URL `/exec` tersebut lalu klik **Terapkan** agar URL QR Code tersimpan permanen di server.

### Langkah 11: Pengujian QR Code & Poster A4
1. Buka Dashboard Admin (`URL_WEB_APP_ANDA?page=admin`).
2. Login menggunakan username dan password yang diatur pada Langkah 5.
3. Buka menu **QR Code Buku Tamu**.
4. Pastikan URL yang tampil adalah URL `/exec` (bukan `/dev` dan bukan `?page=admin`).
5. Pindai QR Code menggunakan kamera smartphone Android dan iPhone; pastikan langsung membuka halaman **Formulir Pengunjung** tanpa meminta login Google.
6. Uji unduhan QR Code (**PNG**, **JPG**, **SVG**) serta unduhan **Poster PDF (A4)**, **Poster PNG (A4)**, dan **Cetak Poster A4**.

### Langkah 14 & 15: Pengujian Dashboard Administrator, Pencarian, dan Laporan
1. Di Dashboard Admin, verifikasi 6 kartu statistik dan 3 grafik Chart.js (Per Bulan, Maksud & Tujuan, Kunjungan Harian).
2. Buka menu **Data Pengunjung**:
   - Uji pencarian nama dan filter tanggal/bulan/tahun/tujuan.
   - Uji tombol **Detail**, **TTD** (pratinjau tanda tangan dari Drive privat), **Edit**, dan **Hapus**.
   - Uji unduhan **Excel (.xlsx)**, **CSV**, **PDF**, dan **Cetak Laporan** dalam kondisi filter aktif maupun tanpa filter.
3. Buka menu **Rekap Bulanan** dan uji filter tahun serta export Excel/PDF/Cetak Rekap.

### Catatan Mode Kiosk (Komputer Resepsionis)
- Klik tombol **Mode Kiosk** di pojok kanan atas halaman pengunjung, atau buka URL dengan parameter `?kiosk=1` (contoh: `https://script.google.com/.../exec?kiosk=1`).
- Formulir akan tampil layar penuh dan otomatis reset untuk pengunjung berikutnya 8 detik setelah pengiriman berhasil.
