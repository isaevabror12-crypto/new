import { MigrationInterface, QueryRunner } from 'typeorm';

export class RemoveOrderItemUnavailableStatus1777180500000
  implements MigrationInterface
{
  name = 'RemoveOrderItemUnavailableStatus1777180500000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `UPDATE "order_items" SET "status" = 'available' WHERE "status" = 'unavailable'`,
    );
    await queryRunner.query(
      `ALTER TYPE "public"."order_items_status_enum" RENAME TO "order_items_status_enum_old"`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."order_items_status_enum" AS ENUM('available', 'backordered')`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_items" ALTER COLUMN "status" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_items" ALTER COLUMN "status" TYPE "public"."order_items_status_enum" USING "status"::"text"::"public"."order_items_status_enum"`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_items" ALTER COLUMN "status" SET DEFAULT 'available'`,
    );
    await queryRunner.query(`DROP TYPE "public"."order_items_status_enum_old"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "public"."order_items_status_enum_old" AS ENUM('available', 'backordered', 'unavailable')`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_items" ALTER COLUMN "status" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_items" ALTER COLUMN "status" TYPE "public"."order_items_status_enum_old" USING "status"::"text"::"public"."order_items_status_enum_old"`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_items" ALTER COLUMN "status" SET DEFAULT 'available'`,
    );
    await queryRunner.query(`DROP TYPE "public"."order_items_status_enum"`);
    await queryRunner.query(
      `ALTER TYPE "public"."order_items_status_enum_old" RENAME TO "order_items_status_enum"`,
    );
  }
}
