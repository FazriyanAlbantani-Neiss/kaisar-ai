/**
 * Admin Server — Web panel di localhost:8080
 * - Setting dulu, baru start bot dari web
 * - Pairing Code default, muncul di website
 */
const express = require('express');
const path = require('path');
const dynConfig = require('./src/dynamic-config');
const groupMonitor = require('./src/group-monitor');
const logger = require('./src/logger');

const PORT = process.env.ADMIN_PORT || 8080;

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serve static files dari /public
app.use(express.static(path.join(__dirname, 'public')));

// ─── BOT STATE ────────────────────────────────────────
let botSocket = null;
let botRunning = false;
let currentQR = null;
let currentPairingCode = null;
let botConnectionState = 'disconnected'; // disconnected | connecting | connected

function setBotSocket(sock) {
    botSocket = sock;
}

function getBotState() {
    return {
        running: botRunning,
        connected: botSocket && !!botSocket.user,
        connectionState: botConnectionState,
        qr: currentQR,
        pairingCode: currentPairingCode,
        botJid: botSocket?.user?.id || null,
        botName: botSocket?.user?.name || null,
    };
}

// ─── BOT START/STOP LOGIC ─────────────────────────────

async function startWhatsAppBot() {
    if (botRunning) {
        return { success: false, error: 'Bot sudah berjalan!' };
    }

    // Validasi config dulu
    const config = dynConfig.loadConfig();
    const warnings = [];

    // Pairing mode adalah DEFAULT — nomor WAJIB diisi
    if (!config.pairingCodeNumber || !config.pairingCodeNumber.trim()) {
        return { success: false, error: 'Nomor WhatsApp belum diisi! Masukkan nomor pairing code di Dashboard atau tab Umum, lalu klik Start Bot lagi.' };
    }

    if (!config.geminiApiKeys || config.geminiApiKeys.length === 0) {
        warnings.push('Belum ada API key Gemini — Sakura AI akan pakai fallback reply');
    }
    if (!config.whitelistGroups || config.whitelistGroups.length === 0) {
        warnings.push('Belum ada grup whitelist — fitur Welcome/Anti Kasar/AI tidak aktif');
    }

    botRunning = true;
    botConnectionState = 'connecting';
    currentQR = null;
    currentPairingCode = null;

    // Lazy-load Baileys (biar nggak berat kalau cuma admin panel)
    const {
        default: makeWASocket,
        useMultiFileAuthState,
        DisconnectReason,
        fetchLatestBaileysVersion,
        Browsers,
    } = require('@whiskeysockets/baileys');
    const pino = require('pino');
    const qrcode = require('qrcode-terminal');

    const { handleWelcome, handleGoodbye, isGroupWhitelisted } = require('./src/welcome');
    const { handleCommand, handleSakuraMention, handleKanjiAnswer } = require('./src/commands');
    const { handleAntiKasar } = require('./src/antikasar');

    const AUTH_FOLDER = path.join(__dirname, 'auth_info_baileys');

    try {
        logger.info('Memulai bot WhatsApp...');
        const { state, saveCreds } = await useMultiFileAuthState(AUTH_FOLDER);
        const { version } = await fetchLatestBaileysVersion();

        // Baca config terbaru saat start
        const liveConfig = dynConfig.loadConfig();

        // Pairing code = DEFAULT. QR = fallback kalau pairing gagal.
        const shouldUsePairing = liveConfig.usePairingCode !== false; // true by default
        let pairingCodeRequested = false;
        let fallbackToQR = false;

        const sock = makeWASocket({
            version,
            auth: state,
            printQRInTerminal: false,
            browser: Browsers.macOS('Chrome'),
            markOnlineOnConnect: true,
            defaultQueryTimeoutMs: shouldUsePairing ? undefined : 60000,
            logger: pino({ level: 'silent' }),
        });

        setBotSocket(sock);

        // ─── Connection Events ─────────────────────
        sock.ev.on('connection.update', async (update) => {
            const { connection, lastDisconnect, qr } = update;

            // QR Code — simpan untuk web display + terminal (sebagai fallback)
            if (qr) {
                currentQR = qr;
                logger.info('QR Code tersedia (lihat di web atau terminal)');
                qrcode.generate(qr, { small: true });

                // Coba request pairing code jika mode pairing aktif & belum pernah request
                if (shouldUsePairing && liveConfig.pairingCodeNumber && !pairingCodeRequested && !fallbackToQR && !sock.authState.creds.registered) {
                    pairingCodeRequested = true;
                    try {
                        const cleanNumber = liveConfig.pairingCodeNumber.replace(/\D/g, '');
                        logger.info(`Meminta pairing code untuk nomor ${cleanNumber}`);

                        const code = await sock.requestPairingCode(cleanNumber);
                        const formatted = code.match(/.{1,4}/g)?.join('-') || code;
                        currentPairingCode = { raw: code, formatted };

                        logger.separator();
                        logger.success(`PAIRING CODE: ${formatted}`);
                        logger.info('Buka WhatsApp → Perangkat Tertaut → Tautkan Perangkat');
                        logger.info('Pilih "Tautkan pakai nomor telepon"');
                        logger.success(`Masukkan kode: ${code}`);
                        logger.info('Kode juga muncul di Admin Panel: http://localhost:' + PORT);
                        logger.separator();
                    } catch (err) {
                        logger.error('Gagal mendapatkan pairing code:', err.message);
                        logger.warn('Fallback ke QR Code...');
                        fallbackToQR = true;
                        currentPairingCode = null;
                    }
                }
            }

            if (connection === 'open') {
                botConnectionState = 'connected';
                currentQR = null;
                currentPairingCode = null;

                logger.separator();
                logger.success('Bot terhubung ke WhatsApp!');
                logger.info(`Nama Bot    : ${liveConfig.botName}`);
                logger.info(`Grup WL     : ${liveConfig.whitelistGroups.length > 0 ? liveConfig.whitelistGroups.join(', ') : '(kosong)'}`);
                logger.info(`API Keys    : ${liveConfig.geminiApiKeys.length} key`);
                logger.info(`Admin Panel : http://localhost:${PORT}`);
                logger.separator();

                // Auto-sync grup
                try {
                    const synced = await groupMonitor.syncGroupsFromWhatsApp(sock);
                    logger.success(`Group Monitor: ${synced.length} grup terdeteksi`);
                } catch (err) {
                    logger.warn('Group Monitor sync gagal:', err.message);
                }
            }

            if (connection === 'close') {
                const statusCode = lastDisconnect?.error?.output?.statusCode;
                const shouldReconnect = statusCode !== DisconnectReason.loggedOut;

                logger.error('Koneksi tertutup:', lastDisconnect?.error?.message || 'unknown');

                if (shouldReconnect) {
                    botConnectionState = 'connecting';
                    currentPairingCode = null; // akan request ulang saat reconnect
                    logger.warn('Reconnecting...');
                    startWhatsAppBot();
                } else {
                    botRunning = false;
                    botConnectionState = 'disconnected';
                    botSocket = null;
                    currentQR = null;
                    currentPairingCode = null;
                    logger.system('Logout terdeteksi. Bot dihentikan. Start ulang dari Admin Panel.');
                }
            }
        });

        sock.ev.on('creds.update', saveCreds);

        // ─── Incoming Messages ─────────────────────
        sock.ev.on('messages.upsert', async (m) => {
            const msg = m.messages[0];
            if (!msg) return;

            delete require.cache[require.resolve('./src/config')];
            delete require.cache[require.resolve('./src/dynamic-config')];
            const msgConfig = require('./src/config');

            if (msg.key.fromMe && !msgConfig.respondToSelf) return;

            const chatId = msg.key.remoteJid;
            const sender = msg.key.participant || chatId;
            const text = msg.message?.conversation || msg.message?.extendedTextMessage?.text || '';
            const phone = sender.split('@')[0];

            const isGroup = chatId.endsWith('@g.us');
            const chatLabel = isGroup ? 'GRUP' : 'PRIVAT';
            logger.chat(`${chatLabel} | ${phone}`, text.substring(0, 100));

            if (isGroup) {
                groupMonitor.logGroupFromMessage(chatId, sender);
            }

            const whitelisted = isGroup && isGroupWhitelisted(chatId);

            if (whitelisted) {
                const wasDeleted = await handleAntiKasar(sock, msg, whitelisted);
                if (wasDeleted) return;
            }

            if (text.startsWith('/')) {
                await handleCommand(sock, msg);
            } else {
                const isSolved = await handleKanjiAnswer(sock, msg);
                if (!isSolved) {
                    await handleSakuraMention(sock, msg);
                }
            }
        });

        // ─── Group Participant Events ──────────────
        sock.ev.on('group-participants.update', async (update) => {
            const { id, participants, action } = update;
            const phones = participants.map(p => p.split('@')[0]).join(', ');

            groupMonitor.logGroupFromParticipantEvent(id);

            const isWl = isGroupWhitelisted(id) ? '✅ WHITELIST' : '❌ SKIP';
            logger.system(`[${action.toUpperCase()}] ${id} | ${phones} | ${isWl}`);

            if (action === 'add') {
                await handleWelcome(sock, id, participants);
            } else if (action === 'remove') {
                await handleGoodbye(sock, id, participants);
            }
        });

        return { success: true, warnings };

    } catch (err) {
        botRunning = false;
        botConnectionState = 'disconnected';
        botSocket = null;
        logger.error('Fatal error saat start bot:', err.message);
        return { success: false, error: err.message };
    }
}

function stopWhatsAppBot() {
    if (!botSocket) {
        return { success: false, error: 'Bot tidak berjalan' };
    }

    try {
        botSocket.logout();
        botSocket = null;
        botRunning = false;
        botConnectionState = 'disconnected';
        currentQR = null;
        currentPairingCode = null;
        logger.system('Bot dihentikan manual dari Admin Panel.');
        return { success: true };
    } catch (err) {
        return { success: false, error: err.message };
    }
}

// ─── API ENDPOINTS ─────────────────────────────────────

// GET /api/config
app.get('/api/config', (req, res) => {
    try {
        const config = dynConfig.loadConfig();
        res.json({ success: true, data: config });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// PUT /api/config
app.put('/api/config', (req, res) => {
    try {
        const updated = dynConfig.updateConfig(req.body);
        res.json({ success: true, data: updated });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// POST /api/config/group/add
app.post('/api/config/group/add', (req, res) => {
    try {
        const { groupId } = req.body;
        if (!groupId || !groupId.trim()) return res.status(400).json({ success: false, error: 'groupId wajib diisi' });
        const updated = dynConfig.addWhitelistGroup(groupId);
        res.json({ success: true, data: updated });
    } catch (err) { res.status(500).json({ success: false, error: err.message }); }
});

// POST /api/config/group/remove
app.post('/api/config/group/remove', (req, res) => {
    try {
        const { groupId } = req.body;
        if (!groupId || !groupId.trim()) return res.status(400).json({ success: false, error: 'groupId wajib diisi' });
        const updated = dynConfig.removeWhitelistGroup(groupId);
        res.json({ success: true, data: updated });
    } catch (err) { res.status(500).json({ success: false, error: err.message }); }
});

// POST /api/config/apikey/add
app.post('/api/config/apikey/add', (req, res) => {
    try {
        const { apiKey } = req.body;
        if (!apiKey || !apiKey.trim()) return res.status(400).json({ success: false, error: 'apiKey wajib diisi' });
        const updated = dynConfig.addGeminiApiKey(apiKey);
        res.json({ success: true, data: updated });
    } catch (err) { res.status(500).json({ success: false, error: err.message }); }
});

// POST /api/config/apikey/remove
app.post('/api/config/apikey/remove', (req, res) => {
    try {
        const { apiKey } = req.body;
        if (!apiKey || !apiKey.trim()) return res.status(400).json({ success: false, error: 'apiKey wajib diisi' });
        const updated = dynConfig.removeGeminiApiKey(apiKey);
        res.json({ success: true, data: updated });
    } catch (err) { res.status(500).json({ success: false, error: err.message }); }
});

// ─── BOT CONTROL API ──────────────────────────────────

// GET /api/bot/status
app.get('/api/bot/status', (req, res) => {
    const state = getBotState();
    res.json({
        success: true,
        data: {
            running: state.running,
            connected: state.connected,
            connectionState: state.connectionState,
            hasQR: !!state.qr,
            pairingCode: state.pairingCode,
            botJid: state.botJid,
            botName: state.botName,
        },
    });
});

// GET /api/bot/qr
app.get('/api/bot/qr', (req, res) => {
    const state = getBotState();
    if (state.qr) {
        res.json({ success: true, data: { qr: state.qr } });
    } else {
        res.json({ success: false, error: 'QR Code tidak tersedia' });
    }
});

// POST /api/bot/start
app.post('/api/bot/start', async (req, res) => {
    try {
        const result = await startWhatsAppBot();
        res.json(result);
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// POST /api/bot/stop
app.post('/api/bot/stop', (req, res) => {
    try {
        const result = stopWhatsAppBot();
        res.json(result);
    } catch (err) {
        res.status(500).json({ success: false, error: err.message }); }
});

// ─── DISCOVERED GROUPS API ────────────────────────────

app.get('/api/groups/discovered', (req, res) => {
    try {
        const groups = groupMonitor.loadDiscoveredGroups();
        const config = dynConfig.loadConfig();
        const whitelisted = config.whitelistGroups || [];
        const enriched = groups.map(g => ({ ...g, isWhitelisted: whitelisted.includes(g.id) }));
        res.json({ success: true, data: enriched });
    } catch (err) { res.status(500).json({ success: false, error: err.message }); }
});

app.post('/api/groups/refresh', async (req, res) => {
    try {
        if (!botSocket) return res.json({ success: false, error: 'Bot belum terhubung ke WhatsApp' });
        const groups = await groupMonitor.syncGroupsFromWhatsApp(botSocket);
        const config = dynConfig.loadConfig();
        const whitelisted = config.whitelistGroups || [];
        const enriched = groups.map(g => ({ ...g, isWhitelisted: whitelisted.includes(g.id) }));
        res.json({ success: true, data: enriched, message: `${groups.length} grup berhasil disinkronkan` });
    } catch (err) { res.status(500).json({ success: false, error: err.message }); }
});

app.delete('/api/groups/discovered/:id', (req, res) => {
    try {
        const groupId = decodeURIComponent(req.params.id);
        const groups = groupMonitor.removeGroup(groupId);
        res.json({ success: true, data: groups });
    } catch (err) { res.status(500).json({ success: false, error: err.message }); }
});

// ─── VALIDATION API ───────────────────────────────────

app.get('/api/config/validate', (req, res) => {
    try {
        const config = dynConfig.loadConfig();
        const fs = require('fs');
        const checks = [];

        // Nomor WhatsApp — WAJIB untuk pairing code
        if (config.pairingCodeNumber && config.pairingCodeNumber.trim()) {
            checks.push({ key: 'pairingNumber', label: 'Nomor WhatsApp', status: 'ok', detail: `${config.pairingCodeNumber}` });
        } else {
            checks.push({ key: 'pairingNumber', label: 'Nomor WhatsApp', status: 'error', detail: 'Wajib diisi! Tanpa nomor, pairing code tidak bisa diminta.' });
        }

        // API Key check
        if (config.geminiApiKeys && config.geminiApiKeys.length > 0) {
            checks.push({ key: 'apiKey', label: 'API Key Gemini', status: 'ok', detail: `${config.geminiApiKeys.length} key tersimpan` });
        } else {
            checks.push({ key: 'apiKey', label: 'API Key Gemini', status: 'warn', detail: 'Belum ada — Sakura AI akan pakai fallback reply' });
        }

        // Whitelist check
        if (config.whitelistGroups && config.whitelistGroups.length > 0) {
            checks.push({ key: 'whitelist', label: 'Grup Whitelist', status: 'ok', detail: `${config.whitelistGroups.length} grup` });
        } else {
            checks.push({ key: 'whitelist', label: 'Grup Whitelist', status: 'warn', detail: 'Belum ada — fitur bot tidak aktif di grup manapun' });
        }

        // Bot name
        checks.push({ key: 'botName', label: 'Nama Bot', status: 'ok', detail: config.botName || 'Sakura (default)' });

        // Auth folder (sudah pernah login?)
        const authPath = path.join(__dirname, 'auth_info_baileys');
        if (fs.existsSync(authPath) && fs.readdirSync(authPath).length > 0) {
            checks.push({ key: 'auth', label: 'Sesi Login', status: 'ok', detail: 'Sudah pernah login (auto reconnect)' });
        } else {
            checks.push({ key: 'auth', label: 'Sesi Login', status: 'info', detail: 'Belum ada sesi — pairing code akan muncul saat start' });
        }

        const hasError = checks.some(c => c.status === 'error');
        const hasWarn = checks.some(c => c.status === 'warn');
        const canStart = !hasError;

        res.json({ success: true, data: { checks, canStart, hasWarn, hasError } });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// Start server
function startAdminServer() {
    const server = app.listen(PORT, () => {
        logger.success(`Admin Panel berjalan di http://localhost:${PORT}`);
    });
    return { app, server };
}

module.exports = { startAdminServer, setBotSocket };
