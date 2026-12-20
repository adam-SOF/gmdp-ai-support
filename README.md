# GMDP AI Technical Support (DAMMM)

Aplikasi web **Customer Service / Technical Support AI** untuk **PT Global Media Data Prima (GMDP)** yang dibangun sebagai solusi diagnosis awal keluhan jaringan Wi-Fi dan internet pelanggan. Aplikasi ini berjalan ringan secara lokal menggunakan **Node.js + Express** sebagai proxy aman ke **OpenRouter API**, **tanpa database** (stateless) dan **tanpa n8n**.

---

## Deskripsi Proyek
Pelanggan ISP sering mengalami gangguan jaringan seperti sinyal Wi-Fi putus-putus, internet lambat saat jam sibuk, atau ping tinggi saat meeting dan gaming. **GMDP AI Technical Support (DAMMM)** membantu pelanggan mendapatkan diagnosis awal yang cepat, terstruktur, dan konsisten dalam Bahasa Indonesia sebelum diteruskan ke tim teknis lapangan.

Proyek ini merupakan hasil migrasi dan penyempurnaan dari workflow **n8n** sebelumnya yang sempat terkendala bug variabel `sessionId`, menjadi integrasi langsung ke **OpenRouter API** melalui backend proxy **Node.js + Express** yang lebih stabil, stateless, dan mudah dijalankan di server lokal.

---

## Fitur Utama
- **Multi-Turn Chat (Stateless):** AI mengingat konteks percakapan lanjutan selama sesi tab browser aktif (disimpan sementara di memori JS / `sessionStorage`, tanpa database).
- **Guardrail & Rekomendasi Terstruktur (Server-Side):** System Prompt resmi **DAMMM** disisipkan di backend `server.js` sehingga tidak dapat dimanipulasi dari frontend. Pertanyaan di luar topik jaringan/internet ditolak tegas dengan kalimat guardrail standar.
- **Handler Sapaan Cepat:** Sapaan Bahasa Indonesia (`halo`, `hai`, `selamat pagi/siang/sore/malam`, `halo min`, `halo bang`, `halo kak`, `permisi`, `assalamualaikum`) dibalas ramah & profesional tanpa membuang kuota OpenRouter.
- **Fallback Model & Retry Otomatis:** Default menggunakan **`openrouter/free`** dengan `max_tokens: 1800`, timeout aman `20 detik`, serta retry otomatis saat ada provider gratis yang kosong/error. Model aktual yang menjawab ditampilkan jelas di bawah balasan AI (lengkap dengan label `fallback:` bila dialihkan).
- **Validasi Langsung OpenRouter:** Klik badge **`OpenRouter Terhubung`** di header (atau tombol di **Pengaturan**) untuk memverifikasi autentikasi langsung ke `https://openrouter.ai/api/v1/auth/key` beserta sumber key, tier akun, dan latensi (`ms`).
- **Login Demo (Stateless) & Auto-Logout 10 Menit:** Gate login diverifikasi lewat `POST /api/login` tanpa database (daftar akun tersedia di [akun-login.txt](akun-login.txt), password semua akun demo: `12345678`). Jika tidak ada aktivitas selama **10 menit**, sesi otomatis keluar.
- **Logo Resmi GMDP & Tema Corporate Blue (Light & Dark Mode):** Palet resmi ISP (`#0F62FE`) dengan varian Light dan Dark yang responsif di desktop maupun mobile. Preferensi tema disimpan di `localStorage`.
- **Quick Reply Chips Selalu Tampil:** Tiga tombol pertanyaan cepat tetap tersedia di atas toolbar untuk memudahkan demo dan pengujian:
  - `Apa itu upgrade bandwidth?`
  - `WiFi Lt. 2 sering putus-putus saat jam sibuk`
  - `Jelaskan apa itu buah`
- **Copy, Export `.md`, & Reset Chat:** Salin per balasan AI atau seluruh chat (`"Tersalin!"`), unduh transkrip menjadi file Markdown (`.md`), serta tombol Reset Chat untuk membersihkan sesi.
- **Settings Modal (BYOK / Override Dosen):** Mendukung pemilihan model OpenRouter (atau input manual) serta API key opsional yang **hanya** disimpan di `sessionStorage` dan dikirim lewat header `x-custom-api-key`.
- **Preview Roadmap (`/next-update`):** Halaman interaktif rencana pengembangan fitur ke depan di `http://localhost:3000/next-update`.
- **Render Markdown Aman:** Menggunakan `marked.js` untuk format Markdown rapi dan `DOMPurify` untuk mencegah serangan XSS.

---

## Manfaat
- **Bagi Pelanggan:** Mendapatkan respons diagnosis awal 24/7 secara instan, ramah, dan terstruktur.
- **Bagi Tim Teknis GMDP:** Mengurangi beban pertanyaan dasar berulang dan membantu mengumpulkan informasi diagnostik awal sebelum survei lapangan.
- **Bagi Pengembang / Evaluasi UAS:** Arsitektur bersih, aman untuk GitHub (tanpa API key ter-hardcode), tanpa database, dan mudah dijalankan di komputer lokal mana pun.

---

## Diagram Alur Sistem (Workflow)

```mermaid
flowchart TD
    U["Pelanggan / Dosen (Browser)"] --> LG["Login Demo Stateless (POST /api/login)"]
    LG --> FE["Frontend (HTML + CSS + Vanilla JS)"]
    FE -->|"GET /api/health"| BE["Backend Proxy (Node.js + Express)"]
    FE -->|"POST /api/validate-openrouter"| ORAuth["OpenRouter Auth (/api/v1/auth/key)"]
    FE -->|"POST /api/chat (messages, model, x-custom-api-key opsional)"| BE
    BE --> GR{"Cek Sapaan Murni?"}
    GR -->|"Ya"| GRRep["Balas Sapaan DAMMM Instan"]
    GR -->|"Tidak"| OR["OpenRouter API (/api/v1/chat/completions)"]
    OR -->|"System Prompt DAMMM + Fallback openrouter/free + Retry"| LLM["Model AI Gratis"]
    LLM -->|"Balasan Markdown"| OR
    OR --> BE
    GRRep --> FE
    BE -->|"JSON { reply, model, fallbackUsed }"| FE
    FE -->|"marked.js + DOMPurify (Anti-XSS)"| U
```

---

## Struktur Folder
```text
D:\gmdp-ai-support\
├── public/
│   ├── assets/
│   │   └── gmdp-logo.png      # Logo resmi GMDP
│   ├── css/
│   │   └── style.css          # Tema tunggal corporate-blue (Light & Dark)
│   ├── js/
│   │   └── app.js             # Logika chat, login, auto-logout, validasi, export, modal
│   ├── index.html             # Halaman aplikasi chat utama
│   └── next-update.html       # Halaman preview roadmap (/next-update)
├── screenshot-fitur&demo/     # Screenshot hasil pengujian & video demo.mp4
├── server.js                  # Express static server + /api/health + /api/login + /api/validate-openrouter + /api/chat
├── package.json               # Dependencies: express, dotenv, cors
├── akun-login.txt             # Daftar akun demo stateless untuk evaluasi dosen
├── .env.example               # Template konfigurasi environment
├── .gitignore                 # Mengecualikan .env, node_modules/, dan log
├── SPEC.md                    # Ringkasan spesifikasi proyek
└── README.md                  # Dokumentasi UAS lengkap
```

---

## Cara Menjalankan di Server Lokal

### 1. Prasyarat
- **Node.js** versi 18 ke atas (sudah memiliki `fetch` bawaan).
- Akun & API Key dari [OpenRouter](https://openrouter.ai/).

### 2. Instalasi Dependensi
```cmd
cd /d D:\gmdp-ai-support
npm install
```

### 3. Konfigurasi `.env`
Salin `.env.example` menjadi `.env`, lalu isi `OPENROUTER_API_KEY`:
```cmd
copy .env.example .env
```
```env
OPENROUTER_API_KEY=sk-or-v1-xxxxxxxxxxxx
PORT=3000
```
> **Catatan:** Jika tidak ingin mengisi `.env`, pengguna/dosen tetap dapat memasukkan API key sementara langsung melalui tombol **Pengaturan (⚙)** di dalam aplikasi.

### 4. Jalankan Server
- **Lewat CMD:**
  ```cmd
  cd /d D:\gmdp-ai-support
  node server.js
  ```
- **Lewat PowerShell** (jika `npm.ps1` diblokir Execution Policy):
  ```powershell
  cd D:\gmdp-ai-support
  node server.js
  ```
Buka browser:
- Aplikasi utama: **http://localhost:3000**
- Preview roadmap: **http://localhost:3000/next-update**

### 5. Akun Demo Login
Lihat [akun-login.txt](akun-login.txt) (semua password: **`12345678`**):
| Username | Password | Peran |
| :--- | :--- | :--- |
| `pelanggan` | `12345678` | Pelanggan GMDP |
| `teknisi` | `12345678` | Teknisi GMDP |
| `dosen` | `12345678` | Dosen Penguji |

---

## Keamanan
- File `.env` dan `node_modules/` dikecualikan melalui `.gitignore` agar tidak pernah terunggah ke GitHub.
- Tidak ada API key yang di-hardcode di kode sumber.
- Endpoint `GET /api/health` hanya mengembalikan status boolean (`envKeyConfigured`), tidak pernah membocorkan isi key.
- API key override dari modal Pengaturan hanya disimpan di `sessionStorage` tab browser.

---

## Screenshot Aplikasi

| Login (Stateless) | Light Mode |
| :---: | :---: |
| ![Login](screenshot-fitur%26demo/login.png) | ![Light Mode](screenshot-fitur%26demo/light-mode.png) |

| Dark Mode | Validasi Sapaan |
| :---: | :---: |
| ![Dark Mode](screenshot-fitur%26demo/dark-mode.png) | ![Sapaan](screenshot-fitur%26demo/sapaan.png) |

| Quick Chat — Konsep Teknis | Quick Chat — Keluhan Jaringan |
| :---: | :---: |
| ![Quick Chat](screenshot-fitur%26demo/quick-chat.png) | ![Quick Chat 1](screenshot-fitur%26demo/quick-chat1.png) |

| Guardrail Off-Topic | Validasi Langsung OpenRouter |
| :---: | :---: |
| ![Off-Topic](screenshot-fitur%26demo/OOT.png) | ![Validasi OpenRouter](screenshot-fitur%26demo/validasi-open-router.png) |

| Settings / BYOK (Override Dosen) | Preview Next Update (`/next-update`) |
| :---: | :---: |
| ![Settings BYOK](screenshot-fitur%26demo/setting-open-router%28BYOK%29.png) | ![Preview Next Update](screenshot-fitur%26demo/preview-next-update.png) |

---

## Video Demo
- **Link Video Demo (Google Drive):** [Tonton / Unduh Video Demo di Google Drive](https://drive.google.com/drive/folders/1Ra8LIlWpHQBGhwLm8lNy2BlamcjWWMJw?usp=sharing)
- **File Video Demo di Repo:** [demo.mp4](screenshot-fitur%26demo/demo.mp4)

---

## Roadmap Pengembangan (Ringkasan)
Lihat pratinjau lengkap & interaktif di **`/next-update`** ([public/next-update.html](public/next-update.html)):
1. **v1.1:** Rate limiting (`express-rate-limit`) & Export Laporan PDF siap cetak.
2. **v1.5:** Eskalasi tiket ke WhatsApp/Telegram NOC & Knowledge Base (RAG) SOP resmi GMDP.
3. **v2.0:** Deployment HTTPS publik (Render/Railway/VPS) & Dashboard tiket dengan database + JWT/bcrypt.
