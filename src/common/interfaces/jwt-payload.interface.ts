import { UserRole } from '@common/enums';

export interface JwtPayload {
  sub: string;
  role: UserRole;
  username: string;
}
