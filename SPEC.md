# SPEC.md — GMDP AI Technical Support

## 1. Tujuan Proyek
Membangun aplikasi web **Customer Service / Technical Support AI** untuk **PT Global Media Data Prima (GMDP)** yang bersih, ringan, aman, dan siap dijalankan di server lokal tanpa database dan tanpa n8n.

## 2. Batasan Arsitektur
- **Stateless (Tanpa Database):** Tidak menggunakan SQL/NoSQL. Riwayat percakapan hanya disimpan sementara di memori JavaScript dan `sessionStorage`.
- **Tanpa n8n:** Seluruh orkestrasi prompt dilakukan langsung oleh backend Express ke API OpenRouter.
- **Tanpa Framework Frontend Berat:** Menggunakan HTML5, CSS3 (CSS Custom Properties), dan Vanilla JavaScript.
- **Render Aman:** Menggunakan CDN `marked.js` untuk Markdown dan `DOMPurify` untuk sanitasi HTML (anti-XSS).

## 3. Struktur Folder
```text
D:\gmdp-ai-support\
├── public/
│   ├── index.html          # Aplikasi chat utama
│   ├── css/
│   │   └── style.css       # Tema tunggal corporate-blue (Light & Dark)
│   └── js/
│       └── app.js          # Logika chat, quick reply, copy, reset, modal settings, theme toggle
├── server.js               # Express static server + POST /api/chat + GET /api/health
├── package.json            # Dependencies: express, dotenv, cors
├── .env.example            # Template konfigurasi environment
├── .gitignore              # Mengecualikan .env, node_modules/, dan log
├── SPEC.md                 # Ringkasan spesifikasi proyek
└── README.md               # Dokumentasi lengkap & panduan menjalankan lokal
```

## 4. Kontrak API Backend
| Endpoint | Method | Fungsi |
| :--- | :--- | :--- |
| `/api/health` | `GET` | Mengembalikan status server, ketersediaan `OPENROUTER_API_KEY` (boolean, tanpa membocorkan isi key), status fallback, dan daftar model. |
| `/api/chat` | `POST` | Menerima `{ messages, model }`, menyisipkan **System Prompt resmi GMDP** di sisi server, meneruskan request ke OpenRouter dengan fallback model, dan mengembalikan `{ reply, model, keySource }`. |

### Prioritas API Key & Keamanan
1. Header `x-custom-api-key` (jika diisi pengguna melalui Settings Modal).
2. Variabel environment `OPENROUTER_API_KEY` di file `.env`.
3. Jika keduanya kosong, server mengembalikan HTTP `400` dengan pesan ramah Bahasa Indonesia.
4. API key opsional pengguna **hanya** disimpan di `sessionStorage`, tidak pernah di `localStorage`.

### Mekanisme Fallback Model OpenRouter
Urutan array `models` (duplikat dihapus otomatis):
1. Model pilihan pengguna (default: `deepseek/deepseek-chat:free`)
2. `deepseek/deepseek-v4-flash:free`
3. `openrouter/free`

Parameter inferensi: `temperature: 0.4`, `max_tokens: 700`.

## 5. Tema Visual (`corporate-blue`)
- Warna utama: `#0F62FE` (hover `#0353E9`).
- Varian **Light Mode** (slate/putih bersih) dan **Dark Mode** (`[data-mode="dark"]`).
- Preferensi `light`/`dark` disimpan di `localStorage`.

## 6. Guardrail & Logika Solusi AI
System Prompt resmi disisipkan di sisi server pada indeks pertama `messages`:
- Pertanyaan di luar topik Wi-Fi/internet GMDP dijawab tepat dengan kalimat penolakan standar.
- Untuk keluhan teknis, AI memilih **tepat satu** solusi dari:
  1. `Upgrade Bandwidth 100 Mbps Dedicated`
  2. `Penambahan Access Point Outdoor/Lt. 2`
  3. `Smart Router & Bandwidth Management`
- Struktur wajib: **Analisis Masalah**, **Rekomendasi Solusi Teknis GMDP**, dan **Langkah Tindak Lanjut**.
