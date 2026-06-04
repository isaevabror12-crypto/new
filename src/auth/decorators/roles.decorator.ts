import { SetMetadata } from '@nestjs/common';

import { ROLES_KEY } from '@common/constants';
import { UserRole } from '@common/enums';

export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);
