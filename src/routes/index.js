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
const client = role('CLIENT');
const admin = role('ADMIN');

router.use('/auth', require('./auth'));

router.get('/kategori', auth, w(kategori.list));
router.post('/kategori', auth, admin, w(kategori.create));
router.put('/kategori/:id', auth, admin, w(kategori.update));
router.delete('/kategori/:id', auth, admin, w(kategori.remove));

router.get('/barang', auth, client, w(barang.list));
router.get('/barang/saya', auth, client, w(barang.saya));
router.get('/barang/:id', auth, client, w(barang.detail));
router.post('/barang', auth, client, upload.single('foto'), w(barang.create));
router.put('/barang/:id', auth, client, upload.single('foto'), w(barang.update));
router.delete('/barang/:id', auth, client, w(barang.remove));

router.get('/pesanan', auth, client, w(pesanan.list));
router.post('/pesanan', auth, client, w(pesanan.create));
router.get('/pesanan/:id', auth, client, w(pesanan.detail));
router.patch('/pesanan/:id/status', auth, client, w(pesanan.ubahStatus));
router.delete('/pesanan/:id', auth, client, w(pesanan.remove));

router.get('/favorit', auth, client, w(favorit.list));
router.post('/favorit', auth, client, w(favorit.create));
router.put('/favorit/:id', auth, client, w(favorit.update));
router.delete('/favorit/:id', auth, client, w(favorit.remove));

router.get('/users', auth, admin, w(user.list));
router.post('/users', auth, admin, w(user.create));
router.put('/users/:id', auth, admin, w(user.update));
router.delete('/users/:id', auth, admin, w(user.remove));

router.get('/profil', auth, w(user.profil));
router.put('/profil', auth, w(user.profilUbah));

module.exports = router;