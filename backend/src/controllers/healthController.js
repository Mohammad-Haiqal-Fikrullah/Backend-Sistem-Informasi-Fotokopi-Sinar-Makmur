import env from '../config/env.js';
import { testDatabaseConnection } from '../config/database.js';
import { sendError, sendSuccess } from '../utils/apiResponse.js';

/**
 * Handler endpoint GET /api/v1/health untuk memverifikasi kondisi server dan koneksi MySQL.
 */
export async function getHealth(_req, res) {
  const timestamp = new Date().toISOString();

  try {
    await testDatabaseConnection();

    return sendSuccess(
      res,
      200,
      'ArenaBook API berjalan normal',
      {
        service: 'arenabook-backend',
        status: 'ok',
        database: 'connected',
        simulation_mode: env.simulationMode,
        timestamp,
      },
      null
    );
  } catch (error) {
    console.warn('[HealthCheck] Koneksi database MySQL gagal:', error?.message || error);

    return sendError(
      res,
      503,
      'Server berjalan, tetapi koneksi database MySQL tidak tersedia',
      {
        service: 'arenabook-backend',
        status: 'degraded',
        database: 'disconnected',
        simulation_mode: env.simulationMode,
        timestamp,
      },
      null
    );
  }
}
