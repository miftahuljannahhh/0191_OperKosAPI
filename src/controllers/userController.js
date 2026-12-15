const bcrypt = require('bcryptjs');
const db = require('../config/db');
const v = require('../utils/validasi');

const KOLOM = 'id, nama, email, no_hp, role, aktif';
const ROLE = ['ADMIN', 'CLIENT'];

exports.list = async (req, res) => {
  const search = (req.query.search || '').trim();
  const r = await db.query(
    `SELECT ${KOLOM} FROM users WHERE nama ILIKE $1 OR email ILIKE $1 ORDER BY id`, [`%${search}%`]);
  res.json(r.rows);
};

exports.create = async (req, res) => {
  const err = v.akun(req.body);
  const role = req.body.role || 'CLIENT';
  if (!ROLE.includes(role)) err.role = 'Peran harus ADMIN atau CLIENT';
  if (!v.kosong(err)) return v.kirim(res, err);

  const ada = await db.query('SELECT 1 FROM users WHERE email = $1', [req.body.email.toLowerCase()]);
  if (ada.rowCount) return res.status(409).json({ pesan: 'Email sudah terdaftar', errors: { email: 'Email sudah terdaftar' } });

  const hash = await bcrypt.hash(req.body.password, 10);
  const r = await db.query(
    `INSERT INTO users (nama, email, no_hp, password_hash, role) VALUES ($1,$2,$3,$4,$5) RETURNING ${KOLOM}`,
    [req.body.nama.trim(), req.body.email.toLowerCase(), req.body.no_hp, hash, role]);
  res.status(201).json(r.rows[0]);
};

exports.update = async (req, res) => {
  const id = Number(req.params.id);
  const { nama, role, aktif } = req.body;
  if (role !== undefined && !ROLE.includes(role)) return res.status(400).json({ pesan: 'Data tidak valid', errors: { role: 'Peran tidak valid' } });
  if (nama !== undefined && (!String(nama).trim() || String(nama).length > 100))
    return res.status(400).json({ pesan: 'Data tidak valid', errors: { nama: 'Nama wajib diisi, maksimal 100 karakter' } });
  if (id === req.user.id && (aktif === false || (role !== undefined && role !== 'ADMIN')))
    return res.status(409).json({ pesan: 'Admin tidak dapat menonaktifkan atau menurunkan peran akunnya sendiri' });

  const r = await db.query(
    `UPDATE users SET nama = COALESCE($1, nama), role = COALESCE($2, role), aktif = COALESCE($3, aktif)
     WHERE id = $4 RETURNING ${KOLOM}`,
    [nama !== undefined ? String(nama).trim() : null, role ?? null, aktif ?? null, id]);
  if (!r.rowCount) return res.status(404).json({ pesan: 'Pengguna tidak ditemukan' });
  res.json(r.rows[0]);
};

exports.remove = async (req, res) => {
  const id = Number(req.params.id);
  if (id === req.user.id) return res.status(409).json({ pesan: 'Admin tidak dapat menghapus akunnya sendiri' });
  const aktif = await db.query(
    `SELECT 1 FROM pesanan p JOIN barang b ON b.id = p.barang_id
     WHERE (p.pembeli_id = $1 OR b.penjual_id = $1) AND p.status IN ('Diajukan','Disetujui')`, [id]);
  if (aktif.rowCount) return res.status(409).json({ pesan: 'Akun masih terlibat pesanan aktif' });
  const r = await db.query('DELETE FROM users WHERE id = $1', [id]);
  if (!r.rowCount) return res.status(404).json({ pesan: 'Pengguna tidak ditemukan' });
  res.json({ pesan: 'Akun dihapus' });
};

exports.profil = async (req, res) => {
  const r = await db.query(`SELECT ${KOLOM} FROM users WHERE id = $1`, [req.user.id]);
  if (!r.rowCount) return res.status(404).json({ pesan: 'Pengguna tidak ditemukan' });
  res.json(r.rows[0]);
};

exports.profilUbah = async (req, res) => {
  const err = v.akun({ ...req.body, email: 'x@x.x' }, { password: false });
  delete err.email;
  if (!v.kosong(err)) return v.kirim(res, err);
  const r = await db.query(`UPDATE users SET nama = $1, no_hp = $2 WHERE id = $3 RETURNING ${KOLOM}`,
    [req.body.nama.trim(), req.body.no_hp, req.user.id]);
  res.json(r.rows[0]);
};