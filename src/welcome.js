/**
 * Welcome & Goodbye message handler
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

function isGroupWhitelisted(groupId) {
    const config = getLiveConfig();
    if (config.whitelistGroups.length === 0) {
        logger.warn('Whitelist grup kosong, welcome/goodbye tidak aktif.');
        return false;
    }
    return config.whitelistGroups.includes(groupId);
}

// ─── Welcome ───────────────────────────────────────────────
async function handleWelcome(sock, groupId, participants) {
    if (!isGroupWhitelisted(groupId)) {
        logger.debug(`Welcome dilewati, grup ${groupId} tidak di-whitelist.`);
        return;
    }

    for (const participant of participants) {
        const phone = participant.split('@')[0];
        const mention = `@${phone}`;

        const welcomeText = `✨ *Selamat Datang ${mention}! ようこそ！* ✨\n\n` +
            `Halo! Selamat bergabung di grup kaiwa ini 👋\n` +
            `Saya Asisten Kaisar 皇帝アシスタント, asisten grup ini 🤖\n\n` +
            `Silakan baca peraturan grup ya. Ada kendala atau mau tanya-tanya bahasa Jepang? Silakan aja, jangan sungkan~ \n\n` +
            `📝 Ketik /menu untuk melihat daftar perintah yang tersedia. \n\n*` + 'どうぞよろしくお願いします';

        try {
            await sock.sendMessage(groupId, {
                text: welcomeText,
                mentions: [participant], // Format JID lengkap untuk mention
            });
            logger.success(`Welcome sent to ${phone}`, `grup: ${groupId}`);
        } catch (err) {
            logger.error(`Gagal kirim welcome ke ${phone}:`, err.message);
            // Log detail error untuk debug
            if (err.stack) logger.debug(err.stack.split('\n').slice(0,3).join('\n'));
        }
    }
}

// ─── Goodbye ───────────────────────────────────────────────
async function handleGoodbye(sock, groupId, participants) {
    if (!isGroupWhitelisted(groupId)) {
        logger.debug(`Goodbye dilewati, grup ${groupId} tidak di-whitelist.`);
        return;
    }

    for (const participant of participants) {
        const phone = participant.split('@')[0];
        const mention = `@${phone}`;

        const goodbyeText = `👋 *Selamat Tinggal ${mention}* さようなら! \n\n` +
            `Terima kasih sudah bergabung di grup kaiwa ini.
お疲れ様でした！Semoga harimu menyenangkan 素敵な一日を！ \n\n ` + 'またね～';

        try {
            await sock.sendMessage(groupId, {
                text: goodbyeText,
                mentions: [participant],
            });
            logger.success(`Goodbye sent to ${phone}`, `grup: ${groupId}`);
        } catch (err) {
            logger.error(`Gagal kirim goodbye ke ${phone}:`, err.message);
            if (err.stack) logger.debug(err.stack.split('\n').slice(0,3).join('\n'));
        }
    }
}

module.exports = { handleWelcome, handleGoodbye, isGroupWhitelisted };
