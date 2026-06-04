import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddProductCategory1779169861796 implements MigrationInterface {
  name = 'AddProductCategory1779169861796';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "products" ADD COLUMN "category" varchar(100) NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "products" DROP COLUMN "category"`);
  }
}
