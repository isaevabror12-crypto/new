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
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Express } from 'express';
import 'multer';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';

import { CurrentUser, Roles } from '../auth/decorators';
import { XLSX_MAX_BYTES, XLSX_MIME_TYPES } from '@common/constants';
import { ApiCustomResponse } from '@common/decorators';
import { UserRole } from '@common/enums';
import { AuthenticatedUser } from '@common/interfaces';
import { FileUploadPipe } from '@common/pipes';
import {
  CreateProductDto,
  ImportProductsDto,
  ImportProductsResponse,
  ImportStatusResponseDto,
  ListProductsQueryDto,
  UpdateProductDto,
} from './dto';
import { Product } from './entities';
import { ProductsService } from './products.service';

@ApiTags('Products')
@ApiBearerAuth()
@Controller('products')
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  @Roles(UserRole.ADMIN, UserRole.SCM)
  @ApiOperation({ summary: 'Create a product' })
  @ApiCustomResponse({
    model: Product,
    status: HttpStatus.CREATED,
    badRequest: true,
    unauthorized: true,
    forbidden: true,
    conflict: 'SKU already exists',
  })
  @Post()
  create(@Body() createProductDto: CreateProductDto) {
    return this.productsService.create(createProductDto);
  }

  @Roles(UserRole.ADMIN, UserRole.SCM)
  @ApiOperation({
    summary: 'Bulk import products from an XLSX file',
    description:
      'Expected columns (header row auto-detected and skipped): ' +
      'A=SKU, B=barcode, D=unit, F=name, G=price, H=brand. ' +
      'Columns C, E, and I+ are ignored. ' +
      'Rows with missing SKU, name, or a positive price are skipped. ' +
      'The required `lang` form field (uz | ru) selects which side of the ' +
      'bilingual jsonb name the imported text is written to: new SKUs get ' +
      '`name = { uz: <text>, ru: "" }` (or vice versa), and existing SKUs get ' +
      'price + the matching `name[lang]` + barcode patched if changed.',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: { type: 'string', format: 'binary' },
        lang: { type: 'string', enum: ['uz', 'ru'] },
      },
      required: ['file', 'lang'],
    },
  })
  @ApiCustomResponse({
    model: ImportProductsResponse,
    status: HttpStatus.CREATED,
    badRequest:
      'File is missing, wrong type, not a valid XLSX, or lang is invalid',
    unauthorized: true,
    forbidden: true,
  })
  @UseInterceptors(FileInterceptor('file'))
  @Post('import')
  import(
    @UploadedFile(
      new FileUploadPipe({
        mimeTypes: XLSX_MIME_TYPES,
        maxBytes: XLSX_MAX_BYTES,
      }),
    )
    file: Express.Multer.File,
    @Body() body: ImportProductsDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.productsService.importFromXlsx(file.buffer, body.lang, actor);
  }

  @Roles(
    UserRole.ADMIN,
    UserRole.SCM,
    UserRole.STORE_MANAGER,
    UserRole.ACCOUNTANT,
  )
  @ApiOperation({
    summary: "Check whether today's XLSX import has been uploaded",
    description:
      'Returns the most recent import-run record and a derived `importedToday` flag. ' +
      "`importedToday` is true when the latest run's `createdAt` falls within the current " +
      'Asia/Tashkent calendar day. Used by the admin dashboard to surface a "missing daily ' +
      'price file" banner.',
  })
  @ApiCustomResponse({
    model: ImportStatusResponseDto,
    unauthorized: true,
    forbidden: true,
  })
  @Get('import/status')
  getImportStatus() {
    return this.productsService.getImportStatus();
  }

  @ApiOperation({ summary: 'List products' })
  @ApiCustomResponse({
    model: Product,
    isPaginated: true,
    unauthorized: true,
  })
  @Get()
  findAll(@Query() query: ListProductsQueryDto) {
    return this.productsService.findAll(query);
  }

  @ApiOperation({ summary: 'Get a product by id' })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiCustomResponse({
    model: Product,
    badRequest: 'Invalid id format',
    unauthorized: true,
    notFound: true,
  })
  @Get(':id')
  findOne(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.productsService.findOne(id);
  }

  @Roles(UserRole.ADMIN, UserRole.SCM)
  @ApiOperation({ summary: 'Update a product' })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiCustomResponse({
    model: Product,
    badRequest: true,
    unauthorized: true,
    forbidden: true,
    notFound: true,
    conflict: 'SKU already exists',
  })
  @Patch(':id')
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() updateProductDto: UpdateProductDto,
  ) {
    return this.productsService.update(id, updateProductDto);
  }

  @Roles(UserRole.ADMIN, UserRole.SCM)
  @ApiOperation({ summary: 'Mark a product as inactive' })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiCustomResponse({
    model: Product,
    badRequest: 'Invalid id format',
    unauthorized: true,
    forbidden: true,
    notFound: true,
  })
  @Delete(':id')
  remove(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.productsService.remove(id);
  }
}
