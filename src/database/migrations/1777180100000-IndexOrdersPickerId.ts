import { MigrationInterface, QueryRunner } from 'typeorm';

export class IndexOrdersPickerId1777180100000 implements MigrationInterface {
  name = 'IndexOrdersPickerId1777180100000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE INDEX "IDX_orders_pickerId" ON "orders" ("pickerId")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "IDX_orders_pickerId"`);
  }
}
