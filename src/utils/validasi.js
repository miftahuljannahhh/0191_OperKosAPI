const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const KONDISI = ['Seperti Baru', 'Bagus', 'Layak Pakai'];

function akun(d, { password = true } = {}) {
  const e = {};
  if (!d.nama || !String(d.nama).trim()) e.nama = 'Nama wajib diisi';
  else if (String(d.nama).length > 100) e.nama = 'Nama maksimal 100 karakter';
  if (!d.email || !EMAIL.test(d.email)) e.email = 'Email tidak valid';
  if (!/^\d{10,15}$/.test(d.no_hp || '')) e.no_hp = 'Nomor HP harus angka 10-15 digit';
  if (password) {
    if (!d.password || d.password.length < 8) e.password = 'Password minimal 8 karakter';
    else if (d.konfirmasi_password !== undefined && d.konfirmasi_password !== d.password)
      e.konfirmasi_password = 'Konfirmasi password tidak sama';
  }
  return e;
}

function barang(d, { fotoWajib = false, file = null } = {}) {
  const e = {};
  const judul = (d.judul || '').trim();
  if (judul.length < 3 || judul.length > 100) e.judul = 'Judul 3-100 karakter';
  if (d.harga === undefined || d.harga === '' || isNaN(Number(d.harga)) || Number(d.harga) < 0)
    e.harga = 'Harga harus angka dan minimal 0';
  if (!d.kategori_id) e.kategori_id = 'Kategori wajib dipilih';
  if (!KONDISI.includes(d.kondisi)) e.kondisi = 'Kondisi: Seperti Baru, Bagus, atau Layak Pakai';
  const desk = (d.deskripsi || '').trim();
  if (!desk) e.deskripsi = 'Deskripsi wajib diisi';
  else if (desk.length > 1000) e.deskripsi = 'Deskripsi maksimal 1000 karakter';
  if (fotoWajib && !file) e.foto = 'Foto wajib dipilih';
  return e;
}

const kosong = (e) => Object.keys(e).length === 0;
const kirim = (res, e) => res.status(400).json({ pesan: 'Data tidak valid', errors: e });

module.exports = { akun, barang, kosong, kirim, KONDISI };