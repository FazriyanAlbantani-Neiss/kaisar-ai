/**
 * Gemini AI integration — Google Generative AI
 */
const { GoogleGenerativeAI } = require('@google/generative-ai');
const config = require('./config');
const logger = require('./logger');

let model = null;

function initGemini() {
    if (!config.geminiApiKey) {
        logger.warn('GEMINI_API_KEY tidak ditemukan di .env, fitur AI dinonaktifkan.');
        return false;
    }

    try {
        const genAI = new GoogleGenerativeAI(config.geminiApiKey);
        model = genAI.getGenerativeModel({ model: 'gemini-2.0-flash' });
        logger.success('Gemini AI berhasil diinisialisasi.');
        return true;
    } catch (err) {
        logger.error('Gagal inisialisasi Gemini AI:', err.message);
        return false;
    }
}

async function askGemini(userMessage) {
    if (!model) {
        return 'Maaf, fitur AI belum aktif. Pastikan GEMINI_API_KEY sudah diatur di file .env';
    }

    try {
        const chat = model.startChat({
            history: [
                {
                    role: 'user',
                    parts: [{ text: config.geminiRole }],
                },
                {
                    role: 'model',
                    parts: [{ text: 'Baik, saya mengerti peran saya. Saya siap membantu.' }],
                },
            ],
        });

        const result = await chat.sendMessage(userMessage);
        const text = result.response.text();
        return text;
    } catch (error) {
        logger.error('Gemini AI error:', error.message);
        return 'Maaf, terjadi kesalahan saat memproses permintaan AI. Coba lagi nanti ya.';
    }
}

module.exports = { initGemini, askGemini };
