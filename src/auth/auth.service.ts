import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../users/entities';
import { AuthenticatedUser, PublicUser } from '@common/interfaces';
import { toPublicUser } from '../users/users.serialization';
import { LoginDto } from './dto';
import { JwtPayload } from '@common/interfaces';
import { PasswordService } from './password.service';

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly passwordService: PasswordService,
  ) {}

  async login(loginDto: LoginDto): Promise<{
    accessToken: string;
    user: PublicUser;
  }> {
    const user = await this.usersRepository
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where('LOWER(user.username) = LOWER(:username)', {
        username: loginDto.username,
      })
      .andWhere('user.isActive = true')
      .getOne();

    if (!user) {
      throw new UnauthorizedException('Invalid username or password');
    }

    const isPasswordValid = await this.passwordService.verify(
      loginDto.password,
      user.passwordHash,
    );

    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid username or password');
    }

    const payload: JwtPayload = {
      sub: user.id,
      role: user.role,
      username: user.username,
    };

    const accessToken = await this.jwtService.signAsync(payload);

    return {
      accessToken,
      user: toPublicUser(user),
    };
  }

  async authenticateAccessToken(
    token: string | null | undefined,
  ): Promise<AuthenticatedUser> {
    if (!token) {
      throw new UnauthorizedException('Authentication token is required');
    }

    let payload: JwtPayload;
    try {
      payload = await this.jwtService.verifyAsync<JwtPayload>(token, {
        secret: this.configService.getOrThrow<string>('auth.jwtSecret'),
      });
    } catch {
      throw new UnauthorizedException('Authentication token is invalid');
    }

    const user = await this.usersRepository.findOneBy({
      id: payload.sub,
      isActive: true,
    });

    if (!user) {
      throw new UnauthorizedException('User account is not available');
    }

    return {
      id: user.id,
      name: user.name,
      username: user.username,
      role: user.role,
      isActive: user.isActive,
    };
  }
}
