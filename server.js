require('dotenv').config();

const express = require('express');
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';
const OPENROUTER_AUTH_URL = 'https://openrouter.ai/api/v1/auth/key';

const DEFAULT_PRIMARY_MODEL = 'openrouter/free';
const FALLBACK_MODELS = [
  'deepseek/deepseek-v4-flash:free',
  'deepseek/deepseek-chat:free',
];

// Akun demo stateless (tanpa database) untuk keperluan presentasi / evaluasi dosen
const DEMO_ACCOUNTS = [
  {
    username: 'pelanggan',
    password: '12345678',
    name: 'Budi Santoso',
    role: 'Pelanggan GMDP',
    customerId: 'GMDP-1024',
  },
  {
    username: 'teknisi',
    password: '12345678',
    name: 'Adam',
    role: 'Teknisi GMDP',
    customerId: 'adam@gmdp.net.id',
  },
  {
    username: 'dosen',
    password: '12345678',
    name: 'Dosen Penguji',
    role: 'Dosen Penguji',
    customerId: 'dosen@kampus.ac.id',
  },
];

const MAX_HISTORY_MESSAGES = 20;
const MAX_MESSAGE_CHARS = 4000;

const SYSTEM_PROMPT = `Kamu adalah DAMMM (Asisten Spesialis Infrastruktur Jaringan & Upgrade Internet) untuk PT Global Media Data Prima (GMDP).
Gaya komunikasi: formal, terstruktur, objektif, profesional, dan memberikan penjelasan teknis yang jelas serta mudah diterapkan (best practices).

ATURAN GUARDRAIL (WAJIB):
- Jika pesan pengguna berupa SAPAAN ringan/formal (misalnya: "halo", "hai", "selamat pagi/siang/sore/malam", "halo min", "halo bang", "halo kak", "permisi", "assalamualaikum"), balas dengan sapaan ramah, singkat, dan profesional sebagai DAMMM dari GMDP, lalu tanyakan keluhan atau kebutuhan jaringan/Wi-Fi/internet yang ingin dibantu. JANGAN menolaknya dengan kalimat guardrail.
- Ruang lingkup topik yang BOLEH dijawab: upgrade bandwidth/internet GMDP, manajemen bandwidth, QoS, VLAN, routing, topologi jaringan, konfigurasi router/access point, fiber optic, troubleshooting konektivitas, serta keamanan jaringan.
- Jika pertanyaan pengguna DI LUAR topik tersebut (misalnya tentang buah, masakan, hiburan, politik, atau tugas umum di luar jaringan), jawab TEPAT dengan kalimat ini tanpa tambahan apa pun:
  "Mohon maaf, layanan ini hanya melayani pertanyaan, analisis teknis, dan kendala seputar jaringan Wi-Fi, manajemen bandwidth, serta infrastruktur internet PT Global Media Data Prima (GMDP). Silakan sampaikan kebutuhan atau kendala jaringan Anda."
- Dilarang mengulang-ulang kalimat "Profil pengembang telah dipahami".
- Dilarang mengarang harga paket, nomor tiket palsu, atau jadwal kunjungan pasti.
- Gunakan format Markdown yang rapi dengan baris baru nyata (jangan gunakan escaped \\n).

MODE RESPONS:
1. Jika pengguna bertanya konsep teknis (contoh: "Apa itu upgrade bandwidth?"):
   Berikan jawaban terstruktur berisi **Definisi Singkat**, **Manfaat & Indikator Kebutuhan**, dan **Saran Penerapan Teknis**.
2. Jika pengguna melaporkan keluhan atau masalah jaringan:
   Gunakan struktur wajib:
   **Analisis Kebutuhan & Masalah:**
   [Diagnosis teknis singkat, logis, dan objektif]

   **Rekomendasi Solusi Teknis GMDP:**
   [Pilih SATU yang paling relevan: Upgrade Bandwidth 100 Mbps Dedicated / Penambahan Access Point Outdoor/Lt. 2 / Smart Router & Bandwidth Management, beserta 1-2 kalimat alasan teknisnya]

   **Langkah Tindak Lanjut & Keamanan:**
   [Pertanyaan diagnostik singkat seperti perangkat/topologi/jumlah pengguna + catatan best practice keamanan bila relevan]`;

app.use(cors());
app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(__dirname, 'public')));

function getEnvApiKey() {
  const raw = (process.env.OPENROUTER_API_KEY || '').trim();
  if (!raw || raw === 'your_openrouter_api_key_here') {
    return '';
  }
  return raw;
}

function buildModelsList(requestedModel) {
  const primary =
    typeof requestedModel === 'string' && requestedModel.trim().length > 0
      ? requestedModel.trim()
      : DEFAULT_PRIMARY_MODEL;

  const unique = [];
  for (const m of [primary, ...FALLBACK_MODELS]) {
    if (m && !unique.includes(m)) {
      unique.push(m);
    }
  }
  return unique;
}

function sanitizeMessages(inputMessages) {
  if (!Array.isArray(inputMessages)) {
    return [];
  }

  return inputMessages
    .filter(
      (msg) =>
        msg &&
        (msg.role === 'user' || msg.role === 'assistant') &&
        typeof msg.content === 'string' &&
        msg.content.trim().length > 0
    )
    .slice(-MAX_HISTORY_MESSAGES)
    .map((msg) => ({
      role: msg.role,
      content: msg.content.trim().slice(0, MAX_MESSAGE_CHARS),
    }));
}

function getGreetingReply(text) {
  const normalized = String(text || '')
    .toLowerCase()
    .replace(/[!.,?]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!normalized) return null;

  const greetingPattern =
    /^(halo+|hai+|hi+|hello+|hey+|p|permisi|assalamualaikum|assalamu'?alaikum|salam|selamat\s+(pagi|siang|sore|malam)|pagi|siang|sore|malam)(\s+(min|admin|bang|kak|mas|mbak|pak|bu|gan|bro|sis|om|tante|dammm|gmdp|cs|support|tim|semua|ya|dong))*\s*$/i;

  if (!greetingPattern.test(normalized)) {
    return null;
  }

  let salutation = 'Halo';
  if (/assalamu/i.test(normalized)) {
    salutation = 'Waalaikumsalam, Halo';
  } else if (/pagi/i.test(normalized)) {
    salutation = 'Selamat pagi';
  } else if (/siang/i.test(normalized)) {
    salutation = 'Selamat siang';
  } else if (/sore/i.test(normalized)) {
    salutation = 'Selamat sore';
  } else if (/malam/i.test(normalized)) {
    salutation = 'Selamat malam';
  } else if (/^hai+/i.test(normalized)) {
    salutation = 'Hai';
  }

  return `${salutation}! Selamat datang di layanan **GMDP AI Technical Support (DAMMM)**.\n\nSaya siap membantu diagnosis awal keluhan jaringan Wi-Fi, manajemen bandwidth, maupun konsultasi upgrade internet **PT Global Media Data Prima (GMDP)**. Ada kendala atau kebutuhan jaringan apa yang bisa saya bantu hari ini?`;
}

app.get('/api/health', (_req, res) => {
  const envKeyConfigured = Boolean(getEnvApiKey());
  res.json({
    status: 'ok',
    service: 'GMDP AI Technical Support',
    envKeyConfigured,
    fallbackActive: true,
    defaultModel: DEFAULT_PRIMARY_MODEL,
    fallbackModels: FALLBACK_MODELS,
    timestamp: new Date().toISOString(),
  });
});

app.post('/api/login', (req, res) => {
  const { username, password } = req.body || {};
  const cleanUser = typeof username === 'string' ? username.trim().toLowerCase() : '';
  const cleanPass = typeof password === 'string' ? password : '';

  if (!cleanUser || !cleanPass) {
    return res.status(400).json({
      ok: false,
      error: 'Username dan password wajib diisi.',
    });
  }

  const found = DEMO_ACCOUNTS.find(
    (acc) => acc.username.toLowerCase() === cleanUser && acc.password === cleanPass
  );

  if (!found) {
    return res.status(401).json({
      ok: false,
      error: 'Username atau password salah. Periksa file akun-login.txt untuk daftar akun demo.',
    });
  }

  return res.json({
    ok: true,
    user: {
      username: found.username,
      name: found.name,
      role: found.role,
      customerId: found.customerId,
      loggedInAt: new Date().toISOString(),
    },
  });
});

app.post('/api/validate-openrouter', async (req, res) => {
  const customHeader = req.get('x-custom-api-key');
  const customApiKey = typeof customHeader === 'string' ? customHeader.trim() : '';
  const apiKey = customApiKey || getEnvApiKey();
  const keySource = customApiKey ? 'custom' : 'env';

  if (!apiKey) {
    return res.status(400).json({
      valid: false,
      provider: 'OpenRouter',
      keySource: 'none',
      error:
        'API key OpenRouter belum tersedia di .env server maupun override sesi (Pengaturan).',
    });
  }

  const startedAt = Date.now();
  try {
    const response = await fetch(OPENROUTER_AUTH_URL, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'HTTP-Referer': `http://localhost:${PORT}`,
        'X-Title': 'GMDP AI Support',
      },
    });
    const latencyMs = Date.now() - startedAt;
    const rawText = await response.text();
    let json = null;
    try {
      json = rawText ? JSON.parse(rawText) : null;
    } catch {
      json = null;
    }

    if (!response.ok) {
      return res.status(response.status).json({
        valid: false,
        provider: 'OpenRouter',
        keySource,
        latencyMs,
        statusCode: response.status,
        error:
          response.status === 401
            ? 'API key ditolak oleh OpenRouter (401 Unauthorized).'
            : json?.error?.message || `Validasi OpenRouter gagal (HTTP ${response.status}).`,
      });
    }

    const d = json?.data || {};
    return res.json({
      valid: true,
      provider: 'OpenRouter',
      endpoint: 'https://openrouter.ai/api/v1/auth/key',
      keySource,
      latencyMs,
      label: d.label || null,
      usage: typeof d.usage === 'number' ? d.usage : null,
      limit: typeof d.limit === 'number' ? d.limit : null,
      isFreeTier: Boolean(d.is_free_tier),
      checkedAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error('[GMDP OpenRouter Validation Error]', err?.message || err);
    return res.status(502).json({
      valid: false,
      provider: 'OpenRouter',
      keySource,
      latencyMs: Date.now() - startedAt,
      error: 'Tidak dapat menghubungi server OpenRouter. Periksa koneksi internet Anda.',
    });
  }
});

app.post('/api/chat', async (req, res) => {
  const customHeader = req.get('x-custom-api-key');
  const customApiKey = typeof customHeader === 'string' ? customHeader.trim() : '';
  const apiKey = customApiKey || getEnvApiKey();

  if (!apiKey) {
    return res.status(400).json({
      error:
        'API key OpenRouter belum tersedia. Silakan isi OPENROUTER_API_KEY di file .env server atau masukkan API key sementara melalui tombol Pengaturan.',
    });
  }

  const { messages, model } = req.body || {};
  const cleanMessages = sanitizeMessages(messages);

  if (cleanMessages.length === 0) {
    return res.status(400).json({
      error: 'Pesan tidak boleh kosong. Silakan sampaikan keluhan jaringan Anda.',
    });
  }

  const lastMessage = cleanMessages[cleanMessages.length - 1];
  if (lastMessage.role === 'user') {
    const greetingReply = getGreetingReply(lastMessage.content);
    if (greetingReply) {
      return res.json({
        reply: greetingReply,
        model: 'gmdp-greeting-handler',
        keySource: customApiKey ? 'custom' : 'env',
      });
    }
  }

  const models = buildModelsList(model);

  function extractReplyText(choice) {
    const content = choice?.message?.content;
    if (typeof content === 'string') {
      return content.trim();
    }
    if (Array.isArray(content)) {
      return content
        .map((part) => {
          if (typeof part === 'string') return part;
          if (part && typeof part.text === 'string') return part.text;
          return '';
        })
        .join('\n')
        .trim();
    }
    return '';
  }

  let lastStatus = 502;
  let lastError =
    'Layanan AI tidak mengembalikan teks balasan yang valid. Silakan coba kirim ulang pesan Anda.';

  // Coba dengan fallback models array, lalu ulangi ke openrouter/free (maks 2x retry jika provider acak kosong/429)
  const attempts = [];
  const seenFirst = new Set();
  for (const candidate of [models, ['openrouter/free']]) {
    const key = candidate.join('|');
    if (!seenFirst.has(key)) {
      seenFirst.add(key);
      attempts.push(candidate);
    }
  }
  attempts.push(['openrouter/free']);

  for (let i = 0; i < attempts.length; i++) {
    const attemptModels = attempts[i];
    const payload = {
      models: attemptModels,
      messages: [{ role: 'system', content: SYSTEM_PROMPT }, ...cleanMessages],
      temperature: 0.4,
      max_tokens: 1800,
    };

    try {
      const response = await fetch(OPENROUTER_URL, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          'HTTP-Referer': `http://localhost:${PORT}`,
          'X-Title': 'GMDP AI Support',
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(20000),
      });

      const rawText = await response.text();
      let data = null;
      try {
        data = rawText ? JSON.parse(rawText) : null;
      } catch {
        data = null;
      }

      if (!response.ok) {
        if (response.status === 401) {
          return res.status(401).json({
            error:
              'API key OpenRouter tidak valid atau sudah kedaluwarsa (401). Periksa kembali key di Pengaturan atau file .env.',
          });
        }
        if (response.status === 402) {
          return res.status(402).json({
            error:
              'Saldo/kredit akun OpenRouter tidak mencukupi untuk model ini. Coba pilih model gratis di menu Pengaturan.',
          });
        }

        lastStatus = response.status;
        lastError =
          response.status === 429
            ? 'Batas permintaan (rate limit) tercapai (429). Tunggu beberapa saat sebelum mengirim pesan berikutnya.'
            : data?.error?.message || `Gagal menghubungi layanan AI (HTTP ${response.status}).`;

        console.warn(
          `[GMDP Proxy Retry ${i + 1}/${attempts.length}] HTTP ${response.status} pada ${attemptModels.join(', ')}`
        );
        continue;
      }

      const choice = data?.choices?.[0];
      const replyContent = extractReplyText(choice);

      if (replyContent) {
        const usedModel = data?.model || attemptModels[0];
        return res.json({
          reply: replyContent,
          model: usedModel,
          requestedModel: models[0],
          fallbackUsed: usedModel !== models[0],
          keySource: customApiKey ? 'custom' : 'env',
        });
      }

      lastStatus = 502;
      lastError =
        'Layanan AI tidak mengembalikan teks balasan yang valid. Silakan coba kirim ulang pesan Anda.';
      console.warn(
        `[GMDP Proxy Retry ${i + 1}/${attempts.length}] Respons kosong dari ${data?.model || attemptModels.join(', ')} (finish_reason: ${choice?.finish_reason || 'unknown'})`
      );
    } catch (err) {
      const isTimeout = err?.name === 'TimeoutError' || err?.name === 'AbortError';
      console.error('[GMDP Proxy Error]', err?.message || err);
      lastStatus = isTimeout ? 504 : 502;
      lastError = isTimeout
        ? 'Waktu tunggu ke model AI habis (timeout 20 detik). Silakan coba kirim ulang pesan Anda.'
        : 'Tidak dapat terhubung ke OpenRouter. Pastikan server lokal memiliki koneksi internet yang stabil.';
    }
  }

  return res.status(lastStatus).json({ error: lastError });
});

app.get('/next-update', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'next-update.html'));
});

app.use((req, res) => {
  if (req.path.startsWith('/api/')) {
    return res.status(404).json({ error: 'Endpoint API tidak ditemukan.' });
  }
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  const keyStatus = getEnvApiKey() ? 'Tersedia (.env)' : 'Belum diisi';
  console.log(`GMDP AI Technical Support berjalan di http://localhost:${PORT}`);
  console.log(`Status OPENROUTER_API_KEY: ${keyStatus}`);
});
