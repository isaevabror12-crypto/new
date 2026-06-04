import { MigrationInterface, QueryRunner } from 'typeorm';

export class CustomerMultipleContracts1777632063585
  implements MigrationInterface
{
  name = 'CustomerMultipleContracts1777632063585';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "customer_contracts" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "customerId" uuid NOT NULL,
        "contractNumber" character varying(100) NOT NULL,
        "isActive" boolean NOT NULL DEFAULT true,
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_customer_contracts" PRIMARY KEY ("id")
      )`,
    );
    await queryRunner.query(
      `ALTER TABLE "customer_contracts" ADD CONSTRAINT "FK_customer_contracts_customer" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_customer_contracts_per_customer" ON "customer_contracts" ("customerId", "contractNumber")`,
    );

    await queryRunner.query(
      `INSERT INTO "customer_contracts" ("customerId", "contractNumber", "createdAt", "updatedAt")
       SELECT "id", "contractNumber", "createdAt", "updatedAt"
         FROM "customers"
        WHERE "contractNumber" IS NOT NULL`,
    );

    await queryRunner.query(
      `DO $$
       DECLARE missing int;
       BEGIN
         SELECT count(*) INTO missing
           FROM "customers" c
          WHERE NOT EXISTS (
            SELECT 1 FROM "customer_contracts" cc WHERE cc."customerId" = c.id
          );
         IF missing > 0 THEN
           RAISE EXCEPTION 'customer_contracts backfill missed % customer rows', missing;
         END IF;
       END $$`,
    );

    await queryRunner.query(
      `DROP INDEX "public"."IDX_ee8c6d396b24297abce7e929e8"`,
    );
    await queryRunner.query(
      `ALTER TABLE "customers" DROP COLUMN "contractNumber"`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Lossy: customers that grew >1 contract since the up migration will only
    // recover their oldest (active or inactive) contract on the customers.contractNumber column.
    await queryRunner.query(
      `ALTER TABLE "customers" ADD "contractNumber" character varying(100)`,
    );
    await queryRunner.query(
      `UPDATE "customers" c
          SET "contractNumber" = sub."contractNumber"
         FROM (
           SELECT DISTINCT ON ("customerId") "customerId", "contractNumber"
             FROM "customer_contracts"
            ORDER BY "customerId", "createdAt" ASC
         ) sub
        WHERE c."id" = sub."customerId"`,
    );
    await queryRunner.query(
      `ALTER TABLE "customers" ALTER COLUMN "contractNumber" SET NOT NULL`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_ee8c6d396b24297abce7e929e8" ON "customers" ("contractNumber")`,
    );

    await queryRunner.query(
      `DROP INDEX "public"."UQ_customer_contracts_per_customer"`,
    );
    await queryRunner.query(
      `ALTER TABLE "customer_contracts" DROP CONSTRAINT "FK_customer_contracts_customer"`,
    );
    await queryRunner.query(`DROP TABLE "customer_contracts"`);
  }
}
