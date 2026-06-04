import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddCustomerSapIdAndContactPerson1777180700000
  implements MigrationInterface
{
  name = 'AddCustomerSapIdAndContactPerson1777180700000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "customers" ADD "sapId" character varying(50)`,
    );
    await queryRunner.query(
      `ALTER TABLE "customers" ADD "contactPerson" character varying(255)`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_customers_sapId_not_null" ON "customers" ("sapId") WHERE "sapId" IS NOT NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX "public"."IDX_customers_sapId_not_null"`,
    );
    await queryRunner.query(
      `ALTER TABLE "customers" DROP COLUMN "contactPerson"`,
    );
    await queryRunner.query(`ALTER TABLE "customers" DROP COLUMN "sapId"`);
  }
}
