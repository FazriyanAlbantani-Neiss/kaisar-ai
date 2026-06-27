/**
 * Config loader — membaca dari bot-config.json (dynamic) 
 * dengan fallback ke .env untuk nilai yang belum diset.
 */
require('dotenv').config();
const dynConfig = require('./dynamic-config');

// Load dari JSON file dulu, fallback ke .env
const dynamic = dynConfig.loadConfig();

function parseWhitelistGroups() {
    // Prioritas: JSON file > .env
    if (dynamic.whitelistGroups && dynamic.whitelistGroups.length > 0) {
        return dynamic.whitelistGroups;
    }
    const raw = process.env.WHITELIST_GROUPS || '';
    return raw.split(',').map(g => g.trim()).filter(g => g.length > 0);
}

function parseGeminiApiKeys() {
    // Prioritas: JSON file > .env
    if (dynamic.geminiApiKeys && dynamic.geminiApiKeys.length > 0) {
        return dynamic.geminiApiKeys;
    }
    const raw = process.env.GEMINI_API_KEY || '';
    return raw.split(',').map(k => k.trim()).filter(k => k.length > 0);
}

module.exports = {
    botName:            dynamic.botName          || process.env.BOT_NAME           || 'Sakura',
    ownerNumber:        dynamic.ownerNumber      || process.env.OWNER_NUMBER       || '',
    usePairingCode:     dynamic.usePairingCode   ?? (process.env.USE_PAIRING_CODE === 'true'),
    pairingCodeNumber:  dynamic.pairingCodeNumber || process.env.PAIRING_CODE_NUMBER || '',
    respondToSelf:      dynamic.respondToSelf    ?? (process.env.RESPOND_TO_SELF === 'true'),
    whitelistGroups:    parseWhitelistGroups(),
    materiLink:         dynamic.materiLink       || process.env.MATERI_LINK        || 'https://drive.google.com',
    badWordsExtra:      dynamic.badWordsExtra    || process.env.BAD_WORDS_EXTRA    || '',
    geminiApiKeys:      parseGeminiApiKeys(),
    geminiModel:        dynamic.geminiModel      || process.env.GEMINI_MODEL       || 'gemini-2.5-flash-lite',
    sakuraPersona:      dynamic.sakuraPersona    || '',
};
