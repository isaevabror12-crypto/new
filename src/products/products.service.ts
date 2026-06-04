import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import * as XLSX from 'xlsx';

import {
  DEFAULT_IMPORT_UNIT,
  PRODUCT_IMPORT_AUDIENCE,
  SKU_PATTERN,
  UNIT_TRANSLATIONS,
} from '@common/constants';
import { LanguageEnum } from '@common/enums';
import { AuthenticatedUser, PaginatedResponse } from '@common/interfaces';
import { applyProductSearch, buildPaginatedResponse } from '@common/utils';

import { ProductImportSocketPayload } from '../socket/dto';
import { SocketService } from '../socket/socket.service';

import {
  CreateProductDto,
  UpdateProductDto,
  ListProductsQueryDto,
  ImportProductsResponse,
  ImportStatusResponseDto,
} from './dto';
import { Product, ProductImportRun } from './entities';

const TASHKENT_OFFSET_MS = 5 * 60 * 60 * 1000;

function isSameTashkentDay(a: Date, b: Date): boolean {
  const aShifted = new Date(a.getTime() + TASHKENT_OFFSET_MS);
  const bShifted = new Date(b.getTime() + TASHKENT_OFFSET_MS);
  return (
    aShifted.getUTCFullYear() === bShifted.getUTCFullYear() &&
    aShifted.getUTCMonth() === bShifted.getUTCMonth() &&
    aShifted.getUTCDate() === bShifted.getUTCDate()
  );
}

interface XlsxRow {
  sku: string;
  name: string;
  price: string;
  unit: string;
  brand: string | null;
  category: string | null;
  barcode: string | null;
}

@Injectable()
export class ProductsService {
  constructor(
    @InjectDataSource()
    private readonly dataSource: DataSource,
    @InjectRepository(Product)
    private readonly productsRepository: Repository<Product>,
    @InjectRepository(ProductImportRun)
    private readonly importRunsRepository: Repository<ProductImportRun>,
    private readonly socketService: SocketService,
  ) {}

  async create(createProductDto: CreateProductDto): Promise<Product> {
    await this.ensureSkuAvailable(createProductDto.sku);

    const product = this.productsRepository.create({
      ...createProductDto,
      barcode: createProductDto.barcode ?? null,
      brand: createProductDto.brand ?? null,
      category: createProductDto.category ?? null,
      isActive: createProductDto.isActive ?? true,
    });

    return this.productsRepository.save(product);
  }

  async findAll(
    query: ListProductsQueryDto,
  ): Promise<PaginatedResponse<Product>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const search = query.search?.trim();

    const qb = this.productsRepository
      .createQueryBuilder('product')
      .skip((page - 1) * limit)
      .take(limit);

    if (query.isActive !== undefined) {
      qb.andWhere('product.isActive = :isActive', { isActive: query.isActive });
    }

    const { scoreExpr } = applyProductSearch(qb, search);
    if (search) {
      if (scoreExpr) {
        qb.addSelect(scoreExpr, 'score')
          .orderBy('score', 'DESC')
          .addOrderBy('product.id', 'ASC');
      } else {
        qb.orderBy('product.sku', 'ASC');
      }
    } else {
      qb.orderBy('product.createdAt', 'DESC').addOrderBy('product.id', 'ASC');
    }

    const [data, total] = await qb.getManyAndCount();

    return buildPaginatedResponse(data, total, { page, limit });
  }

  async findOne(id: string): Promise<Product> {
    const product = await this.productsRepository.findOneBy({ id });

    if (!product) {
      throw new NotFoundException(`Product ${id} was not found`);
    }

    return product;
  }

  async update(
    id: string,
    updateProductDto: UpdateProductDto,
  ): Promise<Product> {
    const product = await this.findOne(id);

    if (updateProductDto.sku && updateProductDto.sku !== product.sku) {
      await this.ensureSkuAvailable(updateProductDto.sku);
    }

    Object.assign(product, updateProductDto);

    if (updateProductDto.barcode === undefined) {
      product.barcode = product.barcode ?? null;
    }

    if (updateProductDto.brand === undefined) {
      product.brand = product.brand ?? null;
    }

    if (updateProductDto.category === undefined) {
      product.category = product.category ?? null;
    }

    return this.productsRepository.save(product);
  }

  async remove(id: string): Promise<Product> {
    const product = await this.findOne(id);
    product.isActive = false;
    return this.productsRepository.save(product);
  }

  async importFromXlsx(
    buffer: Buffer,
    lang: LanguageEnum,
    actor: AuthenticatedUser,
  ): Promise<ImportProductsResponse> {
    const parsedRows = this.parseXlsx(buffer);
    const skippedRows: number[] = [];
    const validRows: { rowNumber: number; data: XlsxRow }[] = [];

    for (const { rowNumber, data } of parsedRows) {
      if (!data) {
        skippedRows.push(rowNumber);
        continue;
      }
      validRows.push({ rowNumber, data });
    }

    const latestBySku = new Map<string, XlsxRow>();
    for (const { data } of validRows) {
      latestBySku.set(data.sku, data);
    }

    const { response, run } = await this.dataSource.transaction(async (em) => {
      const repo = em.getRepository(Product);
      const runsRepo = em.getRepository(ProductImportRun);
      const skus = [...latestBySku.keys()];
      const existing = skus.length
        ? await repo.find({ where: { sku: In(skus) } })
        : [];
      const existingBySku = new Map(existing.map((p) => [p.sku, p]));

      let createdCount = 0;
      let updatedCount = 0;

      for (const [sku, row] of latestBySku) {
        const current = existingBySku.get(sku);
        if (current) {
          let changed = false;
          if (current.price !== row.price) {
            current.price = row.price;
            changed = true;
          }
          if ((current.name?.[lang] ?? '') !== row.name) {
            current.name = { ...current.name, [lang]: row.name };
            changed = true;
          }
          if (row.barcode && current.barcode !== row.barcode) {
            current.barcode = row.barcode;
            changed = true;
          }
          if (row.category && current.category !== row.category) {
            current.category = row.category;
            changed = true;
          }
          if (changed) {
            await repo.save(current);
          }
          updatedCount += 1;
        } else {
          await repo.save(
            repo.create({
              sku,
              name: {
                uz: lang === LanguageEnum.UZ ? row.name : '',
                ru: lang === LanguageEnum.RU ? row.name : '',
              },
              barcode: row.barcode,
              brand: row.brand,
              category: row.category,
              unit: row.unit || DEFAULT_IMPORT_UNIT,
              price: row.price,
              isActive: true,
            }),
          );
          createdCount += 1;
        }
      }

      const savedRun = await runsRepo.save(
        runsRepo.create({
          actorUserId: actor.id,
          lang,
          createdCount,
          updatedCount,
          skippedCount: skippedRows.length,
        }),
      );

      return {
        response: {
          createdCount,
          updatedCount,
          skippedCount: skippedRows.length,
          skippedRows,
        },
        run: savedRun,
      };
    });

    const importPayload: ProductImportSocketPayload = {
      runId: run.id,
      importedAt: run.createdAt.toISOString(),
      actor: { id: actor.id, name: actor.name },
      lang: run.lang,
      createdCount: run.createdCount,
      updatedCount: run.updatedCount,
      skippedCount: run.skippedCount,
    };
    for (const role of PRODUCT_IMPORT_AUDIENCE) {
      this.socketService.emitToRoom(
        `role:${role}`,
        'products.imported',
        importPayload,
      );
    }

    return response;
  }

  async getImportStatus(): Promise<ImportStatusResponseDto> {
    const [run] = await this.importRunsRepository.find({
      order: { createdAt: 'DESC' },
      take: 1,
    });

    if (!run) {
      return {
        importedToday: false,
        lastImportedAt: null,
        lastRun: null,
      };
    }

    return {
      importedToday: isSameTashkentDay(run.createdAt, new Date()),
      lastImportedAt: run.createdAt.toISOString(),
      lastRun: {
        id: run.id,
        actorUserId: run.actorUserId,
        lang: run.lang,
        createdCount: run.createdCount,
        updatedCount: run.updatedCount,
        skippedCount: run.skippedCount,
        createdAt: run.createdAt.toISOString(),
      },
    };
  }

  private parseXlsx(
    buffer: Buffer,
  ): { rowNumber: number; data: XlsxRow | null }[] {
    let workbook: XLSX.WorkBook;
    try {
      workbook = XLSX.read(buffer, { type: 'buffer' });
    } catch {
      throw new BadRequestException('Uploaded file is not a valid XLSX');
    }

    const sheetName = workbook.SheetNames[0];
    if (!sheetName) {
      throw new BadRequestException('Workbook has no sheets');
    }
    const sheet = workbook.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      blankrows: false,
      defval: null,
    });

    const dataRows = this.isHeaderRow(rows[0]) ? rows.slice(1) : rows;
    const offset = rows.length - dataRows.length;

    return dataRows.map((row, index) => ({
      rowNumber: index + 1 + offset,
      data: this.normalizeRow(row),
    }));
  }

  private isHeaderRow(row: unknown[] | undefined): boolean {
    if (!row) return false;
    const skuCell = this.cellToString(row[0]);
    const priceCell = this.cellToPrice(row[6]);
    return !!skuCell && !SKU_PATTERN.test(skuCell) && priceCell === null;
  }

  private normalizeRow(row: unknown[]): XlsxRow | null {
    const sku = this.cellToString(row[0]);
    const barcode = this.cellToString(row[1]);
    const category = this.cellToString(row[2]);
    const unit = this.translateUnit(this.cellToString(row[3]));
    const name = this.cellToString(row[5]);
    const price = this.cellToPrice(row[6]);
    const brand = this.cellToString(row[7]);

    if (!sku || !name || price === null) {
      return null;
    }

    return {
      sku,
      name,
      price,
      unit,
      brand: brand || null,
      category: category || null,
      barcode: barcode || null,
    };
  }

  private translateUnit(raw: string): string {
    if (!raw) return '';
    const key = raw.trim().toLowerCase();
    return UNIT_TRANSLATIONS[key] ?? raw.trim();
  }

  private cellToString(cell: unknown): string {
    if (cell === null || cell === undefined) return '';
    if (typeof cell === 'string') return cell.trim();
    if (typeof cell === 'number' || typeof cell === 'boolean') {
      return String(cell).trim();
    }
    return '';
  }

  private cellToPrice(cell: unknown): string | null {
    if (cell === null || cell === undefined || cell === '') return null;
    let num: number;
    if (typeof cell === 'number') {
      num = cell;
    } else if (typeof cell === 'string') {
      num = Number(cell.trim());
    } else {
      return null;
    }
    if (!Number.isFinite(num) || num <= 0) return null;
    return Math.round(num).toString();
  }

  private async ensureSkuAvailable(sku: string): Promise<void> {
    const existingProduct = await this.productsRepository.findOneBy({ sku });

    if (existingProduct) {
      throw new ConflictException(`Product with SKU ${sku} already exists`);
    }
  }
}
