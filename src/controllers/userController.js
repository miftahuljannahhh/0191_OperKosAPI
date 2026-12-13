const db = require('../config/db');

const KOLOM = 'id, nama, email, no_hp, role, aktif';

exports.list = async (req, res) => {
  const r = await db.query(`SELECT ${KOLOM} FROM users ORDER BY id`);
  res.json(r.rows);
};

exports.update = async (req, res) => {
  const id = Number(req.params.id);
  if (id === req.user.id) return res.status(400).json({ pesan: 'Tidak bisa mengubah akun sendiri' });
  const { role, aktif } = req.body;
  if (role && !['ADMIN', 'CLIENT'].includes(role)) return res.status(400).json({ pesan: 'Role tidak valid' });
  const r = await db.query(
    `UPDATE users SET role = COALESCE($1, role), aktif = COALESCE($2, aktif) WHERE id = $3 RETURNING ${KOLOM}`,
    [role ?? null, aktif ?? null, id]);
  if (!r.rowCount) return res.status(404).json({ pesan: 'Pengguna tidak ditemukan' });
  res.json(r.rows[0]);
};

exports.remove = async (req, res) => {
  const id = Number(req.params.id);
  if (id === req.user.id) return res.status(400).json({ pesan: 'Tidak bisa menghapus akun sendiri' });
  const aktif = await db.query(
    `SELECT 1 FROM pesanan p JOIN barang b ON b.id = p.barang_id
     WHERE (p.pembeli_id = $1 OR b.penjual_id = $1) AND p.status IN ('Diajukan','Disetujui')`, [id]);
  if (aktif.rowCount) return res.status(409).json({ pesan: 'Pengguna masih punya pesanan aktif' });
  const r = await db.query('DELETE FROM users WHERE id = $1', [id]);
  if (!r.rowCount) return res.status(404).json({ pesan: 'Pengguna tidak ditemukan' });
  res.json({ pesan: 'Pengguna dihapus' });
};

exports.profilUbah = async (req, res) => {
  const { nama, no_hp } = req.body;
  if (!nama) return res.status(400).json({ pesan: 'Nama wajib diisi' });
  const r = await db.query(`UPDATE users SET nama = $1, no_hp = $2 WHERE id = $3 RETURNING ${KOLOM}`,
    [nama, no_hp || null, req.user.id]);
  res.json(r.rows[0]);
};