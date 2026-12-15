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

const STATUS = ['Diajukan', 'Disetujui', 'Selesai', 'Dibatalkan'];

exports.create = async (req, res) => {
  const { barang_id } = req.body;
  const catatan = (req.body.catatan || '').trim();
  if (!barang_id) return res.status(400).json({ pesan: 'Data tidak valid', errors: { barang_id: 'Barang wajib dipilih' } });
  if (catatan.length > 300)
    return res.status(400).json({ pesan: 'Data tidak valid', errors: { catatan: 'Catatan maksimal 300 karakter' } });

  const b = await db.query('SELECT * FROM barang WHERE id = $1', [barang_id]);
  if (!b.rowCount) return res.status(404).json({ pesan: 'Barang tidak ditemukan' });
  if (b.rows[0].penjual_id === req.user.id) return res.status(400).json({ pesan: 'Tidak dapat memesan barang sendiri' });
  if (b.rows[0].status !== 'Tersedia') return res.status(409).json({ pesan: 'Barang sudah terjual' });
  try {
    const r = await db.query(
      'INSERT INTO pesanan (barang_id, pembeli_id, catatan) VALUES ($1,$2,$3) RETURNING id',
      [barang_id, req.user.id, catatan || null]);
    res.status(201).json({ pesan: 'Pesanan diajukan', id: r.rows[0].id });
  } catch (e) {
    if (e.code === '23505') return res.status(409).json({ pesan: 'Kamu sudah memiliki pesanan aktif untuk barang ini' });
    throw e;
  }
};

exports.list = async (req, res) => {
  const masuk = req.query.tipe === 'masuk';
  const cond = [masuk ? 'b.penjual_id = $1' : 'p.pembeli_id = $1'];
  const val = [req.user.id];
  const search = (req.query.search || '').trim();
  if (search) { val.push(`%${search}%`); cond.push(`b.judul ILIKE $${val.length}`); }
  if (req.query.status) {
    if (!STATUS.includes(req.query.status)) return res.status(400).json({ pesan: 'Status tidak valid' });
    val.push(req.query.status); cond.push(`p.status = $${val.length}`);
  }
  const r = await db.query(`${SELECT} WHERE ${cond.join(' AND ')} ORDER BY p.tanggal DESC`, val);
  res.json(r.rows);
};

exports.detail = async (req, res) => {
  const r = await db.query(`${SELECT} WHERE p.id = $1`, [req.params.id]);
  const p = r.rows[0];
  if (!p) return res.status(404).json({ pesan: 'Pesanan tidak ditemukan' });
  if (![p.pembeli_id, p.penjual_id].includes(req.user.id)) return res.status(403).json({ pesan: 'Tidak memiliki akses' });
  res.json(p);
};

exports.ubahStatus = async (req, res) => {
  const { status } = req.body;
  if (!STATUS.includes(status) || status === 'Diajukan')
    return res.status(400).json({ pesan: 'Status tidak valid' });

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
    if (!penjual && !pembeli) { await client.query('ROLLBACK'); return res.status(403).json({ pesan: 'Tidak memiliki akses' }); }

    const boleh =
      (penjual && p.status === 'Diajukan' && ['Disetujui', 'Dibatalkan'].includes(status)) ||
      (penjual && p.status === 'Disetujui' && ['Selesai', 'Dibatalkan'].includes(status)) ||
      (pembeli && ['Diajukan', 'Disetujui'].includes(p.status) && status === 'Dibatalkan');
    if (!boleh) { await client.query('ROLLBACK'); return res.status(409).json({ pesan: 'Perubahan status tidak diizinkan' }); }

    await client.query('UPDATE pesanan SET status = $1 WHERE id = $2', [status, p.id]);
    if (status === 'Selesai') await client.query("UPDATE barang SET status = 'Terjual' WHERE id = $1", [p.barang_id]);
    await client.query('COMMIT');
    res.json({ pesan: `Status pesanan menjadi ${status}` });
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
};

exports.remove = async (req, res) => {
  const r = await db.query('SELECT pembeli_id, status FROM pesanan WHERE id = $1', [req.params.id]);
  const p = r.rows[0];
  if (!p) return res.status(404).json({ pesan: 'Pesanan tidak ditemukan' });
  if (p.pembeli_id !== req.user.id) return res.status(403).json({ pesan: 'Hanya pembeli yang dapat menghapus pesanan' });
  if (!['Selesai', 'Dibatalkan'].includes(p.status))
    return res.status(409).json({ pesan: 'Hanya pesanan Selesai atau Dibatalkan yang dapat dihapus' });
  await db.query('DELETE FROM pesanan WHERE id = $1', [req.params.id]);
  res.json({ pesan: 'Pesanan dihapus' });
};