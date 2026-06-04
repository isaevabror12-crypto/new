import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddProductPrice1776851700398 implements MigrationInterface {
  name = 'AddProductPrice1776851700398';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "products" ADD "price" numeric(18,0) NOT NULL DEFAULT '0'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "products" DROP COLUMN "price"`);
  }
}
