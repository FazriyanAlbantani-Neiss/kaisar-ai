# 🤖 Sakura — Baileys WhatsApp Bot

Bot WhatsApp berbasis **Baileys** (Node.js) dengan fitur:
- ✅ **Welcome & Goodbye** otomatis di grup whitelist
- ✅ **Anti Kata Kasar** — auto hapus pesan toxic + warning (kata tunggal saja)
- ✅ **Command System** (`/menu`, `/materi`, `/jodoh`)
- ✅ **Login tanpa QR** — Pairing Code (jika tersedia) atau QR Code
- ✅ **Logging rapih** — Terminal bersih dengan emoji & warna

---

## 📁 Struktur Project

```
.
├── index.js              # Entry point & WA connection
├── package.json          # Dependencies
├── .env                  # Konfigurasi environment
├── .env.example          # Template konfigurasi
├── .gitignore
├── README.md             # Dokumentasi
└── src/
    ├── logger.js         # Utilitas logging berwarna
    ├── config.js         # Pembaca konfigurasi .env
    ├── commands.js       # Handler semua command
    ├── welcome.js        # Welcome & Goodbye message
    ├── antikasar.js      # Filter & hapus pesan toxic
    └── gemini.js         # (backup) Integrasi Google Gemini AI
└── auth_info_baileys/    # Session login (auto generate)
```

---

## 🚀 Cara Install & Menjalankan

### 1. Install Dependencies

```bash
cd /home/user   # atau folder project ini
npm install
```

### 2. Setup Environment

```bash
cp .env.example .env
nano .env
```

Isi minimal yang wajib:

```env
# Nama bot (default: Sakura)
BOT_NAME=Sakura

# Pilih login: false=QR, true=Pairing Code
USE_PAIRING_CODE=false
PAIRING_CODE_NUMBER=6281234567890

# Grup whitelist (ID grup lengkap)
WHITELIST_GROUPS=120363427931202483@g.us

# Link Google Drive untuk /materi
MATERI_LINK=https://drive.google.com/drive/folders/xxx
```

### 3. Pilih Metode Login

#### A. QR Code (default, paling stabil)
```env
USE_PAIRING_CODE=false
```

#### B. Pairing Code (tanpa scan QR)
```env
USE_PAIRING_CODE=true
PAIRING_CODE_NUMBER=6281234567890   # tanpa + atau simbol
```

> ⚠️ Pairing code di Baileys **tidak selalu 100% stabil**. Kalau gagal, bot otomatis fallback ke QR Code.

### 4. Jalankan Bot

```bash
npm start
```

**Jika pakai QR:** Scan QR di terminal.

**Jika pakai Pairing Code:** Kode 8 digit muncul di terminal. Lalu di HP:
1. Buka WhatsApp
2. Menu ≡ → Perangkat Tertaut → Tautkan Perangkat
3. Pilih **"Tautkan pakai nomor telepon"**
4. Masukkan kode

---

## 📱 Daftar Command

| Command | Fungsi |
|---------|--------|
| `/menu` | Tampilkan daftar perintah |
| `/materi` | Kirim link Google Drive |
| `/jodoh` | Pilih random jodoh dari member grup 💘 |

---

## 🛡 Fitur Otomatis (di Grup Whitelist)

| Fitur | Trigger | Aksi |
|-------|---------|------|
| Welcome Message | User baru join | Sambut dengan mention |
| Goodbye Message | User keluar grup | Ucapkan selamat tinggal |
| Anti Kata Kasar | Pesan mengandung kata toxic | **Hapus pesan untuk semua** + warning |

> ⚠️ **PENTING:** Bot **HARUS menjadi ADMIN** grup agar bisa menghapus pesan orang lain!

### Contoh Anti Kasar (Kata Tunggal)

| Pesan | Hasil |
|-------|-------|
| `tai lah` | ✅ **DIHAPUS** (kata "tai" tunggal) |
| `santai` | ❌ **AMAN** ("tai" di dalam kata lain) |
| `anjing lu` | ✅ **DIHAPUS** |
| `lanjutin` | ❌ **AMAN** ("njing" di dalam kata lain) |
| `mutaim` | ❌ **AMAN** ("tai" di dalam kata lain) |

---

## ⚙️ Konfigurasi Lanjutan

### Banyak Grup Whitelist

```env
WHITELIST_GROUPS=123@g.us,456@g.us,789@g.us
```

### Tambah Kata Kasar Kustom

```env
BAD_WORDS_EXTRA=foo,bar,baz
```

Daftar bawaan sudah mencakup kata-kata umum. Tambahan ini bersifat opsional.

---

## 🔒 Keamanan

- **Jangan upload** `.env` ke publik (sudah di `.gitignore`)
- Folder `auth_info_baileys/` berisi sesi login — jaga kerahasiaannya
- Ingin logout? Hapus `auth_info_baileys/` lalu scan QR baru

---

## 🛠 Troubleshooting

| Masalah | Solusi |
|---------|--------|
| Welcome/Goodbye tidak jalan | Cek Group ID benar di `WHITELIST_GROUPS`. Lihat log `[JOIN/LEAVE]` pastikan ada ✅ WHITELIST |
| Anti kasar tidak hapus pesan | **Bot harus ADMIN grup!** Cek di info grup. Jika bukan admin, bot tidak bisa hapus pesan orang lain. |
| "santai" terhapus | Sudah fix — sekarang hanya match **kata tunggal**, bukan substring |
| QR tidak muncul | Perbesar terminal / gunakan terminal desktop |
| Pairing code gagal | Hapus `auth_info_baileys` lalu pakai QR |

---

## 📄 Lisensi

MIT — bebas modifikasi dan distribusi.
