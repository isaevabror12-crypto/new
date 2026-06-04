import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { UsersService } from './users.service';

@Injectable()
export class UsersBootstrapService implements OnModuleInit {
  private readonly logger = new Logger(UsersBootstrapService.name);

  constructor(
    private readonly configService: ConfigService,
    private readonly usersService: UsersService,
  ) {}

  async onModuleInit(): Promise<void> {
    const totalUsers = await this.usersService.countAll();

    if (totalUsers > 0) {
      return;
    }

    const initialAdminUsername = this.configService.get<string>(
      'auth.initialAdminUsername',
    );
    const initialAdminPassword = this.configService.get<string>(
      'auth.initialAdminPassword',
    );
    const initialAdminName =
      this.configService.get<string>('auth.initialAdminName') ??
      'Administrator';

    if (!initialAdminUsername || !initialAdminPassword) {
      this.logger.warn(
        'No users exist and initial admin credentials are not configured',
      );
      return;
    }

    await this.usersService.createInitialAdmin(
      initialAdminName,
      initialAdminUsername,
      initialAdminPassword,
    );

    this.logger.log(`Initial admin user ${initialAdminUsername} created`);
  }
}
