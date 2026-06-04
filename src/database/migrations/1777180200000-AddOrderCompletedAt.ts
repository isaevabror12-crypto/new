import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddOrderCompletedAt1777180200000 implements MigrationInterface {
  name = 'AddOrderCompletedAt1777180200000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "orders" ADD "completedAt" TIMESTAMP WITH TIME ZONE`,
    );
    await queryRunner.query(
      `UPDATE "orders" SET "completedAt" = "updatedAt" WHERE "status" = 'completed' AND "completedAt" IS NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_orders_completedAt" ON "orders" ("completedAt")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "IDX_orders_completedAt"`);
    await queryRunner.query(`ALTER TABLE "orders" DROP COLUMN "completedAt"`);
  }
}
