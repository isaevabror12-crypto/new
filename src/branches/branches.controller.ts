import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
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

import { CurrentUser } from '../auth/decorators';
import { Roles } from '../auth/decorators';
import type { AuthenticatedUser } from '@common/interfaces';
import { UserRole } from '@common/enums';
import { ApiCustomResponse } from '../common/decorators';

import { BranchesService } from './branches.service';
import { CreateBranchDto, ListBranchesQueryDto, UpdateBranchDto } from './dto';
import { Branch, UserBranch } from './entities';

@ApiTags('Branches')
@ApiBearerAuth()
@Controller('branches')
export class BranchesController {
  constructor(private readonly branchesService: BranchesService) {}

  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'Create a branch' })
  @ApiCustomResponse({
    model: Branch,
    status: HttpStatus.CREATED,
    badRequest: true,
    unauthorized: true,
    forbidden: true,
    conflict: 'Branch code already exists',
  })
  @Post()
  create(@Body() createBranchDto: CreateBranchDto) {
    return this.branchesService.create(createBranchDto);
  }

  @ApiOperation({ summary: 'List branches' })
  @ApiCustomResponse({
    model: Branch,
    isPaginated: true,
    unauthorized: true,
  })
  @Get()
  findAll(@Query() query: ListBranchesQueryDto) {
    return this.branchesService.findAll(query);
  }

  @ApiOperation({ summary: 'Get a branch by id (with assigned users)' })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiCustomResponse({
    model: Branch,
    badRequest: 'Invalid id format',
    unauthorized: true,
    notFound: true,
  })
  @Get(':id')
  findOne(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.branchesService.findOne(id);
  }

  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'Update a branch' })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiCustomResponse({
    model: Branch,
    badRequest: true,
    unauthorized: true,
    forbidden: true,
    notFound: true,
    conflict: 'Branch code already exists',
  })
  @Patch(':id')
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() updateBranchDto: UpdateBranchDto,
  ) {
    return this.branchesService.update(id, updateBranchDto);
  }

  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'Mark a branch as inactive' })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiCustomResponse({
    model: Branch,
    badRequest: 'Invalid id format, or the branch is the default branch',
    unauthorized: true,
    forbidden: true,
    notFound: true,
  })
  @Delete(':id')
  remove(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.branchesService.remove(id);
  }

  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'Assign a user to a branch' })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiParam({ name: 'userId', format: 'uuid' })
  @ApiCustomResponse({
    model: UserBranch,
    status: HttpStatus.CREATED,
    badRequest: 'Invalid id format',
    unauthorized: true,
    forbidden: true,
    notFound: 'Branch or user not found',
    conflict: 'User is already assigned to this branch',
  })
  @Post(':id/users/:userId')
  assignUser(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('userId', new ParseUUIDPipe()) userId: string,
    @CurrentUser() currentUser: AuthenticatedUser,
  ) {
    return this.branchesService.assignUser(id, userId, currentUser.id);
  }

  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'Remove a user from a branch' })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiParam({ name: 'userId', format: 'uuid' })
  @ApiCustomResponse({
    badRequest: 'Invalid id format',
    unauthorized: true,
    forbidden: true,
    notFound: 'Assignment not found',
  })
  @HttpCode(HttpStatus.NO_CONTENT)
  @Delete(':id/users/:userId')
  unassignUser(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('userId', new ParseUUIDPipe()) userId: string,
  ) {
    return this.branchesService.unassignUser(id, userId);
  }
}
