import { MigrationInterface, QueryRunner } from 'typeorm';

export class ProductNameMultiLanguage1776852100000
  implements MigrationInterface
{
  name = 'ProductNameMultiLanguage1776852100000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS "pg_trgm"`);

    await queryRunner.query(
      `ALTER TABLE "products" ALTER COLUMN "name" TYPE jsonb USING jsonb_build_object('uz', "name", 'ru', "name")`,
    );

    await queryRunner.query(
      `CREATE INDEX "idx_products_name_trgm" ON "products" USING gin ((coalesce("name"->>'uz','') || ' ' || coalesce("name"->>'ru','')) gin_trgm_ops)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_products_name_trgm"`);

    await queryRunner.query(
      `ALTER TABLE "products" ALTER COLUMN "name" TYPE character varying(255) USING coalesce("name"->>'ru', "name"->>'uz', '')`,
    );
  }
}
