const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const db = require('../config/db');

const hash = (t) => crypto.createHash('sha256').update(t).digest('hex');

function buatToken(user) {
  const payload = { id: user.id, role: user.role };
  const accessToken = jwt.sign(payload, process.env.JWT_ACCESS_SECRET, { expiresIn: '15m' });
  const refreshToken = jwt.sign({ ...payload, jti: crypto.randomUUID() }, process.env.JWT_REFRESH_SECRET, { expiresIn: '7d' });
  return { accessToken, refreshToken };
}

async function simpanRefresh(userId, refreshToken) {
  await db.query(
    `INSERT INTO refresh_token (user_id, token_hash, expires_at)
     VALUES ($1, $2, NOW() + INTERVAL '7 days')`,
    [userId, hash(refreshToken)]
  );
}

const dataUser = (u) => ({ id: u.id, nama: u.nama, email: u.email, no_hp: u.no_hp, role: u.role });

exports.register = async (req, res) => {
  try {
    const { nama, email, no_hp, password } = req.body;
    if (!nama || !email || !password) return res.status(400).json({ pesan: 'Nama, email, dan password wajib diisi' });
    if (password.length < 6) return res.status(400).json({ pesan: 'Password minimal 6 karakter' });

    const ada = await db.query('SELECT 1 FROM users WHERE email = $1', [email.toLowerCase()]);
    if (ada.rowCount) return res.status(409).json({ pesan: 'Email sudah terdaftar' });

    const passwordHash = await bcrypt.hash(password, 10);
    const r = await db.query(
      `INSERT INTO users (nama, email, no_hp, password_hash, role)
       VALUES ($1, $2, $3, $4, 'CLIENT') RETURNING *`,
      [nama, email.toLowerCase(), no_hp || null, passwordHash]
    );
    res.status(201).json({ pesan: 'Registrasi berhasil', user: dataUser(r.rows[0]) });
  } catch (e) {
    console.error(e);
    res.status(500).json({ pesan: 'Terjadi kesalahan server' });
  }
};

exports.login = async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) return res.status(400).json({ pesan: 'Email dan password wajib diisi' });

    const r = await db.query('SELECT * FROM users WHERE email = $1', [email.toLowerCase()]);
    const user = r.rows[0];
    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      return res.status(401).json({ pesan: 'Email atau password salah' });
    }
    if (!user.aktif) return res.status(403).json({ pesan: 'Akun dinonaktifkan' });

    const token = buatToken(user);
    await simpanRefresh(user.id, token.refreshToken);
    res.json({ ...token, user: dataUser(user) });
  } catch (e) {
    console.error(e);
    res.status(500).json({ pesan: 'Terjadi kesalahan server' });
  }
};

exports.refresh = async (req, res) => {
  try {
    const { refreshToken } = req.body;
    if (!refreshToken) return res.status(400).json({ pesan: 'refreshToken wajib diisi' });

    let payload;
    try { payload = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET); }
    catch { return res.status(401).json({ pesan: 'Refresh token tidak valid' }); }

    const tersimpan = await db.query(
      'SELECT id FROM refresh_token WHERE token_hash = $1 AND expires_at > NOW()', [hash(refreshToken)]);
    if (!tersimpan.rowCount) return res.status(401).json({ pesan: 'Refresh token sudah tidak berlaku' });

    const u = await db.query('SELECT * FROM users WHERE id = $1', [payload.id]);
    const user = u.rows[0];
    if (!user || !user.aktif) return res.status(401).json({ pesan: 'Akun tidak aktif' });

    await db.query('DELETE FROM refresh_token WHERE token_hash = $1', [hash(refreshToken)]);
    const token = buatToken(user);
    await simpanRefresh(user.id, token.refreshToken);
    res.json(token);
  } catch (e) {
    console.error(e);
    res.status(500).json({ pesan: 'Terjadi kesalahan server' });
  }
};

exports.logout = async (req, res) => {
  try {
    const { refreshToken } = req.body;
    if (refreshToken) await db.query('DELETE FROM refresh_token WHERE token_hash = $1', [hash(refreshToken)]);
    res.json({ pesan: 'Berhasil keluar' });
  } catch (e) {
    console.error(e);
    res.status(500).json({ pesan: 'Terjadi kesalahan server' });
  }
};

exports.me = async (req, res) => {
  const r = await db.query('SELECT * FROM users WHERE id = $1', [req.user.id]);
  if (!r.rowCount) return res.status(404).json({ pesan: 'Pengguna tidak ditemukan' });
  res.json(dataUser(r.rows[0]));
};