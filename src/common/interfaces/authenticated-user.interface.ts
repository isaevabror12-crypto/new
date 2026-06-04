import { UserRole } from '@common/enums';

export interface AuthenticatedUser {
  id: string;
  name: string;
  username: string;
  role: UserRole;
  isActive: boolean;
}
