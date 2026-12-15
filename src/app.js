require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');

const app = express();
app.use(cors());
app.use(express.json());
app.use('/uploads', express.static(path.join(__dirname, '..', 'uploads')));

app.get('/', (req, res) => res.json({ status: 'OperKos API berjalan' }));
app.use('/api', require('./routes'));

app.use((err, req, res, next) => {
  console.error(err);
  if (err.name === 'MulterError' || /JPG atau PNG/.test(err.message)) {
    return res.status(400).json({
      pesan: 'Data tidak valid',
      errors: { foto: err.code === 'LIMIT_FILE_SIZE' ? 'Ukuran foto maksimal 2 MB' : err.message },
    });
  }
  res.status(500).json({ pesan: 'Terjadi kesalahan server' });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, '0.0.0.0', () => console.log(`Server berjalan di http://localhost:${PORT}`));
