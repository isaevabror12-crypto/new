import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddProductImportRuns1779176081006 implements MigrationInterface {
  name = 'AddProductImportRuns1779176081006';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "public"."product_import_runs_lang_enum" AS ENUM('uz', 'ru')`,
    );

    await queryRunner.query(
      `CREATE TABLE "product_import_runs" (
         "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
         "actorUserId" uuid,
         "lang" "public"."product_import_runs_lang_enum" NOT NULL,
         "createdCount" integer NOT NULL,
         "updatedCount" integer NOT NULL,
         "skippedCount" integer NOT NULL,
         "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
         CONSTRAINT "PK_product_import_runs" PRIMARY KEY ("id")
       )`,
    );

    await queryRunner.query(
      `ALTER TABLE "product_import_runs"
         ADD CONSTRAINT "FK_product_import_runs_actor"
         FOREIGN KEY ("actorUserId") REFERENCES "users"("id")
         ON DELETE SET NULL ON UPDATE NO ACTION`,
    );

    await queryRunner.query(
      `CREATE INDEX "IDX_product_import_runs_createdAt" ON "product_import_runs" ("createdAt")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX "public"."IDX_product_import_runs_createdAt"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_import_runs" DROP CONSTRAINT "FK_product_import_runs_actor"`,
    );
    await queryRunner.query(`DROP TABLE "product_import_runs"`);
    await queryRunner.query(
      `DROP TYPE "public"."product_import_runs_lang_enum"`,
    );
  }
}
