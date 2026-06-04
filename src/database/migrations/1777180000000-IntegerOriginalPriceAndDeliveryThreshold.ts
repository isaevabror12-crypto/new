import { MigrationInterface, QueryRunner } from 'typeorm';

export class IntegerOriginalPriceAndDeliveryThreshold1777180000000
  implements MigrationInterface
{
  name = 'IntegerOriginalPriceAndDeliveryThreshold1777180000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "order_items" ALTER COLUMN "originalPrice" TYPE numeric(18,0)`,
    );
    await queryRunner.query(
      `ALTER TABLE "branches" ALTER COLUMN "deliveryThreshold" TYPE numeric(18,0)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "branches" ALTER COLUMN "deliveryThreshold" TYPE numeric(18,2)`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_items" ALTER COLUMN "originalPrice" TYPE numeric(18,2)`,
    );
  }
}
