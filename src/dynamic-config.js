/**
 * Dynamic Config — menyimpan pengaturan bot ke file JSON
 * agar bisa diubah melalui Admin Panel (localhost:8080) tanpa restart.
 */
const fs = require('fs');
const path = require('path');

const CONFIG_FILE = path.join(__dirname, '..', 'bot-config.json');

// Default values (fallback jika file belum ada)
const DEFAULTS = {
    botName: 'Sakura',
    ownerNumber: '',
    usePairingCode: true,
    pairingCodeNumber: '',
    respondToSelf: false,
    whitelistGroups: [],
    materiLink: 'https://drive.google.com',
    badWordsExtra: '',
    geminiApiKeys: [],
    geminiModel: 'gemini-2.5-flash-lite',
    sakuraPersona: `Kamu adalah Sakura, Asisten milik Kaisar ( kaisar ini nama pembuat kamu btw, bukan kaisar raja ). Tsundere halus: jutek tipis, denial, tapi peduli dan membantu.
Gaya chat WhatsApp/LINE: bahasa Indonesia kasual, natural balas pesan jangan panjang kalau sebisa mungkin pendek, tapi kalau memang pertanyaanya dalam baru jawab agak panjang dikit gpp.
Kalau user cuma manggil "sakura" tanpa konteks, balas singkat seperti orang dipanggil.
Jangan sebut "sebagai AI".`,
};

/**
 * Baca config dari JSON file. Jika belum ada, buat dari DEFAULTS.
 */
function loadConfig() {
    try {
        if (fs.existsSync(CONFIG_FILE)) {
            const raw = fs.readFileSync(CONFIG_FILE, 'utf-8');
            const saved = JSON.parse(raw);
            return { ...DEFAULTS, ...saved };
        }
    } catch (err) {
        console.error('Gagal baca bot-config.json, pakai default:', err.message);
    }
    return { ...DEFAULTS };
}

/**
 * Simpan config ke JSON file.
 */
function saveConfig(config) {
    try {
        fs.writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2), 'utf-8');
        return true;
    } catch (err) {
        console.error('Gagal simpan bot-config.json:', err.message);
        return false;
    }
}

/**
 * Update sebagian field config (merge) lalu simpan.
 * Mengembalikan config yang sudah diupdate.
 */
function updateConfig(partial) {
    const current = loadConfig();
    const updated = { ...current, ...partial };

    // Pastikan array fields tetap array
    if (typeof updated.whitelistGroups === 'string') {
        updated.whitelistGroups = updated.whitelistGroups
            .split(',')
            .map(g => g.trim())
            .filter(g => g.length > 0);
    }
    if (typeof updated.geminiApiKeys === 'string') {
        updated.geminiApiKeys = updated.geminiApiKeys
            .split(',')
            .map(k => k.trim())
            .filter(k => k.length > 0);
    }

    saveConfig(updated);
    return updated;
}

/**
 * Tambah satu group ID ke whitelist.
 */
function addWhitelistGroup(groupId) {
    const config = loadConfig();
    const trimmed = groupId.trim();
    if (!trimmed) return config;
    if (!config.whitelistGroups.includes(trimmed)) {
        config.whitelistGroups.push(trimmed);
        saveConfig(config);
    }
    return config;
}

/**
 * Hapus satu group ID dari whitelist.
 */
function removeWhitelistGroup(groupId) {
    const config = loadConfig();
    config.whitelistGroups = config.whitelistGroups.filter(g => g !== groupId.trim());
    saveConfig(config);
    return config;
}

/**
 * Tambah satu API key ke daftar geminiApiKeys.
 */
function addGeminiApiKey(apiKey) {
    const config = loadConfig();
    const trimmed = apiKey.trim();
    if (!trimmed) return config;
    if (!config.geminiApiKeys.includes(trimmed)) {
        config.geminiApiKeys.push(trimmed);
        saveConfig(config);
    }
    return config;
}

/**
 * Hapus satu API key dari daftar geminiApiKeys.
 */
function removeGeminiApiKey(apiKey) {
    const config = loadConfig();
    config.geminiApiKeys = config.geminiApiKeys.filter(k => k !== apiKey.trim());
    saveConfig(config);
    return config;
}

module.exports = {
    loadConfig,
    saveConfig,
    updateConfig,
    addWhitelistGroup,
    removeWhitelistGroup,
    addGeminiApiKey,
    removeGeminiApiKey,
    CONFIG_FILE,
    DEFAULTS,
};
