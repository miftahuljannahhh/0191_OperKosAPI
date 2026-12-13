const db = require('../config/db');

exports.list = async (req, res) => {
  const r = await db.query('SELECT id, nama FROM kategori ORDER BY nama');
  res.json(r.rows);
};

exports.create = async (req, res) => {
  const nama = (req.body.nama || '').trim();
  if (!nama) return res.status(400).json({ pesan: 'Nama kategori wajib diisi' });
  try {
    const r = await db.query('INSERT INTO kategori (nama) VALUES ($1) RETURNING id, nama', [nama]);
    res.status(201).json(r.rows[0]);
  } catch (e) {
    if (e.code === '23505') return res.status(409).json({ pesan: 'Kategori sudah ada' });
    throw e;
  }
};

exports.update = async (req, res) => {
  const nama = (req.body.nama || '').trim();
  if (!nama) return res.status(400).json({ pesan: 'Nama kategori wajib diisi' });
  try {
    const r = await db.query('UPDATE kategori SET nama = $1 WHERE id = $2 RETURNING id, nama', [nama, req.params.id]);
    if (!r.rowCount) return res.status(404).json({ pesan: 'Kategori tidak ditemukan' });
    res.json(r.rows[0]);
  } catch (e) {
    if (e.code === '23505') return res.status(409).json({ pesan: 'Kategori sudah ada' });
    throw e;
  }
};

exports.remove = async (req, res) => {
  try {
    const r = await db.query('DELETE FROM kategori WHERE id = $1', [req.params.id]);
    if (!r.rowCount) return res.status(404).json({ pesan: 'Kategori tidak ditemukan' });
    res.json({ pesan: 'Kategori dihapus' });
  } catch (e) {
    if (e.code === '23503') return res.status(409).json({ pesan: 'Kategori masih dipakai barang' });
    throw e;
  }
};