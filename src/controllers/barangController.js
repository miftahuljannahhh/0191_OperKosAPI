const fs = require('fs');
const path = require('path');
const db = require('../config/db');
const v = require('../utils/validasi');

const SELECT = `
  SELECT b.id, b.judul, b.harga, b.kondisi, b.deskripsi, b.foto_url, b.status, b.dibuat,
         b.kategori_id, k.nama AS kategori, b.penjual_id, u.nama AS penjual
  FROM barang b
  JOIN kategori k ON k.id = b.kategori_id
  JOIN users u ON u.id = b.penjual_id`;

function hapusFile(fotoUrl) {
  if (!fotoUrl) return;
  fs.unlink(path.join(__dirname, '..', '..', fotoUrl.replace(/^\//, '')), () => {});
}

function filter(req, cond, val) {
  const search = (req.query.search || '').trim();
  if (search) {
    val.push(`%${search}%`);
    cond.push(`(b.judul ILIKE $${val.length} OR b.deskripsi ILIKE $${val.length})`);
  }
  if (req.query.kategori_id) {
    val.push(req.query.kategori_id);
    cond.push(`b.kategori_id = $${val.length}`);
  }
}

exports.list = async (req, res) => {
  const cond = ["b.status = 'Tersedia'", 'b.penjual_id <> $1'];
  const val = [req.user.id];
  filter(req, cond, val);
  const r = await db.query(`${SELECT} WHERE ${cond.join(' AND ')} ORDER BY b.dibuat DESC`, val);
  res.json(r.rows);
};

exports.saya = async (req, res) => {
  const cond = ['b.penjual_id = $1'];
  const val = [req.user.id];
  filter(req, cond, val);
  const r = await db.query(`${SELECT} WHERE ${cond.join(' AND ')} ORDER BY b.dibuat DESC`, val);
  res.json(r.rows);
};

exports.detail = async (req, res) => {
  const r = await db.query(`${SELECT} WHERE b.id = $1`, [req.params.id]);
  if (!r.rowCount) return res.status(404).json({ pesan: 'Barang tidak ditemukan' });
  res.json(r.rows[0]);
};

exports.create = async (req, res) => {
  const err = v.barang(req.body, { fotoWajib: true, file: req.file });
  if (!v.kosong(err)) {
    if (req.file) hapusFile(`/uploads/${req.file.filename}`);
    return v.kirim(res, err);
  }
  try {
    const r = await db.query(
      `INSERT INTO barang (penjual_id, kategori_id, judul, harga, kondisi, deskripsi, foto_url)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
      [req.user.id, req.body.kategori_id, req.body.judul.trim(), req.body.harga, req.body.kondisi,
       req.body.deskripsi.trim(), `/uploads/${req.file.filename}`]);
    res.status(201).json({ pesan: 'Barang ditambahkan', id: r.rows[0].id });
  } catch (e) {
    hapusFile(`/uploads/${req.file.filename}`);
    if (e.code === '23503') return v.kirim(res, { kategori_id: 'Kategori tidak valid' });
    throw e;
  }
};

async function ambilMilik(req, res) {
  const r = await db.query('SELECT * FROM barang WHERE id = $1', [req.params.id]);
  if (!r.rowCount) { res.status(404).json({ pesan: 'Barang tidak ditemukan' }); return null; }
  if (r.rows[0].penjual_id !== req.user.id) {
    res.status(403).json({ pesan: 'Hanya pemilik yang dapat mengubah atau menghapus barang' });
    return null;
  }
  return r.rows[0];
}

exports.update = async (req, res) => {
  const lama = await ambilMilik(req, res);
  if (!lama) { if (req.file) hapusFile(`/uploads/${req.file.filename}`); return; }
  if (lama.status === 'Terjual') {
    if (req.file) hapusFile(`/uploads/${req.file.filename}`);
    return res.status(409).json({ pesan: 'Barang yang sudah Terjual tidak dapat diubah' });
  }
  const err = v.barang(req.body);
  if (!v.kosong(err)) {
    if (req.file) hapusFile(`/uploads/${req.file.filename}`);
    return v.kirim(res, err);
  }
  const foto = req.file ? `/uploads/${req.file.filename}` : lama.foto_url;
  await db.query(
    `UPDATE barang SET kategori_id=$1, judul=$2, harga=$3, kondisi=$4, deskripsi=$5, foto_url=$6 WHERE id=$7`,
    [req.body.kategori_id, req.body.judul.trim(), req.body.harga, req.body.kondisi, req.body.deskripsi.trim(), foto, lama.id]);
  if (req.file) hapusFile(lama.foto_url);
  res.json({ pesan: 'Barang diperbarui' });
};

exports.remove = async (req, res) => {
  const lama = await ambilMilik(req, res);
  if (!lama) return;
  const aktif = await db.query(
    "SELECT 1 FROM pesanan WHERE barang_id = $1 AND status IN ('Diajukan','Disetujui')", [lama.id]);
  if (aktif.rowCount) return res.status(409).json({ pesan: 'Barang masih memiliki pesanan aktif' });
  await db.query('DELETE FROM barang WHERE id = $1', [lama.id]);
  hapusFile(lama.foto_url);
  res.json({ pesan: 'Barang dihapus' });
};