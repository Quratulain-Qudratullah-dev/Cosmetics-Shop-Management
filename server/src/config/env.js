import dotenv from 'dotenv';

dotenv.config();

const parseOrigins = (value) =>
  (value || 'http://localhost:5173')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

export const env = {
  port: Number(process.env.PORT) || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  mongodbUri: process.env.MONGODB_URI || '',
  jwtSecret: process.env.JWT_SECRET || 'dev_fallback_secret_change_in_production',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  clientOrigins: parseOrigins(process.env.CLIENT_ORIGIN),
};

if (env.nodeEnv === 'production' && (!process.env.JWT_SECRET || env.jwtSecret.length < 32)) {
  throw new Error('JWT_SECRET must be set and at least 32 characters in production.');
}
