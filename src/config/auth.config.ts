import { registerAs } from '@nestjs/config';

export const authConfig = registerAs('auth', () => ({
  jwtSecret: process.env.AUTH_JWT_SECRET ?? '',
  jwtExpiresIn: process.env.AUTH_JWT_EXPIRES_IN ?? '1d',
  initialAdminName: process.env.INITIAL_ADMIN_NAME ?? 'Administrator',
  initialAdminUsername: process.env.INITIAL_ADMIN_USERNAME,
  initialAdminPassword: process.env.INITIAL_ADMIN_PASSWORD,
}));
