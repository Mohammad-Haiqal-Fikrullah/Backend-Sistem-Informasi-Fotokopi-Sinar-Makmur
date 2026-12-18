import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Muat variabel lingkungan dari file .env di root folder backend
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const parseCorsOrigin = (rawOrigin) => {
  if (!rawOrigin || rawOrigin.trim() === '*') {
    return '*';
  }

  const origins = rawOrigin
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

  return origins.length === 1 ? origins[0] : origins;
};

const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number.parseInt(process.env.PORT || '5000', 10) || 5000,
  db: {
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number.parseInt(process.env.DB_PORT || '3306', 10) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD ?? '',
    name: process.env.DB_NAME || 'arenabook_db',
  },
  jwt: {
    secret: process.env.JWT_SECRET || 'arenabook-dev-secret-change-in-production',
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  },
  corsOrigin: parseCorsOrigin(process.env.CORS_ORIGIN || 'http://localhost:5173'),
  simulationMode: process.env.SIMULATION_MODE !== 'false',
};

export default env;
