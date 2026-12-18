import bcrypt from 'bcryptjs';
import pool from '../config/database.js';
import * as userRepository from '../repositories/userRepository.js';

const BCRYPT_SALT_ROUNDS = 10;

// Daftar akun bawaan dari sot_backend/database/demoData.sql yang perlu hash bcryptjs valid
const SEED_ACCOUNT_PASSWORDS = [
  { id: 'usr-1', label: 'Rizky Pratama (Pelanggan)', plainPassword: 'password123' },
  { id: 'usr-2', label: 'Nadia Putri (Pelanggan)', plainPassword: 'password123' },
  { id: 'admin-1', label: 'Admin Arena Panggulaan (Admin)', plainPassword: 'admin123' },
];

/**
 * Mengisi hash bcryptjs valid untuk akun demo pada database arenabook_db.
 */
async function runSeedPasswords() {
  console.log('[SeedPasswords] Memulai pembaruan hash kata sandi akun demo...');

  try {
    for (const account of SEED_ACCOUNT_PASSWORDS) {
      const passwordHash = await bcrypt.hash(account.plainPassword, BCRYPT_SALT_ROUNDS);
      const affectedRows = await userRepository.updatePasswordHash(account.id, passwordHash);

      if (affectedRows > 0) {
        console.log(`[SeedPasswords] Berhasil memperbarui hash untuk ${account.id} (${account.label}).`);
      } else {
        console.warn(
          `[SeedPasswords] Akun ${account.id} tidak ditemukan di tabel users. Pastikan demoData.sql sudah diimpor.`
        );
      }
    }
  } catch (error) {
    console.error('[SeedPasswords] Gagal memperbarui password hash:', error?.message || error);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

runSeedPasswords();
