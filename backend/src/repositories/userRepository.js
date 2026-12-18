import pool from '../config/database.js';

const USER_AUTH_COLUMNS =
  'id, full_name, email, phone_number, user_role, password_hash, initials, badge_label, is_active';

const USER_PUBLIC_COLUMNS =
  'id, full_name, email, phone_number, user_role, initials, badge_label, is_active';

/**
 * Mencari pengguna berdasarkan alamat email (termasuk password_hash untuk verifikasi login).
 * @param {string} email
 */
export async function findByEmail(email) {
  const [rows] = await pool.execute(
    `SELECT ${USER_AUTH_COLUMNS} FROM users WHERE email = ? LIMIT 1`,
    [email]
  );
  return rows[0] || null;
}

/**
 * Mencari pengguna berdasarkan nomor WhatsApp ternormalisasi (termasuk password_hash).
 * @param {string} phoneNumber
 */
export async function findByPhoneNumber(phoneNumber) {
  const [rows] = await pool.execute(
    `SELECT ${USER_AUTH_COLUMNS} FROM users WHERE phone_number = ? LIMIT 1`,
    [phoneNumber]
  );
  return rows[0] || null;
}

/**
 * Memeriksa apakah email atau nomor telepon sudah terdaftar di tabel users.
 * @param {string} email
 * @param {string} phoneNumber
 */
export async function findByEmailOrPhone(email, phoneNumber) {
  const [rows] = await pool.execute(
    'SELECT id, email, phone_number FROM users WHERE email = ? OR phone_number = ? LIMIT 1',
    [email, phoneNumber]
  );
  return rows[0] || null;
}

/**
 * Mengambil profil publik pengguna berdasarkan ID.
 * @param {string} id
 */
export async function findById(id) {
  const [rows] = await pool.execute(
    `SELECT ${USER_PUBLIC_COLUMNS} FROM users WHERE id = ? LIMIT 1`,
    [id]
  );
  return rows[0] || null;
}

/**
 * Menyimpan akun pengguna baru ke database.
 * Catatan keamanan: pemanggil (authService) wajib memaksa user_role = 'Pelanggan' untuk registrasi publik.
 */
export async function createUser({
  id,
  full_name,
  email,
  phone_number,
  user_role,
  password_hash,
  initials,
  badge_label = null,
}) {
  await pool.execute(
    `INSERT INTO users (
      id, full_name, email, phone_number, user_role,
      password_hash, initials, badge_label, is_active
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`,
    [id, full_name, email, phone_number, user_role, password_hash, initials, badge_label]
  );

  return findById(id);
}

/**
 * Memperbarui password_hash akun pengguna berdasarkan ID (digunakan oleh seedPasswords).
 * @param {string} id
 * @param {string} passwordHash
 * @returns {Promise<number>} Jumlah baris yang terpengaruh.
 */
export async function updatePasswordHash(id, passwordHash) {
  const [result] = await pool.execute(
    'UPDATE users SET password_hash = ? WHERE id = ?',
    [passwordHash, id]
  );
  return result.affectedRows;
}

/**
 * Mengambil seluruh daftar pengguna tanpa kolom password_hash (khusus Admin).
 * Mendukung filter pencarian nama, email, nomor WhatsApp, atau ID.
 * @param {string} [search]
 */
export async function findAllUsers(search = '') {
  const conditions = [];
  const params = [];

  if (search) {
    const keyword = `%${search}%`;
    conditions.push('(full_name LIKE ? OR email LIKE ? OR phone_number LIKE ? OR id LIKE ?)');
    params.push(keyword, keyword, keyword, keyword);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const [rows] = await pool.execute(
    `SELECT ${USER_PUBLIC_COLUMNS}, created_at
     FROM users
     ${whereClause}
     ORDER BY created_at DESC, id ASC`,
    params
  );
  return rows;
}

/**
 * Memperbarui role dan badge_label akun pengguna (khusus Admin).
 * @param {string} id
 * @param {'Pelanggan'|'Admin'} userRole
 * @param {string|null} badgeLabel
 */
export async function updateUserRole(id, userRole, badgeLabel) {
  await pool.execute('UPDATE users SET user_role = ?, badge_label = ? WHERE id = ?', [
    userRole,
    badgeLabel,
    id,
  ]);
  return findById(id);
}

/**
 * Menghapus akun pengguna berdasarkan ID (khusus Admin).
 * @param {string} id
 * @returns {Promise<number>} Jumlah baris terhapus.
 */
export async function deleteUserById(id) {
  const [result] = await pool.execute('DELETE FROM users WHERE id = ?', [id]);
  return result.affectedRows;
}
