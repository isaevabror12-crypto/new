import { User } from './entities';
import { PublicUser, PublicUserBranch } from '@common/interfaces';

export function toPublicUser(user: User): PublicUser {
  const base: PublicUser = {
    id: user.id,
    name: user.name,
    username: user.username,
    role: user.role,
    isActive: user.isActive,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };

  if (user.branchAssignments) {
    const branches: PublicUserBranch[] = user.branchAssignments
      .filter((ub) => ub.branch)
      .map((ub) => ({
        id: ub.branch.id,
        name: ub.branch.name,
        code: ub.branch.code,
      }))
      .sort((a, b) => a.code.localeCompare(b.code));
    base.branches = branches;
  }

  return base;
}
