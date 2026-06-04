import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddOrderItemSoftDelete1777811000000 implements MigrationInterface {
  name = 'AddOrderItemSoftDelete1777811000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "order_items" ADD "deletedAt" TIMESTAMP WITH TIME ZONE`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_order_items_active_order_product" ON "order_items" ("orderId", "productId") WHERE "deletedAt" IS NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX "public"."IDX_order_items_active_order_product"`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_items" DROP COLUMN "deletedAt"`,
    );
  }
}
