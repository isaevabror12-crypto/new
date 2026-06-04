import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddOrderContractId1777637488081 implements MigrationInterface {
  name = 'AddOrderContractId1777637488081';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "orders" ADD "contractId" uuid`);

    await queryRunner.query(
      `UPDATE "orders" o
          SET "contractId" = sub."id"
         FROM (
           SELECT DISTINCT ON ("customerId") "id", "customerId"
             FROM "customer_contracts"
            WHERE "isActive" = true
            ORDER BY "customerId", "createdAt" ASC
         ) sub
        WHERE o."customerId" = sub."customerId"`,
    );

    await queryRunner.query(
      `DO $$
       DECLARE missing int;
       BEGIN
         SELECT count(*) INTO missing FROM "orders" WHERE "contractId" IS NULL;
         IF missing > 0 THEN
           RAISE EXCEPTION 'orders.contractId backfill missed % order rows', missing;
         END IF;
       END $$`,
    );

    await queryRunner.query(
      `ALTER TABLE "orders" ALTER COLUMN "contractId" SET NOT NULL`,
    );

    await queryRunner.query(
      `ALTER TABLE "orders"
         ADD CONSTRAINT "FK_orders_contract"
         FOREIGN KEY ("contractId") REFERENCES "customer_contracts"("id")
         ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );

    await queryRunner.query(
      `CREATE INDEX "IDX_orders_contractId" ON "orders" ("contractId")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "public"."IDX_orders_contractId"`);
    await queryRunner.query(
      `ALTER TABLE "orders" DROP CONSTRAINT "FK_orders_contract"`,
    );
    await queryRunner.query(`ALTER TABLE "orders" DROP COLUMN "contractId"`);
  }
}
