import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddCartsTable1779363206498 implements MigrationInterface {
  name = 'AddCartsTable1779363206498';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "carts" (` +
        `"id" uuid NOT NULL DEFAULT uuid_generate_v4(), ` +
        `"branchId" uuid NOT NULL, ` +
        `"cartNumber" character varying(50) NOT NULL, ` +
        `"orderId" uuid, ` +
        `"isActive" boolean NOT NULL DEFAULT true, ` +
        `"createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), ` +
        `"updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), ` +
        `CONSTRAINT "PK_carts" PRIMARY KEY ("id"), ` +
        `CONSTRAINT "UQ_carts_branch_cartNumber" UNIQUE ("branchId", "cartNumber")` +
        `)`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_carts_branch_order" ON "carts" ("branchId", "orderId")`,
    );
    await queryRunner.query(
      `ALTER TABLE "carts" ADD CONSTRAINT "FK_carts_branch" ` +
        `FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "carts" ADD CONSTRAINT "FK_carts_order" ` +
        `FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "carts" DROP CONSTRAINT "FK_carts_order"`,
    );
    await queryRunner.query(
      `ALTER TABLE "carts" DROP CONSTRAINT "FK_carts_branch"`,
    );
    await queryRunner.query(`DROP INDEX "public"."IDX_carts_branch_order"`);
    await queryRunner.query(`DROP TABLE "carts"`);
  }
}
