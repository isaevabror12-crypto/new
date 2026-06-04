import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddOrdersCustomerIdCreatedAtIndex1779169861797
  implements MigrationInterface
{
  name = 'AddOrdersCustomerIdCreatedAtIndex1779169861797';
  public transaction = false as const;

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE INDEX CONCURRENTLY IF NOT EXISTS "IDX_orders_customerId_createdAt" ON "orders" ("customerId", "createdAt")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX CONCURRENTLY IF EXISTS "public"."IDX_orders_customerId_createdAt"`,
    );
  }
}
