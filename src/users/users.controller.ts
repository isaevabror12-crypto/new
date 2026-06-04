import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser, Roles } from '../auth/decorators';
import { UserRole } from '@common/enums';
import { AuthenticatedUser } from '@common/interfaces';
import { ApiCustomResponse } from '../common/decorators';
import {
  CreateUserDto,
  ListPickersQueryDto,
  ListUsersQueryDto,
  PickerWithLoadResponse,
  UpdateUserDto,
} from './dto';
import { UsersService } from './users.service';

@ApiTags('Users')
@ApiBearerAuth()
@Roles(UserRole.ADMIN)
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @ApiOperation({ summary: 'Create a user' })
  @Post()
  create(
    @Body() createUserDto: CreateUserDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.usersService.create(createUserDto, actor);
  }

  @ApiOperation({ summary: 'List users' })
  @Get()
  findAll(@Query() query: ListUsersQueryDto) {
    return this.usersService.findAll(query);
  }

  @Roles(UserRole.ADMIN, UserRole.STORE_MANAGER)
  @ApiOperation({
    summary:
      'List pickers with their current workload (count of orders in IN_COLLECTION assigned to each)',
  })
  @ApiCustomResponse({
    model: PickerWithLoadResponse,
    isPaginated: true,
    unauthorized: true,
    forbidden: true,
  })
  @Get('pickers')
  findPickers(@Query() query: ListPickersQueryDto) {
    return this.usersService.findPickers(query);
  }

  @ApiOperation({ summary: 'Get a user by id' })
  @ApiParam({ name: 'id', format: 'uuid' })
  @Get(':id')
  findOne(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.usersService.findOne(id);
  }

  @ApiOperation({ summary: 'Update a user' })
  @ApiParam({ name: 'id', format: 'uuid' })
  @Patch(':id')
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() updateUserDto: UpdateUserDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.usersService.update(id, updateUserDto, actor);
  }

  @ApiOperation({ summary: 'Deactivate a user' })
  @ApiParam({ name: 'id', format: 'uuid' })
  @Delete(':id')
  remove(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.usersService.remove(id);
  }
}
