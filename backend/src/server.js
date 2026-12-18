import app from './app.js';
import pool, { testDatabaseConnection } from './config/database.js';
import env from './config/env.js';

const server = app.listen(env.port, async () => {
  console.log(`[ArenaBook API] Server berjalan di http://localhost:${env.port} (${env.nodeEnv})`);

  // Uji konektivitas MySQL saat startup agar status kesiapan database langsung terlihat di log
  try {
    await testDatabaseConnection();
    console.log(`[ArenaBook API] Koneksi MySQL (${env.db.host}:${env.db.port}/${env.db.name}) berhasil.`);
  } catch (error) {
    console.warn(
      `[ArenaBook API] Peringatan: Koneksi MySQL (${env.db.host}:${env.db.port}/${env.db.name}) gagal saat startup:`,
      error?.message || error
    );
  }
});

let isShuttingDown = false;

/**
 * Menutup HTTP server dan pool koneksi MySQL secara bersih saat menerima sinyal berhenti.
 */
async function gracefulShutdown(signal) {
  if (isShuttingDown) {
    return;
  }
  isShuttingDown = true;

  console.log(`\n[ArenaBook API] Menerima sinyal ${signal}, menutup server...`);

  server.close(async (closeErr) => {
    if (closeErr) {
      console.error('[ArenaBook API] Gagal menutup HTTP server:', closeErr);
    }

    try {
      await pool.end();
      console.log('[ArenaBook API] Pool koneksi MySQL ditutup.');
    } catch (poolErr) {
      console.error('[ArenaBook API] Gagal menutup pool MySQL:', poolErr);
    } finally {
      process.exit(closeErr ? 1 : 0);
    }
  });
}

process.on('SIGINT', () => gracefulShutdown('SIGINT'));
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
