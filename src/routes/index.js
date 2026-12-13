const router = require('express').Router();
const auth = require('../middleware/auth');
const role = require('../middleware/role');
const upload = require('../middleware/upload');
const kategori = require('../controllers/kategoriController');
const barang = require('../controllers/barangController');
const pesanan = require('../controllers/pesananController');
const favorit = require('../controllers/favoritController');
const user = require('../controllers/userController');

const w = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

router.use('/auth', require('./auth'));

router.get('/kategori', auth, w(kategori.list));
router.post('/admin/kategori', auth, role('ADMIN'), w(kategori.create));
router.put('/admin/kategori/:id', auth, role('ADMIN'), w(kategori.update));
router.delete('/admin/kategori/:id', auth, role('ADMIN'), w(kategori.remove));

router.get('/barang', auth, w(barang.list));
router.get('/barang/saya', auth, w(barang.saya));
router.get('/barang/:id', auth, w(barang.detail));
router.post('/barang', auth, upload.single('foto'), w(barang.create));
router.put('/barang/:id', auth, upload.single('foto'), w(barang.update));
router.delete('/barang/:id', auth, w(barang.remove));

router.post('/pesanan', auth, w(pesanan.create));
router.get('/pesanan/saya', auth, w(pesanan.saya));
router.get('/pesanan/masuk', auth, w(pesanan.masuk));
router.get('/pesanan/export', auth, w(pesanan.exportCsv));
router.get('/pesanan/:id', auth, w(pesanan.detail));
router.put('/pesanan/:id/catatan', auth, w(pesanan.ubahCatatan));
router.put('/pesanan/:id/status', auth, w(pesanan.ubahStatus));

router.get('/favorit', auth, w(favorit.list));
router.post('/favorit', auth, w(favorit.create));
router.put('/favorit/:id', auth, w(favorit.update));
router.delete('/favorit/:id', auth, w(favorit.remove));

router.put('/profil', auth, w(user.profilUbah));
router.get('/admin/users', auth, role('ADMIN'), w(user.list));
router.put('/admin/users/:id', auth, role('ADMIN'), w(user.update));
router.delete('/admin/users/:id', auth, role('ADMIN'), w(user.remove));

module.exports = router;