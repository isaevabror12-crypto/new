import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddCustomers1776841939739 implements MigrationInterface {
  name = 'AddCustomers1776841939739';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "public"."customers_paymentterms_enum" AS ENUM('cash', 'card', 'bank_prepayment', 'bank_post_payment')`,
    );
    await queryRunner.query(
      `CREATE TABLE "customers" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "companyName" character varying(255) NOT NULL, "tin" character varying(50) NOT NULL, "contractNumber" character varying(100) NOT NULL, "phone" character varying(32) NOT NULL, "paymentTerms" "public"."customers_paymentterms_enum" NOT NULL DEFAULT 'bank_prepayment', "discountPercent" numeric(5,2) NOT NULL DEFAULT '0', "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_133ec679a801fab5e070f73d3ea" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_d7e7f8c22d7df76a8f7b361c8e" ON "customers" ("tin") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_ee8c6d396b24297abce7e929e8" ON "customers" ("contractNumber") `,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX "public"."IDX_ee8c6d396b24297abce7e929e8"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_d7e7f8c22d7df76a8f7b361c8e"`,
    );
    await queryRunner.query(`DROP TABLE "customers"`);
    await queryRunner.query(`DROP TYPE "public"."customers_paymentterms_enum"`);
  }
}
