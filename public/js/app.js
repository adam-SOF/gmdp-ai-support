(() => {
  'use strict';

  const MAX_SESSION_MESSAGES = 20;
  const SESSION_IDLE_TIMEOUT_MS = 10 * 60 * 1000; // 10 menit tidak ada aktivitas
  const DEFAULT_MODEL = 'deepseek/deepseek-v4.1-flash-1214:free';
  const PRESET_MODELS = [
    'deepseek/deepseek-v4.1-flash-1214:free',
    'deepseek/deepseek-chat:free',
    'deepseek/deepseek-v4-flash:free',
    'openrouter/free',
  ];

  // Storage keys:
  // - localStorage: HANYA preferensi light/dark
  // - sessionStorage: login sesi, aktivitas terakhir, riwayat chat, model aktif, dan API key opsional sementara
  const THEME_STORAGE_KEY = 'gmdp_theme_mode';
  const USER_SESSION_KEY = 'gmdp_user_session';
  const LAST_ACTIVITY_KEY = 'gmdp_last_activity';
  const CHAT_SESSION_KEY = 'gmdp_chat_history';
  const MODEL_SESSION_KEY = 'gmdp_selected_model';
  const CUSTOM_API_KEY_SESSION = 'gmdp_custom_api_key';

  // DOM References
  const htmlEl = document.documentElement;
  const loginOverlay = document.getElementById('loginOverlay');
  const loginForm = document.getElementById('loginForm');
  const loginUsernameInput = document.getElementById('loginUsername');
  const loginPasswordInput = document.getElementById('loginPassword');
  const toggleLoginPassBtn = document.getElementById('toggleLoginPassBtn');
  const loginErrorMsg = document.getElementById('loginErrorMsg');
  const loginSubmitBtn = document.getElementById('loginSubmitBtn');
  const userPill = document.getElementById('userPill');
  const userPillText = document.getElementById('userPillText');
  const logoutBtn = document.getElementById('logoutBtn');

  const openrouterValidateBtn = document.getElementById('openrouterValidateBtn');
  const statusText = document.getElementById('statusText');
  const messageCounter = document.getElementById('messageCounter');
  const themeToggleBtn = document.getElementById('themeToggleBtn');
  const settingsBtn = document.getElementById('settingsBtn');
  const chatMain = document.getElementById('chatMain');
  const welcomeCard = document.getElementById('welcomeCard');
  const quickReplies = document.getElementById('quickReplies');
  const messagesList = document.getElementById('messagesList');
  const typingIndicator = document.getElementById('typingIndicator');
  const copyAllBtn = document.getElementById('copyAllBtn');
  const exportChatBtn = document.getElementById('exportChatBtn');
  const resetChatBtn = document.getElementById('resetChatBtn');
  const activeModelTag = document.getElementById('activeModelTag');
  const chatForm = document.getElementById('chatForm');
  const messageInput = document.getElementById('messageInput');
  const sendBtn = document.getElementById('sendBtn');

  // Settings Modal References
  const settingsModal = document.getElementById('settingsModal');
  const closeModalBtn = document.getElementById('closeModalBtn');
  const cancelSettingsBtn = document.getElementById('cancelSettingsBtn');
  const saveSettingsBtn = document.getElementById('saveSettingsBtn');
  const clearCustomKeyBtn = document.getElementById('clearCustomKeyBtn');
  const modalValidateBtn = document.getElementById('modalValidateBtn');
  const modelSelect = document.getElementById('modelSelect');
  const customModelGroup = document.getElementById('customModelGroup');
  const customModelInput = document.getElementById('customModelInput');
  const customApiKeyInput = document.getElementById('customApiKeyInput');
  const toggleKeyVisibilityBtn = document.getElementById('toggleKeyVisibilityBtn');
  const envInfoBox = document.getElementById('envInfoBox');

  // Validation Modal References
  const validationModal = document.getElementById('validationModal');
  const closeValidationModalBtn = document.getElementById('closeValidationModalBtn');
  const recheckValidationBtn = document.getElementById('recheckValidationBtn');
  const okValidationBtn = document.getElementById('okValidationBtn');
  const validationResultBody = document.getElementById('validationResultBody');

  const toastEl = document.getElementById('toast');

  // State
  let currentUser = null;
  let chatHistory = [];
  let isSending = false;
  let isValidating = false;
  let selectedModel = DEFAULT_MODEL;
  let customApiKey = '';
  let serverHealth = {
    online: false,
    envKeyConfigured: false,
    fallbackActive: true,
  };
  let toastTimer = null;
  let lastActivityWriteAt = 0;
  let idleCheckTimer = null;

  /* ---------------- Utilities ---------------- */

  function formatTime(dateValue) {
    try {
      const d = dateValue ? new Date(dateValue) : new Date();
      return d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    } catch {
      return '';
    }
  }

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showToast(message) {
    toastEl.textContent = message;
    toastEl.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.add('hidden');
    }, 2400);
  }

  function scrollToBottom() {
    requestAnimationFrame(() => {
      chatMain.scrollTop = chatMain.scrollHeight;
    });
  }

  function autoResizeInput() {
    messageInput.style.height = 'auto';
    messageInput.style.height = `${Math.min(messageInput.scrollHeight, 140)}px`;
  }

  function safeRenderMarkdown(text) {
    if (typeof window.marked !== 'undefined' && typeof window.DOMPurify !== 'undefined') {
      const html = window.marked.parse(text, { breaks: true, gfm: true });
      return window.DOMPurify.sanitize(html, { USE_PROFILES: { html: true } });
    }
    return escapeHtml(text).replace(/\n/g, '<br>');
  }

  async function copyTextToClipboard(text) {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return;
    }
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.select();
    document.execCommand('copy');
    document.body.removeChild(textarea);
  }

  /* ---------------- Theme ---------------- */

  function applyTheme(mode) {
    const validMode = mode === 'dark' ? 'dark' : 'light';
    htmlEl.setAttribute('data-mode', validMode);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, validMode);
    } catch {
      // Abaikan
    }
  }

  function loadInitialTheme() {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'dark' || saved === 'light') {
        applyTheme(saved);
        return;
      }
    } catch {
      // Abaikan
    }
    applyTheme('light');
  }

  /* ---------------- Login / Logout (Stateless sessionStorage) ---------------- */

  function saveUserSession() {
    try {
      if (currentUser) {
        sessionStorage.setItem(USER_SESSION_KEY, JSON.stringify(currentUser));
      } else {
        sessionStorage.removeItem(USER_SESSION_KEY);
        sessionStorage.removeItem(LAST_ACTIVITY_KEY);
      }
    } catch {
      // Abaikan
    }
  }

  function recordUserActivity({ force = false } = {}) {
    if (!currentUser) return;
    const now = Date.now();
    if (!force && now - lastActivityWriteAt < 5000) return;
    lastActivityWriteAt = now;
    try {
      sessionStorage.setItem(LAST_ACTIVITY_KEY, String(now));
    } catch {
      // Abaikan
    }
  }

  function isSessionExpired() {
    try {
      const raw = sessionStorage.getItem(LAST_ACTIVITY_KEY);
      if (!raw) return false;
      const last = Number(raw);
      if (!Number.isFinite(last) || last <= 0) return false;
      return Date.now() - last >= SESSION_IDLE_TIMEOUT_MS;
    } catch {
      return false;
    }
  }

  function forceAutoLogout(reasonMessage) {
    if (!currentUser) return;
    currentUser = null;
    saveUserSession();
    stopIdleWatcher();
    closeSettingsModal();
    closeValidationModal();
    syncAuthUI();
    loginErrorMsg.textContent =
      reasonMessage || 'Sesi Anda telah berakhir karena tidak ada aktivitas selama 10 menit.';
    loginErrorMsg.classList.remove('hidden');
    showToast('Sesi otomatis berakhir (10 menit tidak aktif).');
  }

  function startIdleWatcher() {
    stopIdleWatcher();
    recordUserActivity({ force: true });
    idleCheckTimer = setInterval(() => {
      if (currentUser && isSessionExpired()) {
        forceAutoLogout();
      }
    }, 15000);
  }

  function stopIdleWatcher() {
    if (idleCheckTimer) {
      clearInterval(idleCheckTimer);
      idleCheckTimer = null;
    }
  }

  function loadUserSession() {
    try {
      const raw = sessionStorage.getItem(USER_SESSION_KEY);
      if (!raw) return null;
      if (isSessionExpired()) {
        sessionStorage.removeItem(USER_SESSION_KEY);
        sessionStorage.removeItem(LAST_ACTIVITY_KEY);
        return null;
      }
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.name === 'string' && parsed.name.trim()) {
        return {
          name: parsed.name.trim(),
          role: typeof parsed.role === 'string' ? parsed.role : 'Pelanggan',
          customerId: typeof parsed.customerId === 'string' ? parsed.customerId.trim() : '',
          loggedInAt: parsed.loggedInAt || new Date().toISOString(),
        };
      }
    } catch {
      return null;
    }
    return null;
  }

  function syncAuthUI() {
    if (currentUser) {
      loginOverlay.classList.add('hidden');
      userPill.classList.remove('hidden');
      const shortRole = currentUser.role === 'Teknisi GMDP' ? 'Teknisi' : currentUser.role;
      userPillText.textContent = `${currentUser.name} · ${shortRole}`;
      userPill.title = currentUser.customerId
        ? `${currentUser.name} (${currentUser.role}) — ID: ${currentUser.customerId}`
        : `${currentUser.name} (${currentUser.role})`;
    } else {
      loginOverlay.classList.remove('hidden');
      userPill.classList.add('hidden');
      loginErrorMsg.classList.add('hidden');
      setTimeout(() => loginUsernameInput.focus(), 50);
    }
  }

  /* ---------------- Session Persistence ---------------- */

  function saveSessionState() {
    try {
      sessionStorage.setItem(CHAT_SESSION_KEY, JSON.stringify(chatHistory));
      sessionStorage.setItem(MODEL_SESSION_KEY, selectedModel);
      if (customApiKey) {
        sessionStorage.setItem(CUSTOM_API_KEY_SESSION, customApiKey);
      } else {
        sessionStorage.removeItem(CUSTOM_API_KEY_SESSION);
      }
    } catch {
      // Abaikan
    }
  }

  function loadSessionState() {
    try {
      const savedModel = sessionStorage.getItem(MODEL_SESSION_KEY);
      if (savedModel && savedModel.trim()) {
        selectedModel = savedModel.trim();
      }
      const savedKey = sessionStorage.getItem(CUSTOM_API_KEY_SESSION);
      if (savedKey) {
        customApiKey = savedKey;
      }
      const savedChat = sessionStorage.getItem(CHAT_SESSION_KEY);
      if (savedChat) {
        const parsed = JSON.parse(savedChat);
        if (Array.isArray(parsed)) {
          chatHistory = parsed.filter(
            (m) =>
              m &&
              (m.role === 'user' || m.role === 'assistant') &&
              typeof m.content === 'string'
          );
        }
      }
    } catch {
      chatHistory = [];
    }
  }

  /* ---------------- UI Updates ---------------- */

  function updateCounterAndControls() {
    const count = chatHistory.length;
    messageCounter.textContent = `${count}/${MAX_SESSION_MESSAGES} pesan`;

    const hasMessages = count > 0;
    copyAllBtn.disabled = !hasMessages;
    exportChatBtn.disabled = !hasMessages;
    resetChatBtn.disabled = !hasMessages && messagesList.children.length === 0;
    welcomeCard.classList.toggle('hidden', hasMessages || messagesList.children.length > 0);
    activeModelTag.textContent = selectedModel;

    const keyTag = customApiKey ? ' (Override Key)' : '';
    activeModelTag.title = `Model aktif: ${selectedModel}${keyTag}`;
  }

  function setBusyState(busy) {
    isSending = busy;
    sendBtn.disabled = busy;
    messageInput.disabled = busy;
    typingIndicator.classList.toggle('hidden', !busy);

    const chips = quickReplies.querySelectorAll('.chip-btn');
    chips.forEach((chip) => {
      chip.disabled = busy;
    });

    if (busy) {
      scrollToBottom();
    }
  }

  function updateStatusBadge() {
    openrouterValidateBtn.classList.remove('is-online', 'is-warn', 'is-offline');

    if (!serverHealth.online) {
      openrouterValidateBtn.classList.add('is-offline');
      statusText.textContent = 'Offline';
      envInfoBox.innerHTML =
        'Status <code>.env</code> server: <strong>Server lokal tidak terhubung</strong>.';
      return;
    }

    if (serverHealth.envKeyConfigured || customApiKey) {
      openrouterValidateBtn.classList.add('is-online');
      statusText.textContent = 'OpenRouter Terhubung';
    } else {
      openrouterValidateBtn.classList.add('is-warn');
      statusText.textContent = 'Key Belum Diisi';
    }

    const envStatusText = serverHealth.envKeyConfigured
      ? '<strong style="color: var(--status-ok-text);">Tersedia</strong>'
      : '<strong style="color: var(--status-warn-text);">Belum diisi</strong>';
    const overrideNote = customApiKey
      ? ' · <em>Override key sesi aktif</em>'
      : '';
    envInfoBox.innerHTML = `Status <code>.env</code> server: ${envStatusText}${overrideNote}`;
  }

  /* ---------------- OpenRouter Validation ---------------- */

  function openValidationModal() {
    validationModal.classList.remove('hidden');
  }

  function closeValidationModal() {
    validationModal.classList.add('hidden');
  }

  async function runOpenRouterValidation() {
    if (isValidating) return;
    isValidating = true;
    openrouterValidateBtn.disabled = true;
    recheckValidationBtn.disabled = true;

    openValidationModal();
    validationResultBody.innerHTML =
      '<p class="form-help">Menghubungi <code>https://openrouter.ai/api/v1/auth/key</code> untuk memvalidasi koneksi...</p>';

    try {
      const headers = {};
      if (customApiKey) {
        headers['x-custom-api-key'] = customApiKey;
      }

      const res = await fetch('/api/validate-openrouter', {
        method: 'POST',
        headers,
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok || !data.valid) {
        validationResultBody.innerHTML = `
          <div class="validation-banner fail">Validasi Gagal</div>
          <div class="validation-grid">
            <span class="v-label">Provider</span>
            <span class="v-val">OpenRouter API</span>
            <span class="v-label">Sumber Key</span>
            <span class="v-val">${escapeHtml(data.keySource === 'custom' ? 'Override Sesi (sessionStorage)' : data.keySource === 'env' ? 'File .env Server' : 'Belum tersedia')}</span>
            <span class="v-label">Keterangan</span>
            <span class="v-val">${escapeHtml(data.error || `HTTP ${res.status}`)}</span>
            ${typeof data.latencyMs === 'number' ? `<span class="v-label">Latensi</span><span class="v-val">${data.latencyMs} ms</span>` : ''}
          </div>
        `;
        return;
      }

      serverHealth.online = true;
      updateStatusBadge();

      const keySourceLabel =
        data.keySource === 'custom'
          ? 'Override Sesi (sessionStorage)'
          : 'File .env Server';
      const usageText =
        typeof data.usage === 'number' ? `$${data.usage.toFixed(4)}` : 'Tidak tersedia';
      const limitText =
        typeof data.limit === 'number' ? `$${data.limit.toFixed(2)}` : 'Tanpa batas / default';

      validationResultBody.innerHTML = `
        <div class="validation-banner ok">Terhubung &amp; Tervalidasi di OpenRouter</div>
        <div class="validation-grid">
          <span class="v-label">Provider</span>
          <span class="v-val">${escapeHtml(data.provider)}</span>
          <span class="v-label">Endpoint</span>
          <span class="v-val"><code>${escapeHtml(data.endpoint)}</code></span>
          <span class="v-label">Sumber Key</span>
          <span class="v-val">${escapeHtml(keySourceLabel)}</span>
          <span class="v-label">Label Key</span>
          <span class="v-val">${escapeHtml(data.label || '(tidak diset)')}</span>
          <span class="v-label">Tipe Akun</span>
          <span class="v-val">${data.isFreeTier ? 'Free Tier' : 'Paid / Credit Tier'}</span>
          <span class="v-label">Pemakaian</span>
          <span class="v-val">${escapeHtml(usageText)} / ${escapeHtml(limitText)}</span>
          <span class="v-label">Model Aktif</span>
          <span class="v-val"><code>${escapeHtml(selectedModel)}</code></span>
          <span class="v-label">Latensi</span>
          <span class="v-val">${escapeHtml(data.latencyMs)} ms</span>
          <span class="v-label">Waktu Cek</span>
          <span class="v-val">${escapeHtml(formatTime(data.checkedAt))} WIB</span>
        </div>
      `;
    } catch {
      serverHealth.online = false;
      updateStatusBadge();
      validationResultBody.innerHTML = `
        <div class="validation-banner fail">Server Lokal Tidak Terjangkau</div>
        <p class="form-help">Pastikan server Express sedang berjalan di <code>http://localhost:3000</code>.</p>
      `;
    } finally {
      isValidating = false;
      openrouterValidateBtn.disabled = false;
      recheckValidationBtn.disabled = false;
    }
  }

  /* ---------------- Rendering Messages ---------------- */

  function createCopyIconSvg() {
    return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`;
  }

  function appendMessageElement(msg, { isError = false } = {}) {
    const row = document.createElement('div');
    row.className = `message-row ${msg.role === 'user' ? 'user' : 'assistant'}`;

    const avatar = document.createElement('div');
    avatar.className = `avatar ${msg.role === 'user' ? 'avatar-user' : 'avatar-ai'}`;
    avatar.textContent = msg.role === 'user' ? 'Anda' : 'AI';
    avatar.setAttribute('aria-hidden', 'true');

    const wrap = document.createElement('div');
    wrap.className = 'bubble-wrap';

    const bubble = document.createElement('div');
    if (msg.role === 'user') {
      bubble.className = 'bubble bubble-user';
      bubble.textContent = msg.content;
    } else if (isError) {
      bubble.className = 'bubble bubble-ai bubble-error';
      bubble.textContent = msg.content;
    } else {
      bubble.className = 'bubble bubble-ai';
      bubble.innerHTML = safeRenderMarkdown(msg.content);
    }

    const meta = document.createElement('div');
    meta.className = 'msg-meta';

    const timeSpan = document.createElement('span');
    timeSpan.textContent = formatTime(msg.timestamp);
    meta.appendChild(timeSpan);

    if (msg.role === 'assistant' && !isError && msg.model) {
      const modelSpan = document.createElement('span');
      modelSpan.textContent = msg.fallbackUsed
        ? `· fallback: ${msg.model}`
        : `· ${msg.model}`;
      if (msg.fallbackUsed && msg.requestedModel) {
        modelSpan.title = `Model utama "${msg.requestedModel}" tidak tersedia / kosong, otomatis dialihkan ke "${msg.model}".`;
      }
      meta.appendChild(modelSpan);
    }

    if (msg.role === 'assistant' && !isError) {
      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'copy-msg-btn';
      copyBtn.innerHTML = `${createCopyIconSvg()}<span>Salin</span>`;
      copyBtn.addEventListener('click', async () => {
        try {
          await copyTextToClipboard(msg.content);
          const labelSpan = copyBtn.querySelector('span');
          copyBtn.classList.add('copied');
          labelSpan.textContent = 'Tersalin!';
          setTimeout(() => {
            copyBtn.classList.remove('copied');
            labelSpan.textContent = 'Salin';
          }, 1800);
        } catch {
          showToast('Gagal menyalin teks ke clipboard.');
        }
      });
      meta.appendChild(copyBtn);
    }

    wrap.appendChild(bubble);
    wrap.appendChild(meta);
    row.appendChild(avatar);
    row.appendChild(wrap);
    messagesList.appendChild(row);
    scrollToBottom();
  }

  function renderAllMessages() {
    messagesList.innerHTML = '';
    chatHistory.forEach((msg) => appendMessageElement(msg));
    updateCounterAndControls();
  }

  /* ---------------- Health Check ---------------- */

  async function checkServerHealth() {
    try {
      const res = await fetch('/api/health', { cache: 'no-store' });
      if (!res.ok) throw new Error('Health check gagal');
      const data = await res.json();
      serverHealth = {
        online: data.status === 'ok',
        envKeyConfigured: Boolean(data.envKeyConfigured),
        fallbackActive: Boolean(data.fallbackActive),
      };
    } catch {
      serverHealth = {
        online: false,
        envKeyConfigured: false,
        fallbackActive: false,
      };
    }
    updateStatusBadge();
  }

  /* ---------------- Chat Submission ---------------- */

  async function sendMessage(rawText) {
    if (currentUser && isSessionExpired()) {
      forceAutoLogout();
      return;
    }
    const text = (rawText || '').trim();
    if (!text || isSending) return;

    if (chatHistory.length >= MAX_SESSION_MESSAGES) {
      showToast('Batas 20 pesan sesi tercapai. Klik "Reset Chat" untuk memulai ulang.');
      return;
    }

    const userMessage = {
      role: 'user',
      content: text,
      timestamp: new Date().toISOString(),
    };

    chatHistory.push(userMessage);
    appendMessageElement(userMessage);
    saveSessionState();
    updateCounterAndControls();

    messageInput.value = '';
    autoResizeInput();
    setBusyState(true);

    try {
      const headers = { 'Content-Type': 'application/json' };
      if (customApiKey) {
        headers['x-custom-api-key'] = customApiKey;
      }

      const payloadMessages = chatHistory.map(({ role, content }) => ({ role, content }));

      const response = await fetch('/api/chat', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          messages: payloadMessages,
          model: selectedModel,
        }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        let errMsg = data?.error || `Terjadi kesalahan pada server (HTTP ${response.status}).`;
        if (response.status === 401 && !data?.error) {
          errMsg = 'API key OpenRouter tidak valid (401). Periksa kembali key Anda.';
        } else if (response.status === 429 && !data?.error) {
          errMsg = 'Terkena batas permintaan / rate limit (429). Mohon tunggu sebentar.';
        }
        appendMessageElement(
          { role: 'assistant', content: errMsg, timestamp: new Date().toISOString() },
          { isError: true }
        );
        if (response.status === 400 || response.status === 401) {
          await checkServerHealth();
        }
        return;
      }

      const aiMessage = {
        role: 'assistant',
        content: data.reply,
        model: data.model || selectedModel,
        requestedModel: data.requestedModel || selectedModel,
        fallbackUsed: Boolean(data.fallbackUsed),
        timestamp: new Date().toISOString(),
      };

      chatHistory.push(aiMessage);
      appendMessageElement(aiMessage);
      saveSessionState();
      updateCounterAndControls();
      serverHealth.online = true;
      updateStatusBadge();
    } catch {
      serverHealth.online = false;
      updateStatusBadge();
      appendMessageElement(
        {
          role: 'assistant',
          content:
            'Tidak dapat terhubung ke server lokal GMDP. Pastikan "node server.js" sedang berjalan di http://localhost:3000.',
          timestamp: new Date().toISOString(),
        },
        { isError: true }
      );
    } finally {
      setBusyState(false);
      messageInput.focus();
    }
  }

  /* ---------------- Copy All, Export & Reset ---------------- */

  function buildTranscriptText() {
    const headerLines = [
      '# Transkrip GMDP AI Technical Support (DAMMM)',
      `- **Pengguna:** ${currentUser ? `${currentUser.name} (${currentUser.role})` : 'Anonim'}`,
      currentUser?.customerId ? `- **ID Pelanggan / Email:** ${currentUser.customerId}` : null,
      `- **Model:** ${selectedModel}`,
      `- **Tanggal Export:** ${new Date().toLocaleString('id-ID')}`,
      '',
      '---',
      '',
    ].filter((line) => line !== null);

    const body = chatHistory
      .map((m) => {
        const sender = m.role === 'user' ? 'Pelanggan' : `DAMMM (${m.model || selectedModel})`;
        return `### [${formatTime(m.timestamp)}] ${sender}\n\n${m.content}`;
      })
      .join('\n\n---\n\n');

    return `${headerLines.join('\n')}${body}\n`;
  }

  async function handleCopyAll() {
    if (chatHistory.length === 0) return;
    try {
      await copyTextToClipboard(buildTranscriptText());
      const label = copyAllBtn.querySelector('span');
      copyAllBtn.classList.add('copied');
      label.textContent = 'Tersalin!';
      setTimeout(() => {
        copyAllBtn.classList.remove('copied');
        label.textContent = 'Salin Semua Chat';
      }, 1800);
    } catch {
      showToast('Gagal menyalin seluruh percakapan.');
    }
  }

  function handleExportMarkdown() {
    if (chatHistory.length === 0) return;
    const blob = new Blob([buildTranscriptText()], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const dateSlug = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `gmdp-ai-support-${dateSlug}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('Transkrip percakapan berhasil diunduh (.md).');
  }

  function handleResetChat() {
    if (isSending) return;
    chatHistory = [];
    messagesList.innerHTML = '';
    saveSessionState();
    updateCounterAndControls();
    showToast('Riwayat chat sesi telah dibersihkan.');
    messageInput.focus();
  }

  /* ---------------- Settings Modal ---------------- */

  function syncModalModelFields() {
    if (PRESET_MODELS.includes(selectedModel)) {
      modelSelect.value = selectedModel;
      customModelGroup.classList.add('hidden');
      customModelInput.value = '';
    } else {
      modelSelect.value = '__custom__';
      customModelGroup.classList.remove('hidden');
      customModelInput.value = selectedModel;
    }
  }

  function openSettingsModal() {
    syncModalModelFields();
    customApiKeyInput.value = customApiKey;
    customApiKeyInput.type = 'password';
    toggleKeyVisibilityBtn.querySelector('.eye-open').classList.remove('hidden');
    toggleKeyVisibilityBtn.querySelector('.eye-off').classList.add('hidden');
    settingsModal.classList.remove('hidden');
    checkServerHealth();
  }

  function closeSettingsModal() {
    settingsModal.classList.add('hidden');
  }

  function handleSaveSettings() {
    let nextModel = modelSelect.value;
    if (nextModel === '__custom__') {
      const manual = customModelInput.value.trim();
      if (!manual) {
        showToast('Masukkan nama model manual atau pilih model dari daftar.');
        customModelInput.focus();
        return;
      }
      nextModel = manual;
    }

    selectedModel = nextModel;
    customApiKey = customApiKeyInput.value.trim();
    saveSessionState();
    updateCounterAndControls();
    updateStatusBadge();
    closeSettingsModal();
    showToast('Pengaturan berhasil disimpan untuk sesi ini.');
  }

  function handleClearCustomKey() {
    customApiKey = '';
    customApiKeyInput.value = '';
    saveSessionState();
    updateCounterAndControls();
    updateStatusBadge();
    showToast('API key override sesi telah dihapus.');
  }

  /* ---------------- Event Listeners ---------------- */

  loginForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const username = loginUsernameInput.value.trim();
    const password = loginPasswordInput.value;

    loginErrorMsg.classList.add('hidden');
    if (!username || !password) {
      loginErrorMsg.textContent = 'Username dan password wajib diisi.';
      loginErrorMsg.classList.remove('hidden');
      return;
    }

    loginSubmitBtn.disabled = true;
    loginSubmitBtn.textContent = 'Memverifikasi...';

    try {
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok || !data.ok || !data.user) {
        loginErrorMsg.textContent = data?.error || 'Username atau password salah.';
        loginErrorMsg.classList.remove('hidden');
        loginPasswordInput.select();
        return;
      }

      currentUser = data.user;
      saveUserSession();
      startIdleWatcher();
      loginPasswordInput.value = '';
      syncAuthUI();
      showToast(`Selamat datang, ${currentUser.name}!`);
      messageInput.focus();
    } catch {
      loginErrorMsg.textContent = 'Tidak dapat terhubung ke server lokal.';
      loginErrorMsg.classList.remove('hidden');
    } finally {
      loginSubmitBtn.disabled = false;
      loginSubmitBtn.textContent = 'Masuk ke GMDP AI Support';
    }
  });

  toggleLoginPassBtn.addEventListener('click', () => {
    const isHidden = loginPasswordInput.type === 'password';
    loginPasswordInput.type = isHidden ? 'text' : 'password';
    toggleLoginPassBtn.querySelector('.eye-open').classList.toggle('hidden', isHidden);
    toggleLoginPassBtn.querySelector('.eye-off').classList.toggle('hidden', !isHidden);
  });

  logoutBtn.addEventListener('click', () => {
    currentUser = null;
    saveUserSession();
    stopIdleWatcher();
    syncAuthUI();
    showToast('Anda telah keluar dari sesi.');
  });

  ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart', 'click'].forEach((evtName) => {
    document.addEventListener(evtName, () => recordUserActivity(), { passive: true });
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && currentUser && isSessionExpired()) {
      forceAutoLogout();
    }
  });

  openrouterValidateBtn.addEventListener('click', runOpenRouterValidation);
  modalValidateBtn.addEventListener('click', () => {
    closeSettingsModal();
    runOpenRouterValidation();
  });
  recheckValidationBtn.addEventListener('click', runOpenRouterValidation);
  closeValidationModalBtn.addEventListener('click', closeValidationModal);
  okValidationBtn.addEventListener('click', closeValidationModal);

  validationModal.addEventListener('click', (event) => {
    if (event.target === validationModal) {
      closeValidationModal();
    }
  });

  themeToggleBtn.addEventListener('click', () => {
    const current = htmlEl.getAttribute('data-mode');
    applyTheme(current === 'dark' ? 'light' : 'dark');
  });

  quickReplies.addEventListener('click', (event) => {
    const btn = event.target.closest('.chip-btn');
    if (!btn || isSending) return;
    const prompt = btn.getAttribute('data-prompt');
    if (prompt) sendMessage(prompt);
  });

  chatForm.addEventListener('submit', (event) => {
    event.preventDefault();
    sendMessage(messageInput.value);
  });

  messageInput.addEventListener('input', autoResizeInput);

  messageInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      sendMessage(messageInput.value);
    }
  });

  copyAllBtn.addEventListener('click', handleCopyAll);
  exportChatBtn.addEventListener('click', handleExportMarkdown);
  resetChatBtn.addEventListener('click', handleResetChat);

  settingsBtn.addEventListener('click', openSettingsModal);
  closeModalBtn.addEventListener('click', closeSettingsModal);
  cancelSettingsBtn.addEventListener('click', closeSettingsModal);
  saveSettingsBtn.addEventListener('click', handleSaveSettings);
  clearCustomKeyBtn.addEventListener('click', handleClearCustomKey);

  settingsModal.addEventListener('click', (event) => {
    if (event.target === settingsModal) {
      closeSettingsModal();
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      if (!validationModal.classList.contains('hidden')) closeValidationModal();
      if (!settingsModal.classList.contains('hidden')) closeSettingsModal();
    }
  });

  modelSelect.addEventListener('change', () => {
    const isCustom = modelSelect.value === '__custom__';
    customModelGroup.classList.toggle('hidden', !isCustom);
    if (isCustom) customModelInput.focus();
  });

  toggleKeyVisibilityBtn.addEventListener('click', () => {
    const isHidden = customApiKeyInput.type === 'password';
    customApiKeyInput.type = isHidden ? 'text' : 'password';
    toggleKeyVisibilityBtn.querySelector('.eye-open').classList.toggle('hidden', isHidden);
    toggleKeyVisibilityBtn.querySelector('.eye-off').classList.toggle('hidden', !isHidden);
  });

  /* ---------------- Init ---------------- */

  loadInitialTheme();
  currentUser = loadUserSession();
  loadSessionState();
  syncAuthUI();
  if (currentUser) {
    startIdleWatcher();
  }
  renderAllMessages();
  checkServerHealth();
})();
