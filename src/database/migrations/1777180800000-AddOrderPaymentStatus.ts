import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddOrderPaymentStatus1777180800000 implements MigrationInterface {
  name = 'AddOrderPaymentStatus1777180800000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "public"."orders_paymentstatus_enum" AS ENUM('unpaid', 'paid')`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" ADD "paymentStatus" "public"."orders_paymentstatus_enum" NOT NULL DEFAULT 'unpaid'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "orders" DROP COLUMN "paymentStatus"`);
    await queryRunner.query(`DROP TYPE "public"."orders_paymentstatus_enum"`);
  }
}
