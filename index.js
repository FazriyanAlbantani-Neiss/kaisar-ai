/**
 * Entry Point — hanya menjalankan Admin Panel saat startup.
 * Bot WhatsApp akan di-start dari Admin Panel (klik "Start Bot").
 */
const logger = require('./src/logger');
const { startAdminServer } = require('./admin-server');

logger.separator();
logger.info('Sakura Bot — Admin Panel Mode');
logger.info('Buka http://localhost:8080 untuk mengatur setting');
logger.info('Setelah selesai, klik "Start Bot" di web panel');
logger.separator();

// Hanya start admin server, bot belum jalan
startAdminServer();
