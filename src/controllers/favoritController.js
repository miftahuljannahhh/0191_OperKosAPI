const db = require('../config/db');

const salah = (res, field, msg) => res.status(400).json({ pesan: 'Data tidak valid', errors: { [field]: msg } });

exports.list = async (req, res) => {
  const val = [req.user.id];
  let cari = '';
  const search = (req.query.search || '').trim();
  if (search) { val.push(`%${search}%`); cari = 'AND (b.judul ILIKE $2 OR f.catatan ILIKE $2)'; }
  const r = await db.query(
    `SELECT f.id, f.barang_id, f.catatan, b.judul, b.harga, b.foto_url, b.status
     FROM favorit f JOIN barang b ON b.id = f.barang_id
     WHERE f.user_id = $1 ${cari} ORDER BY f.id DESC`, val);
  res.json(r.rows);
};

exports.create = async (req, res) => {
  const { barang_id } = req.body;
  const catatan = (req.body.catatan || '').trim();
  if (!barang_id) return salah(res, 'barang_id', 'Barang wajib dipilih');
  if (catatan.length > 200) return salah(res, 'catatan', 'Catatan maksimal 200 karakter');

  const b = await db.query('SELECT penjual_id FROM barang WHERE id = $1', [barang_id]);
  if (!b.rowCount) return res.status(404).json({ pesan: 'Barang tidak ditemukan' });
  if (b.rows[0].penjual_id === req.user.id) return res.status(400).json({ pesan: 'Tidak dapat memfavoritkan barang sendiri' });
  try {
    const r = await db.query(
      'INSERT INTO favorit (user_id, barang_id, catatan) VALUES ($1,$2,$3) RETURNING id',
      [req.user.id, barang_id, catatan || null]);
    res.status(201).json({ pesan: 'Ditambahkan ke favorit', id: r.rows[0].id });
  } catch (e) {
    if (e.code === '23505') return res.status(409).json({ pesan: 'Barang sudah ada di favorit' });
    throw e;
  }
};

exports.update = async (req, res) => {
  const catatan = (req.body.catatan || '').trim();
  if (catatan.length > 200) return salah(res, 'catatan', 'Catatan maksimal 200 karakter');
  const r = await db.query('UPDATE favorit SET catatan = $1 WHERE id = $2 AND user_id = $3 RETURNING id',
    [catatan || null, req.params.id, req.user.id]);
  if (!r.rowCount) return res.status(404).json({ pesan: 'Favorit tidak ditemukan' });
  res.json({ pesan: 'Catatan diperbarui' });
};

exports.remove = async (req, res) => {
  const r = await db.query('DELETE FROM favorit WHERE id = $1 AND user_id = $2', [req.params.id, req.user.id]);
  if (!r.rowCount) return res.status(404).json({ pesan: 'Favorit tidak ditemukan' });
  res.json({ pesan: 'Dihapus dari favorit' });
};