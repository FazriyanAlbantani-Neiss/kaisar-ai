/**
 * Group Monitor — otomatis nyatet semua grup yang bot temui.
 * Data disimpan ke discovered-groups.json.
 * Dipakai oleh Admin Panel buat mantau & whitelist grup.
 */
const fs = require('fs');
const path = require('path');

const GROUPS_FILE = path.join(__dirname, '..', 'discovered-groups.json');

/**
 * Baca file discovered groups. Return array.
 */
function loadDiscoveredGroups() {
    try {
        if (fs.existsSync(GROUPS_FILE)) {
            const raw = fs.readFileSync(GROUPS_FILE, 'utf-8');
            const data = JSON.parse(raw);
            if (Array.isArray(data)) return data;
            if (data.groups && Array.isArray(data.groups)) return data.groups;
        }
    } catch (err) {
        console.error('Gagal baca discovered-groups.json:', err.message);
    }
    return [];
}

/**
 * Simpan array groups ke file.
 */
function saveDiscoveredGroups(groups) {
    try {
        const data = {
            lastUpdated: new Date().toISOString(),
            totalGroups: groups.length,
            groups,
        };
        fs.writeFileSync(GROUPS_FILE, JSON.stringify(data, null, 2), 'utf-8');
        return true;
    } catch (err) {
        console.error('Gagal simpan discovered-groups.json:', err.message);
        return false;
    }
}

/**
 * Upsert satu grup ke daftar discovered.
 * Jika sudah ada, update info-nya. Jika belum, tambah baru.
 */
function upsertGroup(groupInfo) {
    const groups = loadDiscoveredGroups();
    const now = new Date().toISOString();

    const existing = groups.find(g => g.id === groupInfo.id);

    if (existing) {
        // Update info yang ada
        if (groupInfo.name) existing.name = groupInfo.name;
        if (groupInfo.memberCount !== undefined) existing.memberCount = groupInfo.memberCount;
        if (groupInfo.desc) existing.desc = groupInfo.desc;
        if (groupInfo.owner) existing.owner = groupInfo.owner;
        if (groupInfo.restrict !== undefined) existing.restrict = groupInfo.restrict;
        if (groupInfo.announce !== undefined) existing.announce = groupInfo.announce;
        existing.lastSeen = now;
    } else {
        // Tambah baru
        groups.push({
            id: groupInfo.id,
            name: groupInfo.name || '(tanpa nama)',
            memberCount: groupInfo.memberCount || 0,
            desc: groupInfo.desc || '',
            owner: groupInfo.owner || '',
            restrict: groupInfo.restrict || false,
            announce: groupInfo.announce || false,
            createdAt: now,
            lastSeen: now,
        });
    }

    saveDiscoveredGroups(groups);
    return groups;
}

/**
 * Upsert banyak grup sekaligus (batch).
 */
function upsertGroups(groupsInfo) {
    const groups = loadDiscoveredGroups();
    const now = new Date().toISOString();

    for (const info of groupsInfo) {
        const existing = groups.find(g => g.id === info.id);

        if (existing) {
            if (info.name) existing.name = info.name;
            if (info.memberCount !== undefined) existing.memberCount = info.memberCount;
            if (info.desc) existing.desc = info.desc;
            if (info.owner) existing.owner = info.owner;
            if (info.restrict !== undefined) existing.restrict = info.restrict;
            if (info.announce !== undefined) existing.announce = info.announce;
            existing.lastSeen = now;
        } else {
            groups.push({
                id: info.id,
                name: info.name || '(tanpa nama)',
                memberCount: info.memberCount || 0,
                desc: info.desc || '',
                owner: info.owner || '',
                restrict: info.restrict || false,
                announce: info.announce || false,
                createdAt: now,
                lastSeen: now,
            });
        }
    }

    saveDiscoveredGroups(groups);
    return groups;
}

/**
 * Hapus satu grup dari daftar discovered.
 */
function removeGroup(groupId) {
    let groups = loadDiscoveredGroups();
    groups = groups.filter(g => g.id !== groupId);
    saveDiscoveredGroups(groups);
    return groups;
}

/**
 * Bersihkan grup yang sudah lama tidak terlihat (lebih dari maxAgeMs).
 * Default: 30 hari.
 */
function cleanupStale(maxAgeMs = 30 * 24 * 60 * 60 * 1000) {
    let groups = loadDiscoveredGroups();
    const cutoff = Date.now() - maxAgeMs;
    const before = groups.length;
    groups = groups.filter(g => new Date(g.lastSeen).getTime() > cutoff);
    saveDiscoveredGroups(groups);
    return { removed: before - groups.length, remaining: groups.length };
}

/**
 * Fetch semua grup dari WhatsApp via Baileys API.
 * Dipanggil saat bot connect dan saat admin klik "Refresh".
 */
async function syncGroupsFromWhatsApp(sock) {
    if (!sock) return [];

    try {
        // Baileys method: ambil semua metadata grup
        const allGroups = await sock.groupFetchAllParticipating();

        if (!allGroups || typeof allGroups !== 'object') return [];

        const groupsInfo = [];

        for (const [id, metadata] of Object.entries(allGroups)) {
            groupsInfo.push({
                id,
                name: metadata.subject || '(tanpa nama)',
                memberCount: metadata.participants?.length || 0,
                desc: metadata.desc || '',
                owner: metadata.owner || '',
                restrict: metadata.restrict || false,
                announce: metadata.announce || false,
            });
        }

        const result = upsertGroups(groupsInfo);
        console.log(`[GroupMonitor] Sync ${groupsInfo.length} grup dari WhatsApp`);
        return result;
    } catch (err) {
        console.error('[GroupMonitor] Gagal sync grup:', err.message);
        return [];
    }
}

/**
 * Log grup dari pesan masuk (nama tidak selalu tersedia).
 */
function logGroupFromMessage(chatId, sender) {
    if (!chatId || !chatId.endsWith('@g.us')) return;

    upsertGroup({
        id: chatId,
        // Nama tidak tersedia dari pesan, tapi tetap catat ID-nya
        name: undefined,
    });
}

/**
 * Log grup dari event group-participants.update.
 */
function logGroupFromParticipantEvent(groupId) {
    if (!groupId || !groupId.endsWith('@g.us')) return;

    upsertGroup({
        id: groupId,
        name: undefined,
    });
}

module.exports = {
    loadDiscoveredGroups,
    saveDiscoveredGroups,
    upsertGroup,
    upsertGroups,
    removeGroup,
    cleanupStale,
    syncGroupsFromWhatsApp,
    logGroupFromMessage,
    logGroupFromParticipantEvent,
    GROUPS_FILE,
};
