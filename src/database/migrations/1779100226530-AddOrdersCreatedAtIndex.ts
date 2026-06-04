import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddOrdersCreatedAtIndex1779100226530
  implements MigrationInterface
{
  name = 'AddOrdersCreatedAtIndex1779100226530';
  public transaction = false as const;

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE INDEX CONCURRENTLY IF NOT EXISTS "IDX_orders_createdAt" ON "orders" ("createdAt")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX CONCURRENTLY IF EXISTS "public"."IDX_orders_createdAt"`,
    );
  }
}
