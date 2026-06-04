import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddBranchIsDefault1777180600000 implements MigrationInterface {
  name = 'AddBranchIsDefault1777180600000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "branches" ADD "isDefault" boolean NOT NULL DEFAULT false`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_branches_isDefault_true" ON "branches" ("isDefault") WHERE "isDefault" = true`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX "public"."IDX_branches_isDefault_true"`,
    );
    await queryRunner.query(`ALTER TABLE "branches" DROP COLUMN "isDefault"`);
  }
}
