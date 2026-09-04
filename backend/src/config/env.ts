export type Env = {
  PORT: number;
  DATABASE_URL: string;
  GROQ_API_KEY?: string;
  GROQ_MODEL?: string;
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
  RATE_LIMIT_WINDOW_MS: number;
  RATE_LIMIT_MAX: number;
  JWT_SECRET: string;
  JWT_EXPIRES_IN: string;
  FRONTEND_URL: string;
  NODE_ENV: string;
};

const port = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;
const databaseUrl = process.env.DATABASE_URL;
const groqApiKey = process.env.GROQ_API_KEY;
const groqModel = process.env.GROQ_MODEL;
const geminiApiKey = process.env.GEMINI_API_KEY;
const geminiModel = process.env.GEMINI_MODEL;
const rateLimitWindowMs = process.env.RATE_LIMIT_WINDOW_MS ? parseInt(process.env.RATE_LIMIT_WINDOW_MS, 10) : 60000; // 1 minute
const rateLimitMax = process.env.RATE_LIMIT_MAX ? parseInt(process.env.RATE_LIMIT_MAX, 10) : 10;
const jwtSecret = process.env.JWT_SECRET;
const jwtExpiresIn = process.env.JWT_EXPIRES_IN || '24h';
const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3001';
const nodeEnv = process.env.NODE_ENV || 'development';

if (!databaseUrl) {
  throw new Error('Missing required environment variable: DATABASE_URL');
}

if (!jwtSecret) {
  throw new Error('Missing required environment variable: JWT_SECRET');
}

const env: Env = {
  PORT: port,
  DATABASE_URL: databaseUrl,
  GROQ_API_KEY: groqApiKey,
  GROQ_MODEL: groqModel,
  GEMINI_API_KEY: geminiApiKey,
  GEMINI_MODEL: geminiModel,
  RATE_LIMIT_WINDOW_MS: rateLimitWindowMs,
  RATE_LIMIT_MAX: rateLimitMax,
  JWT_SECRET: jwtSecret,
  JWT_EXPIRES_IN: jwtExpiresIn,
  FRONTEND_URL: frontendUrl,
  NODE_ENV: nodeEnv,
};

export default env;
