import { Body, Controller, Get, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from './decorators';
import { Public } from './decorators';
import { LoginDto } from './dto';
import type { AuthenticatedUser } from '@common/interfaces';
import { AuthService } from './auth.service';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @ApiOperation({ summary: 'Log in with username and password' })
  @Post('login')
  login(@Body() loginDto: LoginDto) {
    return this.authService.login(loginDto);
  }

  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get the current authenticated user' })
  @Get('me')
  me(@CurrentUser() user: AuthenticatedUser) {
    return user;
  }
}
