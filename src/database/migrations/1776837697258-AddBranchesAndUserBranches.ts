import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddBranchesAndUserBranches1776837697258
  implements MigrationInterface
{
  name = 'AddBranchesAndUserBranches1776837697258';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "user_branches" ("userId" uuid NOT NULL, "branchId" uuid NOT NULL, "assignedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "assignedById" uuid, CONSTRAINT "PK_ad3d4d119e012f3b6ab0e0e2180" PRIMARY KEY ("userId", "branchId"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "branches" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "name" character varying(255) NOT NULL, "code" character varying(20) NOT NULL, "address" character varying(500), "region" character varying(100), "deliveryThreshold" numeric(18,2) NOT NULL DEFAULT '500000', "isActive" boolean NOT NULL DEFAULT true, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_7f37d3b42defea97f1df0d19535" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_9c06cbb83feb2f0be6263bd47e" ON "branches" ("code") `,
    );
    await queryRunner.query(
      `ALTER TABLE "user_branches" ADD CONSTRAINT "FK_730d741ac106176848e5b3c96cd" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_branches" ADD CONSTRAINT "FK_d4bfb1375daa4e5e17f3def2403" FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_branches" ADD CONSTRAINT "FK_3c16b7bad71ec012511dbf200cb" FOREIGN KEY ("assignedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "user_branches" DROP CONSTRAINT "FK_3c16b7bad71ec012511dbf200cb"`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_branches" DROP CONSTRAINT "FK_d4bfb1375daa4e5e17f3def2403"`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_branches" DROP CONSTRAINT "FK_730d741ac106176848e5b3c96cd"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_9c06cbb83feb2f0be6263bd47e"`,
    );
    await queryRunner.query(`DROP TABLE "branches"`);
    await queryRunner.query(`DROP TABLE "user_branches"`);
  }
}
