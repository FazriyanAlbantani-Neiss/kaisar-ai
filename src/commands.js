/**
 * Command handler + Auto Reply Sakura AI (Gemini)
 */
const logger = require('./logger');
const { GoogleGenerativeAI } = require('@google/generative-ai');
const fs = require('fs');
const path = require('path');

/**
 * Reload config secara dinamis agar perubahan dari Admin Panel langsung berlaku.
 * Dipanggil setiap kali config dibutuhkan (bukan di-require sekali di atas).
 */
function getLiveConfig() {
    delete require.cache[require.resolve('./config')];
    delete require.cache[require.resolve('./dynamic-config')];
    return require('./config');
}

// =========================
// CONFIG
// =========================
const PREFIX = '/';
const COOLDOWN_MS = 4000;
const DELAY_BETWEEN_MSG_MS = 1000; // jeda antar pesan biar natural

const MENU_TEXT = `
*📋 DAFTAR PERINTAH*

• */menu* — Tampilkan menu ini
• */materi* — Link Google Drive materi pembelajaran
• */getid* — Dapatkan ID grup ini
• */kanji [n5-n1]* — Mulai game tebak Kanji Jepang (cara baca)
• */hintkanji* — Dapatkan petunjuk cara baca Kanji aktif
• */skipkanji* — Lewati Kanji aktif saat ini

Sebut kata *sakura* di chat, nanti Sakura bakal jawab otomatis.
`.trim();

const SAKURA_PERSONA = `
Kamu adalah Sakura, Asisten milik Kaisar ( kaisar ini nama pembuat kamu btw, bukan kaisar raja ). Tsundere halus: jutek tipis, denial, tapi peduli dan membantu.
Gaya chat WhatsApp/LINE: bahasa Indonesia kasual, natural balas pesan jangan panjang kalau sebisa mungkin pendek, tapi kalau memang pertanyaanya dalam baru jawab agak panjang dikit gpp.
Kalau user cuma manggil "sakura" tanpa konteks, balas singkat seperti orang dipanggil.
Jangan sebut "sebagai AI".
`.trim();

const FALLBACK_REPLIES = [
    'Apa sih... manggil-manggil gitu. Ada apa?',
    'Hmph, bilang aja maumu apa.',
    'Iya iya, Sakura denger. Jadi kamu butuh apa?',
    'Jangan bikin Sakura nebak-nebak. Ngomong yang jelas.',
];

// =========================
// GEMINI INIT
// =========================
let currentKeyIndex = 0;

function getGeminiModel(keyIndex) {
    const cfg = getLiveConfig();
    const keys = cfg.geminiApiKeys || [];
    if (keys.length === 0) return null;

    const key = keys[keyIndex];
    if (!key || key === 'ISI_API_KEY_GEMINI_KAMU') return null;

    try {
        const genAI = new GoogleGenerativeAI(key);
        return genAI.getGenerativeModel({
            model: cfg.geminiModel || 'gemini-2.5-flash-lite',
        });
    } catch (err) {
        logger.error(`Gagal init Gemini dengan key index ${keyIndex}:`, err.message);
        return null;
    }
}

// Log status inisialisasi awal
(function() {
    const cfg = getLiveConfig();
    if (cfg.geminiApiKeys && cfg.geminiApiKeys.length > 0 && cfg.geminiApiKeys[0] !== 'ISI_API_KEY_GEMINI_KAMU') {
        logger.success(`Gemini AI terdeteksi dengan ${cfg.geminiApiKeys.length} API Key.`);
    } else {
        logger.warn('GEMINI_API_KEYS tidak ditemukan atau belum diisi. Sakura AI pakai fallback reply.');
    }
})();

// =========================
// KANJI GAME ENGINE SETUP
// =========================
const activeKanjiGames = new Map();

// =========================
// KANA <-> ROMAJI TABLE
// =========================
// Tabel konversi untuk mencocokkan jawaban user dalam bentuk
// hiragana / katakana / romaji. Cukup untuk JLPT N5-N1.
const KANA_TO_ROMAJI = {
    // dasar
    あ: 'a', い: 'i', う: 'u', え: 'e', お: 'o',
    か: 'ka', き: 'ki', く: 'ku', け: 'ke', こ: 'ko',
    さ: 'sa', し: 'shi', す: 'su', せ: 'se', そ: 'so',
    た: 'ta', ち: 'chi', つ: 'tsu', て: 'te', と: 'to',
    な: 'na', に: 'ni', ぬ: 'nu', ね: 'ne', の: 'no',
    は: 'ha', ひ: 'hi', ふ: 'fu', へ: 'he', ほ: 'ho',
    ま: 'ma', み: 'mi', む: 'mu', め: 'me', も: 'mo',
    や: 'ya', ゆ: 'yu', よ: 'yo',
    ら: 'ra', り: 'ri', る: 'ru', れ: 're', ろ: 'ro',
    わ: 'wa', を: 'wo', ん: 'n',
    // dakuten
    が: 'ga', ぎ: 'gi', ぐ: 'gu', げ: 'ge', ご: 'go',
    ざ: 'za', じ: 'ji', ず: 'zu', ぜ: 'ze', ぞ: 'zo',
    だ: 'da', ぢ: 'ji', づ: 'zu', で: 'de', ど: 'do',
    ば: 'ba', び: 'bi', ぶ: 'bu', べ: 'be', ぼ: 'bo',
    // handakuten
    ぱ: 'pa', ぴ: 'pi', ぷ: 'pu', ぺ: 'pe', ぽ: 'po',
    // yōon (combo)
    きゃ: 'kya', きゅ: 'kyu', きょ: 'kyo',
    しゃ: 'sha', しゅ: 'shu', しょ: 'sho',
    ちゃ: 'cha', ちゅ: 'chu', ちょ: 'cho',
    にゃ: 'nya', にゅ: 'nyu', にょ: 'nyo',
    ひゃ: 'hya', ひゅ: 'hyu', ひょ: 'hyo',
    みゃ: 'mya', みゅ: 'myu', みょ: 'myo',
    りゃ: 'rya', りゅ: 'ryu', りょ: 'ryo',
    ぎゃ: 'gya', ぎゅ: 'gyu', ぎょ: 'gyo',
    じゃ: 'ja', じゅ: 'ju', じょ: 'jo',
    びゃ: 'bya', びゅ: 'byu', びょ: 'byo',
    ぴゃ: 'pya', ぴゅ: 'pyu', ぴょ: 'pyo',
};

/**
 * Kana (hiragana) → Romaji. Long-vowel marks diabaikan.
 * Mendukung small-tsu (っ) geminate: った → tta, っしゃ → ssha, dll.
 */
function kanaToRomaji(kana) {
    if (!kana) return '';
    let result = '';
    let i = 0;
    while (i < kana.length) {
        const ch = kana[i];

        // skip long-vowel mark / middle-dot
        if (ch === 'ー' || ch === '・') {
            i += 1;
            continue;
        }

        // small tsu (geminate): duplicate first consonant of next kana
        if (ch === 'っ' || ch === 'ッ') {
            let nextRomaji = null;
            let consumed = 1;
            if (i + 2 < kana.length && KANA_TO_ROMAJI[kana.substring(i + 1, i + 3)]) {
                nextRomaji = KANA_TO_ROMAJI[kana.substring(i + 1, i + 3)];
                consumed = 2;
            } else if (KANA_TO_ROMAJI[kana[i + 1]]) {
                nextRomaji = KANA_TO_ROMAJI[kana[i + 1]];
            }
            if (nextRomaji && /^[bcdfghjklmnpqrstvwxyz]/.test(nextRomaji)) {
                // duplicate first consonant + full romaji of next kana
                result += nextRomaji[0] + nextRomaji;
                i += 1 + consumed;
                continue;
            }
            // fallback
            result += 'tsu';
            i += 1;
            continue;
        }

        // coba 2-char (yōon)
        if (i + 1 < kana.length) {
            const two = kana.substring(i, i + 2);
            if (KANA_TO_ROMAJI[two]) {
                result += KANA_TO_ROMAJI[two];
                i += 2;
                continue;
            }
        }
        if (KANA_TO_ROMAJI[ch]) {
            result += KANA_TO_ROMAJI[ch];
        } else {
            result += ch; // unknown, keep as-is
        }
        i += 1;
    }
    return result;
}

/**
 * Katakana → Hiragana (Unicode offset 0x60).
 */
function katakanaToHiragana(str = '') {
    return String(str).replace(/[\u30a1-\u30f6]/g, ch =>
        String.fromCharCode(ch.charCodeAt(0) - 0x60)
    );
}

/**
 * Hiragana → Katakana.
 */
function hiraganaToKatakana(str = '') {
    return String(str).replace(/[\u3041-\u3096]/g, ch =>
        String.fromCharCode(ch.charCodeAt(0) + 0x60)
    );
}

/**
 * Normalisasi entry database ke shape yang dipakai command handler.
 *
 * Struktur DB (src/data/kanji/nX.json):
 *   { jmdict_seq, kana, kanji, waller_definition, translated, id }
 *
 * Output:
 *   {
 *     kanji, readings: [hiragana, katakana, romaji],
 *     onyomi, kunyomi, meaning, example,
 *     ...field asli (id, jmdict_seq, dll)
 *   }
 *
 * Catatan:
 * - DB tidak memisahkan Onyomi/Kunyomi, jadi keduanya di-fallback ke kana.
 * - DB tidak punya contoh kalimat, jadi placeholder: "漢字（かんじ）".
 */
function normalizeKanjiEntry(entry) {
    const kana = String(entry.kana || '').trim();
    const romaji = kanaToRomaji(kana).toLowerCase();
    const katakana = hiraganaToKatakana(kana);

    return {
        ...entry,
        kanji: entry.kanji,
        readings: [kana, katakana, romaji].filter(Boolean),
        onyomi: kana,                       // fallback (DB tidak memisahkan)
        kunyomi: kana,                      // fallback (DB tidak memisahkan)
        meaning: entry.waller_definition || '(tidak ada arti)',
        example: `${entry.kanji}（${kana}）`, // placeholder, DB tidak punya contoh
    };
}

function loadKanjiData(level) {
    const lvl = level.toLowerCase();
    const filePath = path.join(__dirname, 'data', 'kanji', `${lvl}.json`);
    try {
        if (fs.existsSync(filePath)) {
            const raw = fs.readFileSync(filePath, 'utf-8');
            const arr = JSON.parse(raw);
            if (!Array.isArray(arr)) return null;
            return arr.map(normalizeKanjiEntry);
        }
    } catch (err) {
        logger.error(`Gagal membaca file kanji ${lvl}.json:`, err.message);
    }
    return null;
}

// =========================
// COOLDOWN
// =========================
const cooldownMap = new Map();

// =========================
// UTIL
// =========================
function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

function randomPick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
}

function cleanAiReply(text = '') {
    return String(text)
        .replace(/^Sakura\s*:\s*/i, '')
        .replace(/^["'`]+|["'`]+$/g, '')
        .trim();
}

/**
 * Pisah teks jadi array paragraf
 * Filter paragraf kosong
 */
function splitParagraphs(text = '') {
    return text
        .split(/\n{2,}/)
        .map(p => p.trim())
        .filter(p => p.length > 0);
}

function unwrapMessage(message = {}) {
    if (message?.ephemeralMessage?.message) {
        return unwrapMessage(message.ephemeralMessage.message);
    }
    if (message?.viewOnceMessage?.message) {
        return unwrapMessage(message.viewOnceMessage.message);
    }
    if (message?.viewOnceMessageV2?.message) {
        return unwrapMessage(message.viewOnceMessageV2.message);
    }
    if (message?.documentWithCaptionMessage?.message) {
        return unwrapMessage(message.documentWithCaptionMessage.message);
    }
    return message;
}

function getTextFromMessage(msg) {
    const message = unwrapMessage(msg?.message || {});

    return (
        message?.conversation ||
        message?.extendedTextMessage?.text ||
        message?.imageMessage?.caption ||
        message?.videoMessage?.caption ||
        message?.buttonsResponseMessage?.selectedDisplayText ||
        message?.listResponseMessage?.title ||
        message?.templateButtonReplyMessage?.selectedDisplayText ||
        ''
    ).trim();
}

function extractCommand(text = '') {
    if (!text.startsWith(PREFIX)) return null;

    const body = text.slice(PREFIX.length).trim();
    if (!body) return null;

    const args = body.split(/\s+/);
    const command = (args.shift() || '').toLowerCase();
    const query = args.join(' ');

    return { command, query, raw: text };
}

function containsSakura(text = '') {
    return /sakura/i.test(text);
}

function extractTextFromGeminiResult(result) {
    const candidate = result?.response?.candidates?.[0];
    const parts = candidate?.content?.parts || [];

    return parts
        .map(part => part?.text || '')
        .join('')
        .trim();
}

// =========================
// =========================
// GEMINI REPLY WITH FALLBACK
// =========================
async function generateSakuraReply(text) {
    const cfg = getLiveConfig();
    const keys = cfg.geminiApiKeys || [];
    if (keys.length === 0) {
        return randomPick(FALLBACK_REPLIES);
    }

    // Gunakan persona dinamis jika ada, fallback ke default
    const persona = cfg.sakuraPersona || SAKURA_PERSONA;
    const prompt = `${persona}\n\nUser: "${text}"\n\nBalas Sakura:`;

    for (let attempts = 0; attempts < keys.length; attempts++) {
        const activeIndex = (currentKeyIndex + attempts) % keys.length;
        const model = getGeminiModel(activeIndex);

        if (!model) {
            logger.warn(`Key index ${activeIndex} tidak valid. Mencoba key berikutnya...`);
            continue;
        }

        try {
            logger.info(`Memproses permintaan AI dengan Gemini Key index: ${activeIndex}`);
            const result = await model.generateContent({
                contents: [
                    {
                        role: 'user',
                        parts: [{ text: prompt }],
                    },
                ],
            });

            // Set key yang sukses sebagai key aktif saat ini
            currentKeyIndex = activeIndex;

            const candidate = result?.response?.candidates?.[0];
            const finishReason = candidate?.finishReason;

            let raw = '';
            try {
                raw = extractTextFromGeminiResult(result);
                if (!raw && typeof result?.response?.text === 'function') {
                    raw = result.response.text();
                }
            } catch (err) {
                logger.warn('Gagal parsing text response Gemini:', err?.message || err);
                continue;
            }

            const clean = cleanAiReply(raw);
            if (!clean) {
                logger.warn(`Gemini reply kosong${finishReason ? ` | finishReason: ${finishReason}` : ''}`);
                continue;
            }

            if (finishReason && finishReason !== 'STOP') {
                logger.warn(`Gemini finishReason: ${finishReason}`);
            }

            return clean;

        } catch (err) {
            logger.error(`Gemini Error dengan key index ${activeIndex}: ${err.message}`);
            logger.warn(`Melakukan fallback ke API Key berikutnya...`);
        }
    }

    logger.error('Semua API Key Gemini gagal atau terkena rate limit. Menggunakan fallback reply.');
    return randomPick(FALLBACK_REPLIES);
}

/**
 * Kirim reply dengan split paragraf:
 * - paragraf 1 → reply (quote pesan user)
 * - paragraf 2+ → kirim biasa tanpa quote, satu per satu
 */
async function sendSplitReply(sock, chatId, msg, fullText) {
    const paragraphs = splitParagraphs(fullText);

    if (paragraphs.length === 0) return;

    // paragraf pertama → reply
    await sock.sendMessage(
        chatId,
        { text: paragraphs[0] },
        { quoted: msg }
    );

    // paragraf selanjutnya → kirim biasa satu per satu
    for (let i = 1; i < paragraphs.length; i++) {
        await sleep(DELAY_BETWEEN_MSG_MS);

        try {
            await sock.sendPresenceUpdate('composing', chatId);
        } catch (_) {}

        await sleep(DELAY_BETWEEN_MSG_MS);

        await sock.sendMessage(chatId, { text: paragraphs[i] });
    }
}

// =========================
// COMMAND HANDLER
// =========================
async function handleCommand(sock, msg) {
    const groupId = msg.key.remoteJid;
    const sender = msg.key.participant || msg.key.remoteJid;
    const text = getTextFromMessage(msg);

    const parsed = extractCommand(text);
    if (!parsed) return false;

    const { command, query } = parsed;
    logger.system(`Command /${command} dari ${sender.split('@')[0]}`, `di ${groupId}`);

    switch (command) {
        case 'menu':
        case 'help': {
            await sock.sendMessage(groupId, { text: MENU_TEXT }, { quoted: msg });
            return true;
        }

        case 'materi': {
            await sock.sendMessage(
                groupId,
                {
                    text: `📁 *Link Materi*\n\n${getLiveConfig().materiLink}\n\nSilakan akses folder Google Drive di atas untuk materi pembelajaran.`,
                },
                { quoted: msg }
            );
            return true;
        }

        case 'getid': {
            await sock.sendMessage(
                groupId,
                { text: `🆔 *ID GRUP / CHAT*:\n\n\`${groupId}\`` },
                { quoted: msg }
            );
            return true;
        }

        case 'kanji':
        case 'kanjigame': {
            const level = (query || 'n5').toLowerCase();
            const validLevels = ['n5', 'n4', 'n3', 'n2', 'n1'];
            if (!validLevels.includes(level)) {
                await sock.sendMessage(groupId, { text: `❌ Level tidak valid. Pilih antara: N5, N4, N3, N2, N1.` }, { quoted: msg });
                return true;
            }

            if (activeKanjiGames.has(groupId)) {
                const game = activeKanjiGames.get(groupId);
                await sock.sendMessage(
                    groupId,
                    { text: `⚠️ Ada game yang sedang berjalan di grup ini!\nTebak cara baca kanji ini: *${game.kanji}*` },
                    { quoted: msg }
                );
                return true;
            }

            const kanjiList = loadKanjiData(level);
            if (!kanjiList || kanjiList.length === 0) {
                await sock.sendMessage(groupId, { text: `❌ Gagal memuat data Kanji untuk level ${level.toUpperCase()}.` }, { quoted: msg });
                return true;
            }

            const randomKanji = kanjiList[Math.floor(Math.random() * kanjiList.length)];
            activeKanjiGames.set(groupId, {
                ...randomKanji,
                level,
                hintUsed: false
            });

            const gameStartMsg = `🎮 *Kuis Kanji JLPT ${level.toUpperCase()} Dimulai!* 🎮\n\n` +
                `Tebak cara baca (Romaji/Kana) dari Kanji berikut:\n` +
                `# *${randomKanji.kanji}*\n\n` +
                `Ketik jawaban Anda langsung di chat ini!\n` +
                `Gunakan command:\n` +
                `• */hintkanji* untuk petunjuk Onyomi/Kunyomi tambahan\n` +
                `• */skipkanji* untuk menyerah`;

            await sock.sendMessage(groupId, { text: gameStartMsg }, { quoted: msg });
            return true;
        }

        case 'hintkanji': {
            if (!activeKanjiGames.has(groupId)) {
                await sock.sendMessage(groupId, { text: `❌ Tidak ada game Kanji yang sedang berjalan. Mulai dengan ketik */kanji [level]*` }, { quoted: msg });
                return true;
            }

            const game = activeKanjiGames.get(groupId);
            const hintMsg = `💡 *Petunjuk Cara Baca Kanji [ ${game.kanji} ]*:\n` +
                `• Onyomi: ${game.onyomi || '-'}\n` +
                `• Kunyomi: ${game.kunyomi || '-'}`;

            await sock.sendMessage(groupId, { text: hintMsg }, { quoted: msg });
            return true;
        }

        case 'skipkanji': {
            if (!activeKanjiGames.has(groupId)) {
                await sock.sendMessage(groupId, { text: `❌ Tidak ada game Kanji yang sedang berjalan.` }, { quoted: msg });
                return true;
            }

            const game = activeKanjiGames.get(groupId);
            activeKanjiGames.delete(groupId);

            const skipMsg = `❌ *Menyerah!* Kanji *${game.kanji}* memiliki cara baca:\n` +
                `👉 *${game.readings.join(', ')}*\n` +
                `📝 Arti: ${game.meaning}\n` +
                `📖 Contoh: ${game.example}\n\n` +
                `Game telah dihentikan.`;

            await sock.sendMessage(groupId, { text: skipMsg }, { quoted: msg });
            return true;
        }

        default: {
            logger.debug(`Command tidak dikenali: /${command}`);
            return true;
        }
    }
}

// =========================
// AUTO REPLY SAKURA
// =========================
async function handleSakuraMention(sock, msg) {
    try {
        if (!msg?.message) return false;
        if (msg.key?.fromMe && !getLiveConfig().respondToSelf) return false;
        if (msg.key?.remoteJid === 'status@broadcast') return false;

        const chatId = msg.key.remoteJid;
        
        // Membatasi respon AI Sakura hanya pada grup yang ditargetkan (whitelisted)
        const { isGroupWhitelisted } = require('./welcome');
        if (!isGroupWhitelisted(chatId)) return false;

        const text = getTextFromMessage(msg);

        if (!text) return false;
        if (text.startsWith(PREFIX)) return false;
        if (!containsSakura(text)) return false;

        const sender = msg.key.participant || msg.key.remoteJid;
        const senderId = sender?.split('@')[0] || 'unknown';

        const cooldownKey = `${chatId}:${sender}`;
        const lastHit = cooldownMap.get(cooldownKey) || 0;

        if (Date.now() - lastHit < COOLDOWN_MS) {
            return false;
        }

        cooldownMap.set(cooldownKey, Date.now());

        logger.system(`Sakura dipanggil oleh ${senderId} di ${chatId}`);

        try {
            await sock.sendPresenceUpdate('composing', chatId);
        } catch (_) {}

        let reply;
        try {
            reply = await generateSakuraReply(text);
        } catch (err) {
            logger.error('Gemini error:', err?.message || err);
            reply = randomPick(FALLBACK_REPLIES);
        }

        if (!reply || !reply.trim()) {
            reply = randomPick(FALLBACK_REPLIES);
        }

        // kirim dengan split paragraf
        await sendSplitReply(sock, chatId, msg, reply);

        return true;
    } catch (err) {
        logger.error('handleSakuraMention error:', err?.message || err);
        return false;
    }
}

// =========================
// KANJI ANSWER CHECKER
// =========================
async function handleKanjiAnswer(sock, msg) {
    try {
        const chatId = msg.key.remoteJid;
        if (!activeKanjiGames.has(chatId)) return false;

        const rawText = getTextFromMessage(msg);
        if (!rawText) return false;

        // Normalisasi jawaban user: trim, lowercase, hapus spasi & tanda baca (termasuk Jepang)
        const text = rawText
            .trim()
            .toLowerCase()
            .replace(/[\s\u3000.,。!?:;·'"`~()\[\]{}<>\\/|\-]/g, '');

        if (!text) return false;

        const game = activeKanjiGames.get(chatId);

        // Cek apakah jawaban cocok dengan salah satu cara baca (hiragana/katakana/romaji)
        // game.readings sudah berisi semua varian hasil normalizeKanjiEntry()
        const isCorrect = game.readings.some(r =>
            String(r).toLowerCase().replace(/[\s\u3000.,。!?:;·'"`~()\[\]{}<>\\/|\-]/g, '') === text
        );

        if (isCorrect) {
            const sender = msg.key.participant || msg.key.remoteJid;
            const phone = sender.split('@')[0];

            activeKanjiGames.delete(chatId);

            const winMsg = `🎉 *Selamat! @${phone} menjawab dengan benar!* 🎉\n\n` +
                `Kanji: *${game.kanji}*\n` +
                `Cara baca: *${game.readings.join(', ')}*\n` +
                `📝 Arti: *${game.meaning}*\n` +
                `📖 Contoh: ${game.example}`;

            await sock.sendMessage(
                chatId,
                { text: winMsg, mentions: [sender] },
                { quoted: msg }
            );
            return true;
        }
    } catch (err) {
        logger.error('handleKanjiAnswer error:', err.message);
    }
    return false;
}

module.exports = {
    handleCommand,
    handleSakuraMention,
    handleKanjiAnswer,
    extractCommand,
};