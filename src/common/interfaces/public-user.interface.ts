import { UserRole } from '@common/enums';

export interface PublicUserBranch {
  id: string;
  name: string;
  code: string;
}

export interface PublicUser {
  id: string;
  name: string;
  username: string;
  role: UserRole;
  isActive: boolean;
  branches?: PublicUserBranch[];
  createdAt: Date;
  updatedAt: Date;
}
