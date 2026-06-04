import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddOrderDeliveryType1777180400000 implements MigrationInterface {
  name = 'AddOrderDeliveryType1777180400000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "public"."orders_deliverytype_enum" AS ENUM('delivery', 'take_away')`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" ADD "deliveryType" "public"."orders_deliverytype_enum" NOT NULL DEFAULT 'delivery'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "orders" DROP COLUMN "deliveryType"`);
    await queryRunner.query(`DROP TYPE "public"."orders_deliverytype_enum"`);
  }
}
