/**
 * Logger utilitas dengan warna & emoji untuk terminal
 * Format: [LEVEL] [HH:MM:SS] Emoji  pesan
 */

const RESET = '\x1b[0m';
const COLORS = {
    INFO:    '\x1b[36m',     // Cyan
    SUCCESS: '\x1b[32m',     // Green
    WARN:    '\x1b[33m',     // Yellow
    ERROR:   '\x1b[31m',     // Red
    DEBUG:   '\x1b[90m',     // Gray
    CHAT:    '\x1b[35m',     // Magenta
    SYSTEM:  '\x1b[34m',     // Blue
};

function timestamp() {
    const now = new Date();
    const h = String(now.getHours()).padStart(2, '0');
    const m = String(now.getMinutes()).padStart(2, '0');
    const s = String(now.getSeconds()).padStart(2, '0');
    return `${h}:${m}:${s}`;
}

function log(level, emoji, message, extra = '') {
    const color = COLORS[level] || COLORS.INFO;
    const label = `[${level}]`;
    const ts = `[${timestamp()}]`;
    const extraStr = extra ? ` ${extra}` : '';
    console.log(`${color}${label} ${ts} ${emoji}  ${message}${extraStr}${RESET}`);
}

module.exports = {
    info:    (msg, extra) => log('INFO',    'ℹ️ ',  msg, extra),
    success: (msg, extra) => log('SUCCESS','✅ ', msg, extra),
    warn:    (msg, extra) => log('WARN',    '⚠️ ',  msg, extra),
    error:   (msg, extra) => log('ERROR',   '❌ ',  msg, extra),
    debug:   (msg, extra) => log('DEBUG',   '🐛 ', msg, extra),
    chat:    (from, msg)  => log('CHAT',    '💬 ', `${from}`, msg),
    system:  (msg, extra) => log('SYSTEM',  '⚙️ ',  msg, extra),
    separator: () => console.log(`${COLORS.DEBUG}────────────────────────────────────────${RESET}`),
};
