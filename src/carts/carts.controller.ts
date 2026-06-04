import {
  Body,
  Controller,
  Delete,
  Get,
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

import { Roles } from '../auth/decorators';
import { UserRole } from '@common/enums';
import { ApiCustomResponse } from '../common/decorators';

import { CartsService } from './carts.service';
import { CreateCartDto, ListCartsQueryDto, UpdateCartDto } from './dto';
import { Cart } from './entities';

@ApiTags('Carts')
@ApiBearerAuth()
@Controller('carts')
export class CartsController {
  constructor(private readonly cartsService: CartsService) {}

  @Roles(UserRole.ADMIN, UserRole.STORE_MANAGER)
  @ApiOperation({ summary: 'Create a cart' })
  @ApiCustomResponse({
    model: Cart,
    status: HttpStatus.CREATED,
    badRequest: true,
    unauthorized: true,
    forbidden: true,
    notFound: 'Branch not found',
    conflict: 'Cart number already exists at this branch',
  })
  @Post()
  create(@Body() dto: CreateCartDto) {
    return this.cartsService.create(dto);
  }

  @ApiOperation({ summary: 'List carts' })
  @ApiCustomResponse({
    model: Cart,
    isPaginated: true,
    unauthorized: true,
  })
  @Get()
  findAll(@Query() query: ListCartsQueryDto) {
    return this.cartsService.findAll(query);
  }

  @ApiOperation({ summary: 'Get a cart by id' })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiCustomResponse({
    model: Cart,
    badRequest: 'Invalid id format',
    unauthorized: true,
    notFound: true,
  })
  @Get(':id')
  findOne(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.cartsService.findOne(id);
  }

  @Roles(UserRole.ADMIN, UserRole.STORE_MANAGER)
  @ApiOperation({ summary: 'Update a cart' })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiCustomResponse({
    model: Cart,
    badRequest:
      'Invalid id format, or attempt to deactivate a cart that is attached to an order',
    unauthorized: true,
    forbidden: true,
    notFound: true,
    conflict: 'Cart number already exists at this branch',
  })
  @Patch(':id')
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateCartDto,
  ) {
    return this.cartsService.update(id, dto);
  }

  @Roles(UserRole.ADMIN, UserRole.STORE_MANAGER)
  @ApiOperation({ summary: 'Mark a cart as inactive' })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiCustomResponse({
    model: Cart,
    badRequest: 'Invalid id format, or the cart is attached to an order',
    unauthorized: true,
    forbidden: true,
    notFound: true,
  })
  @Delete(':id')
  remove(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.cartsService.remove(id);
  }
}
