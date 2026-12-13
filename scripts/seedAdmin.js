require('dotenv').config();
const bcrypt = require('bcryptjs');
const db = require('../src/config/db');

(async () => {
  const email = 'admin@operkos.com';
  const password = 'Admin123!';
  const hash = await bcrypt.hash(password, 10);
  await db.query(
    `INSERT INTO users (nama, email, password_hash, role)
     VALUES ('Admin OperKos', $1, $2, 'ADMIN') ON CONFLICT (email) DO NOTHING`,
    [email, hash]
  );
  console.log('Admin siap ->', email, '/', password);
  await db.end();
})().catch((e) => { console.error(e); process.exit(1); });