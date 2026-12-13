module.exports = (...peran) => (req, res, next) => {
    if (!req.user || !peran.includes(req.user.role)) {
      return res.status(403).json({ pesan: 'Tidak punya akses' });
    }
    next();
  };