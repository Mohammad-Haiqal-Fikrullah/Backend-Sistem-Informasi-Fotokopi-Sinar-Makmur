import mysql from 'mysql2/promise';
import env from './env.js';

// Pool koneksi MySQL bersama agar efisien dan aman untuk transaksi konkuren
const pool = mysql.createPool({
  host: env.db.host,
  port: env.db.port,
  user: env.db.user,
  password: env.db.password,
  database: env.db.name,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  connectTimeout: 5000,
});

/**
 * Menguji koneksi ke server MySQL dengan query ringan SELECT 1.
 * @returns {Promise<boolean>} true jika koneksi pool aktif dan database merespons.
 */
export async function testDatabaseConnection() {
  const [rows] = await pool.execute('SELECT 1 AS ok');
  return Array.isArray(rows) && rows.length > 0;
}

export default pool;
