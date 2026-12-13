const fs = require('fs');
const path = require('path');
const db = require('../config/db');

const SELECT = `
  SELECT b.id, b.judul, b.harga, b.kondisi, b.deskripsi, b.foto_url, b.status, b.dibuat,
         b.kategori_id, k.nama AS kategori, b.penjual_id, u.nama AS penjual
  FROM barang b
  JOIN kategori k ON k.id = b.kategori_id
  JOIN users u ON u.id = b.penjual_id`;

function hapusFoto(fotoUrl) {
  if (!fotoUrl) return;
  const p = path.join(__dirname, '..', '..', fotoUrl.replace(/^\//, ''));
  fs.unlink(p, () => {});
}

exports.list = async (req, res) => {
  const { q, kategori_id } = req.query;
  const cond = ["b.status = 'Tersedia'"];
  const val = [];
  if (q) { val.push(`%${q}%`); cond.push(`b.judul ILIKE $${val.length}`); }
  if (kategori_id) { val.push(kategori_id); cond.push(`b.kategori_id = $${val.length}`); }
  const r = await db.query(`${SELECT} WHERE ${cond.join(' AND ')} ORDER BY b.dibuat DESC`, val);
  res.json(r.rows);
};

exports.saya = async (req, res) => {
  const r = await db.query(`${SELECT} WHERE b.penjual_id = $1 ORDER BY b.dibuat DESC`, [req.user.id]);
  res.json(r.rows);
};

exports.detail = async (req, res) => {
  const r = await db.query(`${SELECT} WHERE b.id = $1`, [req.params.id]);
  if (!r.rowCount) return res.status(404).json({ pesan: 'Barang tidak ditemukan' });
  res.json(r.rows[0]);
};

function validasi(b) {
  if (!b.judul || !b.kategori_id || !b.kondisi) return 'Judul, kategori, dan kondisi wajib diisi';
  if (b.harga === undefined || isNaN(Number(b.harga)) || Number(b.harga) < 0) return 'Harga tidak valid';
  return null;
}

exports.create = async (req, res) => {
  const err = validasi(req.body);
  if (err) return res.status(400).json({ pesan: err });
  const foto = req.file ? `/uploads/${req.file.filename}` : null;
  try {
    const r = await db.query(
      `INSERT INTO barang (penjual_id, kategori_id, judul, harga, kondisi, deskripsi, foto_url)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
      [req.user.id, req.body.kategori_id, req.body.judul, req.body.harga, req.body.kondisi, req.body.deskripsi || null, foto]);
    res.status(201).json({ pesan: 'Barang ditambahkan', id: r.rows[0].id });
  } catch (e) {
    if (e.code === '23503') return res.status(400).json({ pesan: 'Kategori tidak valid' });
    throw e;
  }
};

async function ambilMilik(req, res) {
  const r = await db.query('SELECT * FROM barang WHERE id = $1', [req.params.id]);
  if (!r.rowCount) { res.status(404).json({ pesan: 'Barang tidak ditemukan' }); return null; }
  const b = r.rows[0];
  if (b.penjual_id !== req.user.id && req.user.role !== 'ADMIN') {
    res.status(403).json({ pesan: 'Bukan barang milikmu' }); return null;
  }
  return b;
}

exports.update = async (req, res) => {
  const lama = await ambilMilik(req, res); if (!lama) return;
  const data = { ...lama, ...req.body };
  const err = validasi(data);
  if (err) return res.status(400).json({ pesan: err });
  const foto = req.file ? `/uploads/${req.file.filename}` : lama.foto_url;
  await db.query(
    `UPDATE barang SET kategori_id=$1, judul=$2, harga=$3, kondisi=$4, deskripsi=$5, foto_url=$6 WHERE id=$7`,
    [data.kategori_id, data.judul, data.harga, data.kondisi, data.deskripsi, foto, lama.id]);
  if (req.file) hapusFoto(lama.foto_url);
  res.json({ pesan: 'Barang diperbarui' });
};

exports.remove = async (req, res) => {
  const lama = await ambilMilik(req, res); if (!lama) return;
  const aktif = await db.query(
    "SELECT 1 FROM pesanan WHERE barang_id = $1 AND status IN ('Diajukan','Disetujui')", [lama.id]);
  if (aktif.rowCount) return res.status(409).json({ pesan: 'Masih ada pesanan aktif untuk barang ini' });
  await db.query('DELETE FROM barang WHERE id = $1', [lama.id]);
  hapusFoto(lama.foto_url);
  res.json({ pesan: 'Barang dihapus' });
};