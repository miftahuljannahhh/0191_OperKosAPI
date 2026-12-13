const db = require('../config/db');

exports.list = async (req, res) => {
  const r = await db.query(
    `SELECT f.id, f.barang_id, f.catatan, b.judul, b.harga, b.foto_url, b.status
     FROM favorit f JOIN barang b ON b.id = f.barang_id
     WHERE f.user_id = $1 ORDER BY f.id DESC`, [req.user.id]);
  res.json(r.rows);
};

exports.create = async (req, res) => {
  const { barang_id, catatan } = req.body;
  if (!barang_id) return res.status(400).json({ pesan: 'barang_id wajib diisi' });
  try {
    const r = await db.query(
      'INSERT INTO favorit (user_id, barang_id, catatan) VALUES ($1,$2,$3) RETURNING id',
      [req.user.id, barang_id, catatan || null]);
    res.status(201).json({ pesan: 'Ditambahkan ke favorit', id: r.rows[0].id });
  } catch (e) {
    if (e.code === '23505') return res.status(409).json({ pesan: 'Sudah ada di favorit' });
    if (e.code === '23503') return res.status(404).json({ pesan: 'Barang tidak ditemukan' });
    throw e;
  }
};

exports.update = async (req, res) => {
  const r = await db.query('UPDATE favorit SET catatan = $1 WHERE id = $2 AND user_id = $3 RETURNING id',
    [req.body.catatan || null, req.params.id, req.user.id]);
  if (!r.rowCount) return res.status(404).json({ pesan: 'Favorit tidak ditemukan' });
  res.json({ pesan: 'Catatan diperbarui' });
};

exports.remove = async (req, res) => {
  const r = await db.query('DELETE FROM favorit WHERE id = $1 AND user_id = $2', [req.params.id, req.user.id]);
  if (!r.rowCount) return res.status(404).json({ pesan: 'Favorit tidak ditemukan' });
  res.json({ pesan: 'Dihapus dari favorit' });
};