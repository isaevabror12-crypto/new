import { ApiProperty } from '@nestjs/swagger';

import { MultiLanguage } from '@common/dto';

export class ProductSalesByProductDto {
  @ApiProperty({ format: 'uuid' })
  productId!: string;

  @ApiProperty()
  sku!: string;

  @ApiProperty({
    nullable: true,
    type: String,
    description: 'Product barcode (nullable in catalog).',
  })
  barcode!: string | null;

  @ApiProperty({
    type: MultiLanguage,
    description: 'Bilingual product name { uz, ru }.',
  })
  name!: MultiLanguage;

  @ApiProperty({
    nullable: true,
    type: String,
    description: 'Product category (null = "Uncategorized").',
  })
  category!: string | null;

  @ApiProperty()
  unit!: string;

  @ApiProperty({
    description:
      'Sum of `quantity` across active items on in-scope (non-draft, non-cancelled) orders. Includes BACKORDERED units (ordered demand).',
  })
  unitsSold!: number;

  @ApiProperty({
    description:
      'Sum of `quantity * discountedPrice` in UZS across the same scope.',
  })
  revenueUzs!: number;

  @ApiProperty({
    description: 'Distinct in-scope orders containing this product.',
  })
  orderCount!: number;
}

export class ProductSalesByCategoryDto {
  @ApiProperty({
    nullable: true,
    type: String,
    description: 'Product category (null = "Uncategorized").',
  })
  category!: string | null;

  @ApiProperty({
    description:
      'Sum of `quantity` across active items in this category on in-scope orders. Units are heterogeneous across categories (kg vs piece) — not directly comparable; use `revenueUzs` to rank.',
  })
  unitsSold!: number;

  @ApiProperty({
    description:
      'Sum of `quantity * discountedPrice` in UZS for items in this category.',
  })
  revenueUzs!: number;

  @ApiProperty({
    description: 'Distinct products with sales in the category.',
  })
  productCount!: number;

  @ApiProperty({
    description:
      'Distinct in-scope orders containing at least one item in the category.',
  })
  orderCount!: number;
}
