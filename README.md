# GMDP AI Technical Support (DAMMM)

Aplikasi web **Customer Service / Technical Support AI** untuk **PT Global Media Data Prima (GMDP)** yang dibangun sebagai solusi diagnosis awal keluhan jaringan Wi-Fi dan internet pelanggan. Aplikasi ini berjalan ringan secara lokal menggunakan **Node.js + Express** sebagai proxy aman ke **OpenRouter**, tanpa database dan tanpa n8n.

---

## Deskripsi Proyek
Pelanggan ISP sering mengalami gangguan jaringan seperti sinyal Wi-Fi putus-putus, internet lambat saat jam sibuk, atau ping tinggi saat meeting dan gaming. **GMDP AI Technical Support (DAMMM)** membantu pelanggan mendapatkan diagnosis awal yang cepat, terstruktur, dan konsisten dalam Bahasa Indonesia sebelum diteruskan ke tim teknis lapangan.

Proyek ini merupakan hasil migrasi dan penyempurnaan dari workflow **n8n** sebelumnya yang sempat terkendala bug variabel `sessionId`, menjadi integrasi langsung ke **OpenRouter API** melalui backend proxy **Node.js + Express** yang lebih stabil, stateless, dan mudah dijalankan di server lokal.

## Fitur Utama
- **Multi-Turn Chat (Stateless):** AI mengingat konteks percakapan lanjutan selama sesi tab browser aktif (disimpan sementara di memori JS / `sessionStorage`, tanpa database).
- **Guardrail & Rekomendasi Terstruktur (Server-Side):** System Prompt resmi GMDP disisipkan di backend `server.js` sehingga tidak dapat dimanipulasi dari frontend. AI selalu memberikan jawaban dalam format **Analisis Masalah**, **Rekomendasi Solusi Teknis GMDP** (1 dari 3 solusi resmi), dan **Langkah Tindak Lanjut**.
- **Fallback Model Otomatis:** Mendukung pemilihan model OpenRouter (`deepseek/deepseek-chat:free`, `deepseek/deepseek-v4-flash:free`, `openrouter/free`, atau input manual) dengan fallback otomatis untuk menjaga ketersediaan layanan.
- **Tema Corporate Blue (Light & Dark Mode):** Satu tema resmi ISP (`#0F62FE`) dengan varian Light dan Dark yang nyaman dibaca serta responsif di desktop maupun mobile.
- **Quick Reply Chips:** Tiga tombol keluhan umum di awal chat untuk memulai percakapan dengan satu klik.
- **Copy & Reset Chat:** Salin per balasan AI atau salin seluruh percakapan dengan feedback `"Tersalin!"`, serta tombol Reset Chat untuk membersihkan sesi.
- **Settings Modal (Override Dosen):** Mendukung input API key OpenRouter opsional yang **hanya** disimpan di `sessionStorage` dan dikirim lewat header `x-custom-api-key`.
- **Login Sesi (Stateless):** Gate login ringan untuk pelanggan, teknisi GMDP, atau dosen penguji tanpa database (disimpan sementara di `sessionStorage` beserta tombol Logout).
- **Validasi Langsung OpenRouter:** Klik badge status **OpenRouter Terhubung** di header (atau tombol di Pengaturan) untuk memverifikasi autentikasi langsung ke `https://openrouter.ai/api/v1/auth/key` beserta latensi, tipe akun, dan sumber key.
- **Export Transkrip (`.md`):** Unduh seluruh riwayat diagnosis menjadi file Markdown rapi untuk laporan atau arsip teknisi.
- **Render Markdown Aman:** Menggunakan `marked.js` untuk format Markdown rapi dan `DOMPurify` untuk mencegah serangan XSS.

## Roadmap & Saran Pengembangan Ke Depan
1. **Rate Limiting & Proteksi Abuse:** Tambahkan `express-rate-limit` pada `/api/chat` jika aplikasi akan di-deploy publik agar kuota API key tetap aman.
2. **Knowledge Base / RAG Resmi GMDP:** Sambungkan dokumen SOP gangguan, area cakupan fiber, dan spesifikasi paket resmi GMDP agar jawaban semakin akurat.
3. **Eskalasi Tiket (WhatsApp / Telegram Webhook):** Tambahkan tombol *"Kirim ke Tim Teknis"* yang meneruskan ringkasan hasil diagnosis ke grup teknisi GMDP.
4. **Deployment HTTPS Publik:** Deploy ke Render / Railway / VPS dengan environment variable `OPENROUTER_API_KEY` terenkripsi.
5. **Riwayat & Autentikasi Nyata (Opsional):** Jika nanti skala produksi dibutuhkan, tambahkan backend database + JWT/OAuth untuk manajemen tiket pelanggan.

## Manfaat
- **Bagi Pelanggan:** Mendapatkan respons diagnosis awal 24/7 secara instan dan mudah dipahami.
- **Bagi Tim Teknis GMDP:** Mengurangi beban pertanyaan dasar berulang dan membantu mengumpulkan informasi diagnostik awal sebelum survei lapangan.
- **Bagi Pengembang / Evaluasi UAS:** Arsitektur bersih, aman untuk GitHub (tanpa API key ter-hardcode), dan mudah dijalankan di mesin lokal mana pun.

---

## Diagram Alur Sistem

```mermaid
flowchart TD
    U["Pelanggan / Pengguna (Browser)"] --> FE["Frontend (HTML + CSS + Vanilla JS)"]
    FE -->|"GET /api/health"| BE["Backend Proxy (Node.js + Express)"]
    FE -->|"POST /api/chat (messages, model, x-custom-api-key opsional)"| BE
    BE -->|"Sisipkan System Prompt Resmi GMDP + Validasi API Key"| OR["OpenRouter API (/api/v1/chat/completions)"]
    OR -->|"Fallback Array: Pilihan User -> v4-flash:free -> openrouter/free"| LLM["Model AI"]
    LLM -->|"Balasan Markdown"| OR
    OR --> BE
    BE -->|"JSON { reply, model }"| FE
    FE -->|"marked.js + DOMPurify (Anti-XSS)"| U
```

---

## Struktur Folder
```text
D:\gmdp-ai-support\
├── public/
│   ├── index.html      # Halaman aplikasi chat utama
│   ├── css/
│   │   └── style.css   # Tema corporate-blue (Light & Dark) + responsif
│   └── js/
│       └── app.js      # Logika chat, quick reply, copy, reset, modal, theme
├── server.js           # Express static server + POST /api/chat + GET /api/health
├── package.json        # Dependencies: express, dotenv, cors
├── .env.example        # Contoh konfigurasi environment
├── .gitignore          # Mengecualikan .env, node_modules/, dan log
├── SPEC.md             # Ringkasan spesifikasi proyek
└── README.md           # Dokumentasi UAS
```

---

## Cara Menjalankan di Server Lokal

### 1. Prasyarat
- **Node.js** versi 18 ke atas (sudah memiliki `fetch` bawaan).
- Akun & API Key dari [OpenRouter](https://openrouter.ai/).

### 2. Instalasi Dependensi
Buka terminal di folder proyek `D:\gmdp-ai-support`, lalu jalankan:
```bash
npm install
```

### 3. Konfigurasi `.env`
Salin file `.env.example` menjadi `.env`:
```bash
copy .env.example .env
```
Lalu isi `OPENROUTER_API_KEY` dengan API key Anda:
```env
OPENROUTER_API_KEY=sk-or-v1-xxxxxxxxxxxx
PORT=3000
```
> **Catatan:** Jika tidak ingin mengisi `.env`, pengguna/dosen tetap dapat memasukkan API key sementara langsung melalui tombol **Pengaturan (⚙)** di dalam aplikasi.

### 4. Jalankan Server
```bash
npm start
```
Buka browser dan akses:
```
http://localhost:3000
```

---

## Keamanan
- File `.env` sudah dikecualikan melalui `.gitignore` agar tidak pernah terunggah ke GitHub.
- Tidak ada API key yang di-hardcode di kode sumber.
- Endpoint `GET /api/health` hanya mengembalikan status boolean (`envKeyConfigured`), tidak pernah menampilkan isi key.
- API key override dari modal Pengaturan hanya disimpan di `sessionStorage` tab browser.

---

## Screenshot Aplikasi
> *(Ganti placeholder di bawah dengan screenshot hasil pengujian Anda)*

| Light Mode | Dark Mode |
| :---: | :---: |
| ![Light Mode](docs/screenshot-light.png) | ![Dark Mode](docs/screenshot-dark.png) |

| Settings Modal | Tampilan Mobile |
| :---: | :---: |
| ![Settings Modal](docs/screenshot-settings.png) | ![Mobile View](docs/screenshot-mobile.png) |

## Video Demo
> *(Tambahkan tautan video demo UAS di bawah ini)*

- **Tautan Video Demo:** `https://youtu.be/ISI_TAUTAN_VIDEO_DEMO`
