const fs = require('fs');
const path = require('path');
const db = require('../config/db');

const SELECT = `
  SELECT p.id, p.barang_id, b.judul, b.harga, b.foto_url,
         p.pembeli_id, ub.nama AS pembeli, b.penjual_id, up.nama AS penjual,
         p.tanggal, p.status, p.catatan,
         CASE WHEN p.status IN ('Disetujui','Selesai') THEN ub.no_hp END AS hp_pembeli,
         CASE WHEN p.status IN ('Disetujui','Selesai') THEN up.no_hp END AS hp_penjual
  FROM pesanan p
  JOIN barang b ON b.id = p.barang_id
  JOIN users ub ON ub.id = p.pembeli_id
  JOIN users up ON up.id = b.penjual_id`;

exports.create = async (req, res) => {
  const { barang_id, catatan } = req.body;
  if (!barang_id) return res.status(400).json({ pesan: 'barang_id wajib diisi' });
  const b = await db.query('SELECT * FROM barang WHERE id = $1', [barang_id]);
  if (!b.rowCount) return res.status(404).json({ pesan: 'Barang tidak ditemukan' });
  if (b.rows[0].penjual_id === req.user.id) return res.status(400).json({ pesan: 'Tidak bisa memesan barang sendiri' });
  if (b.rows[0].status !== 'Tersedia') return res.status(409).json({ pesan: 'Barang sudah terjual' });
  try {
    const r = await db.query(
      'INSERT INTO pesanan (barang_id, pembeli_id, catatan) VALUES ($1,$2,$3) RETURNING id',
      [barang_id, req.user.id, catatan || null]);
    res.status(201).json({ pesan: 'Pesanan diajukan', id: r.rows[0].id });
  } catch (e) {
    if (e.code === '23505') return res.status(409).json({ pesan: 'Kamu sudah punya pesanan aktif untuk barang ini' });
    throw e;
  }
};

exports.saya = async (req, res) => {
  const r = await db.query(`${SELECT} WHERE p.pembeli_id = $1 ORDER BY p.tanggal DESC`, [req.user.id]);
  res.json(r.rows);
};

exports.masuk = async (req, res) => {
  const r = await db.query(`${SELECT} WHERE b.penjual_id = $1 ORDER BY p.tanggal DESC`, [req.user.id]);
  res.json(r.rows);
};

exports.detail = async (req, res) => {
  const r = await db.query(`${SELECT} WHERE p.id = $1`, [req.params.id]);
  const p = r.rows[0];
  if (!p) return res.status(404).json({ pesan: 'Pesanan tidak ditemukan' });
  if (![p.pembeli_id, p.penjual_id].includes(req.user.id) && req.user.role !== 'ADMIN')
    return res.status(403).json({ pesan: 'Tidak punya akses' });
  res.json(p);
};

exports.ubahCatatan = async (req, res) => {
  const r = await db.query(
    `UPDATE pesanan SET catatan = $1 WHERE id = $2 AND pembeli_id = $3 AND status = 'Diajukan' RETURNING id`,
    [req.body.catatan || null, req.params.id, req.user.id]);
  if (!r.rowCount) return res.status(400).json({ pesan: 'Catatan hanya bisa diubah pembeli saat status Diajukan' });
  res.json({ pesan: 'Catatan diperbarui' });
};

exports.ubahStatus = async (req, res) => {
  const { status } = req.body;
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const r = await client.query(
      `SELECT p.*, b.penjual_id FROM pesanan p JOIN barang b ON b.id = p.barang_id
       WHERE p.id = $1 FOR UPDATE OF p`, [req.params.id]);
    const p = r.rows[0];
    if (!p) { await client.query('ROLLBACK'); return res.status(404).json({ pesan: 'Pesanan tidak ditemukan' }); }
    const penjual = p.penjual_id === req.user.id;
    const pembeli = p.pembeli_id === req.user.id;
    if (!penjual && !pembeli) { await client.query('ROLLBACK'); return res.status(403).json({ pesan: 'Tidak punya akses' }); }

    const boleh =
      (status === 'Disetujui' && penjual && p.status === 'Diajukan') ||
      (status === 'Selesai' && penjual && p.status === 'Disetujui') ||
      (status === 'Dibatalkan' && ['Diajukan', 'Disetujui'].includes(p.status));
    if (!boleh) { await client.query('ROLLBACK'); return res.status(400).json({ pesan: 'Perubahan status tidak diizinkan' }); }

    await client.query('UPDATE pesanan SET status = $1 WHERE id = $2', [status, p.id]);
    if (status === 'Selesai') {
      await client.query("UPDATE barang SET status = 'Terjual' WHERE id = $1", [p.barang_id]);
      await client.query(
        "UPDATE pesanan SET status = 'Dibatalkan' WHERE barang_id = $1 AND id <> $2 AND status IN ('Diajukan','Disetujui')",
        [p.barang_id, p.id]);
    }
    await client.query('COMMIT');
    res.json({ pesan: `Status menjadi ${status}` });
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
};

exports.exportCsv = async (req, res) => {
  const r = await db.query(
    `${SELECT} WHERE p.pembeli_id = $1 OR b.penjual_id = $1 ORDER BY p.tanggal DESC`, [req.user.id]);
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const baris = ['id,barang,harga,pembeli,penjual,tanggal,status,catatan'];
  r.rows.forEach((p) => baris.push(
    [p.id, p.judul, p.harga, p.pembeli, p.penjual, new Date(p.tanggal).toISOString(), p.status, p.catatan].map(esc).join(',')));
  const csv = '\ufeff' + baris.join('\n');

  const d = new Date(); const pad = (n) => String(n).padStart(2, '0');
  const nama = `riwayat_pesanan_${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}.csv`;
  const dir = path.join(__dirname, '..', '..', 'exports');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, nama), csv);

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${nama}"`);
  res.send(csv);
};