import { MigrationInterface, QueryRunner } from 'typeorm';

export class AutoMigration1776681965839 implements MigrationInterface {
  name = 'AutoMigration1776681965839';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "products" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "name" character varying(255) NOT NULL, "sku" character varying(100) NOT NULL, "barcode" character varying(100), "brand" character varying(100), "unit" character varying(50) NOT NULL, "isActive" boolean NOT NULL DEFAULT true, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_0806c755e0aca124e67c0cf6d7d" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_c44ac33a05b144dd0d9ddcf932" ON "products" ("sku") `,
    );
    await queryRunner.query(
      `CREATE TABLE "shops" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "name" character varying(255) NOT NULL, "code" character varying(100) NOT NULL, "address" character varying(255), "region" character varying(100), "isActive" boolean NOT NULL DEFAULT true, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_3c6aaa6607d287de99815e60b96" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_da5c5ea63faff39450f03e9b06" ON "shops" ("code") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."shipments_status_enum" AS ENUM('draft', 'sent', 'received', 'cancelled')`,
    );
    await queryRunner.query(
      `CREATE TABLE "shipments" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "shopId" uuid NOT NULL, "status" "public"."shipments_status_enum" NOT NULL DEFAULT 'draft', "sentAt" TIMESTAMP WITH TIME ZONE, "receivedAt" TIMESTAMP WITH TIME ZONE, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_6deda4532ac542a93eab214b564" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."shipment_items_status_enum" AS ENUM('active', 'expired', 'damaged', 'returned')`,
    );
    await queryRunner.query(
      `CREATE TABLE "shipment_items" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "shipmentId" uuid NOT NULL, "productId" uuid NOT NULL, "batchNumber" character varying(100) NOT NULL, "quantitySent" integer NOT NULL, "quantityReceived" integer, "productionDate" date, "expiryDate" date, "status" "public"."shipment_items_status_enum" NOT NULL DEFAULT 'active', "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_7dfc873be1417190f0e5e001dd3" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "stock_balances" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "shopId" uuid NOT NULL, "productId" uuid NOT NULL, "batchNumber" character varying(100) NOT NULL, "expiryDate" date, "quantityAvailable" integer NOT NULL DEFAULT '0', "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_4c0d249ce58f9a559eb7df31b23" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_df98563962d03085a7606797c6" ON "stock_balances" ("shopId", "productId", "batchNumber", "expiryDate") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."stock_movements_movementtype_enum" AS ENUM('incoming', 'outgoing', 'adjustment', 'expired', 'returned')`,
    );
    await queryRunner.query(
      `CREATE TABLE "stock_movements" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "shopId" uuid NOT NULL, "productId" uuid NOT NULL, "shipmentItemId" uuid, "movementType" "public"."stock_movements_movementtype_enum" NOT NULL, "quantity" integer NOT NULL, "batchNumber" character varying(100), "expiryDate" date, "note" character varying(255), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_57a26b190618550d8e65fb860e7" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_81ee15db8935d6048e930b6115" ON "stock_movements" ("shopId", "productId", "movementType") `,
    );
    await queryRunner.query(
      `ALTER TABLE "shipments" ADD CONSTRAINT "FK_d5533e1491fdbbb7a4608981833" FOREIGN KEY ("shopId") REFERENCES "shops"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "shipment_items" ADD CONSTRAINT "FK_eeef177e88218449410bbb3af44" FOREIGN KEY ("shipmentId") REFERENCES "shipments"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "shipment_items" ADD CONSTRAINT "FK_4adc7d31b2e34803fb8b0d7ec7f" FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "stock_balances" ADD CONSTRAINT "FK_a65408431845cca01dc69c72957" FOREIGN KEY ("shopId") REFERENCES "shops"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "stock_balances" ADD CONSTRAINT "FK_6840607b19b9f629d9c6845f31c" FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "stock_movements" ADD CONSTRAINT "FK_16124807474108d4d4d4b9d4139" FOREIGN KEY ("shopId") REFERENCES "shops"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "stock_movements" ADD CONSTRAINT "FK_a3acb59db67e977be45e382fc56" FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "stock_movements" ADD CONSTRAINT "FK_97ed9df58637878f7631780e584" FOREIGN KEY ("shipmentItemId") REFERENCES "shipment_items"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "stock_movements" DROP CONSTRAINT "FK_97ed9df58637878f7631780e584"`,
    );
    await queryRunner.query(
      `ALTER TABLE "stock_movements" DROP CONSTRAINT "FK_a3acb59db67e977be45e382fc56"`,
    );
    await queryRunner.query(
      `ALTER TABLE "stock_movements" DROP CONSTRAINT "FK_16124807474108d4d4d4b9d4139"`,
    );
    await queryRunner.query(
      `ALTER TABLE "stock_balances" DROP CONSTRAINT "FK_6840607b19b9f629d9c6845f31c"`,
    );
    await queryRunner.query(
      `ALTER TABLE "stock_balances" DROP CONSTRAINT "FK_a65408431845cca01dc69c72957"`,
    );
    await queryRunner.query(
      `ALTER TABLE "shipment_items" DROP CONSTRAINT "FK_4adc7d31b2e34803fb8b0d7ec7f"`,
    );
    await queryRunner.query(
      `ALTER TABLE "shipment_items" DROP CONSTRAINT "FK_eeef177e88218449410bbb3af44"`,
    );
    await queryRunner.query(
      `ALTER TABLE "shipments" DROP CONSTRAINT "FK_d5533e1491fdbbb7a4608981833"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_81ee15db8935d6048e930b6115"`,
    );
    await queryRunner.query(`DROP TABLE "stock_movements"`);
    await queryRunner.query(
      `DROP TYPE "public"."stock_movements_movementtype_enum"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_df98563962d03085a7606797c6"`,
    );
    await queryRunner.query(`DROP TABLE "stock_balances"`);
    await queryRunner.query(`DROP TABLE "shipment_items"`);
    await queryRunner.query(`DROP TYPE "public"."shipment_items_status_enum"`);
    await queryRunner.query(`DROP TABLE "shipments"`);
    await queryRunner.query(`DROP TYPE "public"."shipments_status_enum"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_da5c5ea63faff39450f03e9b06"`,
    );
    await queryRunner.query(`DROP TABLE "shops"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_c44ac33a05b144dd0d9ddcf932"`,
    );
    await queryRunner.query(`DROP TABLE "products"`);
  }
}
