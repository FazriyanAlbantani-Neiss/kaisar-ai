/**
 * Anti-kata kasar — mendeteksi & menghapus pesan mengandung kata toxic
 *
 * NOTE: Bot harus jadi ADMIN grup untuk bisa hapus pesan orang lain!
 */
const logger = require('./logger');

/**
 * Reload config secara dinamis agar perubahan dari Admin Panel langsung berlaku.
 */
function getLiveConfig() {
    delete require.cache[require.resolve('./config')];
    delete require.cache[require.resolve('./dynamic-config')];
    return require('./config');
}

// Daftar kata kasar (bisa di-extend via .env)
const DEFAULT_BAD_WORDS = [
    'anjing', 'anjg', 'anjng', 'babi', 'bangsat', 'bgsd', 'bgst',
    'kontol', 'kntl', 'memek', 'mmk', 'ngentot', 'ngntd', 'ngntt',
    'goblok', 'gblk', 'tolol', 'tlol', 'idiot', 'bego', 'bodoh',
    'jancuk', 'jncuk', 'cok', 'coeg', 'asu', 'asyu',
    'fuck', 'shit', 'bitch', 'damn', 'asshole',
    'tai', 'tahi', 'tempe', 'jablay', 'bokep', 'coli',
    'peler', 'pler', 'titit', 'tetek', 'pentil',
    'sinting', 'geblek', 'kampret', 'setan','anj', 'iblis',
];

function getBadWords() {
    const config = getLiveConfig();
    if (config.badWordsExtra) {
        const extra = config.badWordsExtra.split(',').map(w => w.trim()).filter(Boolean);
        return [...new Set([...DEFAULT_BAD_WORDS, ...extra])];
    }
    return DEFAULT_BAD_WORDS;
}

function containsBadWords(text) {
    if (!text) return { found: false };

    const lower = text.toLowerCase();
    const words = getBadWords();

    for (const word of words) {
        // Word boundary: hanya match KATA TUNGGAL, bukan substring
        // Contoh: "tai" match di "tai lah" tetapi TIDAK match di "santai"
        const regex = new RegExp(`(?:^|[^a-z0-9])${word}(?:[^a-z0-9]|$)`, 'i');
        if (regex.test(lower)) {
            return { found: true, word };
        }
    }
    return { found: false };
}

/**
 * Cek & hapus pesan toxic. Return true jika pesan dihapus.
 */
async function handleAntiKasar(sock, msg, isWhitelisted) {
    const chatId = msg.key.remoteJid;
    const sender = msg.key.participant || chatId;
    const text   = msg.message?.conversation || msg.message?.extendedTextMessage?.text || '';
    const phone  = sender.split('@')[0];

    // Hanya aktif di grup whitelist
    if (!isWhitelisted) return false;

    const check = containsBadWords(text);
    if (!check.found) return false;

    logger.warn(`DETEKSI KASAR dari ${phone}`, `kata: "${check.word}"`);
    logger.debug(`Pesan asli: "${text}"`);

    try {
        // Hapus pesan untuk semua orang
        // Format key HARUS lengkap: remoteJid, id, participant (untuk grup)
        const deleteKey = {
            remoteJid: chatId,
            fromMe: msg.key.fromMe || false,
            id: msg.key.id,
            participant: sender, // WAJIB untuk delete pesan orang lain di grup
        };

        logger.debug('Menghapus pesan dengan key:', JSON.stringify(deleteKey));

        await sock.sendMessage(chatId, { delete: deleteKey });

        logger.success(`Pesan dihapus dari ${phone}`, `kata: "${check.word}"`);

        // Kirim warning ke grup (mention pelaku)
        await sock.sendMessage(chatId, {
            text: `⚠️ @${phone}, jaga kata-kata ya! Pesanmu telah dihapus karena mengandung kata tidak pantas.`,
            mentions: [sender],
        });

        return true;
    } catch (err) {
        logger.error(`GAGAL hapus pesan dari ${phone}:`, err.message);
        logger.debug('Detail error:', err.stack?.split('\n')?.slice(0,3)?.join(' | '));

        // Kirim notifikasi ke grup bahwa bot gagal hapus (opsional, untuk debug)
        try {
            await sock.sendMessage(chatId, {
                text: `⚠️ @${phone}, pesan ini mengandung kata tidak pantas. Namun saya tidak bisa menghapusnya (pastikan bot adalah admin grup).`,
                mentions: [sender],
            });
        } catch (e) {
            // ignore
        }
        return false;
    }
}

module.exports = { handleAntiKasar, containsBadWords, getBadWords };
