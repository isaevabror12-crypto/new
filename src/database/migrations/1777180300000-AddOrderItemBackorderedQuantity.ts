import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddOrderItemBackorderedQuantity1777180300000
  implements MigrationInterface
{
  name = 'AddOrderItemBackorderedQuantity1777180300000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "order_items" ADD "backorderedQuantity" numeric(18,3) NOT NULL DEFAULT '0'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "order_items" DROP COLUMN "backorderedQuantity"`,
    );
  }
}
