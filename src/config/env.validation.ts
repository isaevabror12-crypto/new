type EnvRecord = Record<string, string | undefined>;

const requiredKeys = [
  'AUTH_JWT_SECRET',
  'DB_HOST',
  'DB_PORT',
  'DB_USERNAME',
  'DB_PASSWORD',
  'DB_NAME',
  'REDIS_HOST',
  'REDIS_PORT',
] as const;

const numericKeys = ['PORT', 'DB_PORT', 'REDIS_PORT'] as const;

export function validateEnv(config: EnvRecord): EnvRecord {
  const missingKeys = requiredKeys.filter((key) => !config[key]);

  if (missingKeys.length > 0) {
    throw new Error(
      `Missing required environment variables: ${missingKeys.join(', ')}`,
    );
  }

  for (const key of numericKeys) {
    const value = config[key];

    if (value !== undefined && Number.isNaN(Number(value))) {
      throw new Error(`Environment variable ${key} must be a number`);
    }
  }

  return config;
}
