import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddNotifications1777809956775 implements MigrationInterface {
  name = 'AddNotifications1777809956775';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "public"."notifications_entitytype_enum" AS ENUM('order')`,
    );

    await queryRunner.query(
      `CREATE TABLE "notifications" (
         "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
         "type" character varying(100) NOT NULL,
         "entityType" "public"."notifications_entitytype_enum" NOT NULL,
         "entityId" uuid NOT NULL,
         "title" character varying(255) NOT NULL,
         "body" text NOT NULL,
         "data" jsonb,
         "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
         CONSTRAINT "PK_notifications" PRIMARY KEY ("id")
       )`,
    );

    await queryRunner.query(
      `CREATE INDEX "IDX_notifications_entity" ON "notifications" ("entityType", "entityId")`,
    );

    await queryRunner.query(
      `CREATE TABLE "notification_recipients" (
         "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
         "notificationId" uuid NOT NULL,
         "userId" uuid NOT NULL,
         "readAt" TIMESTAMP WITH TIME ZONE,
         "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
         CONSTRAINT "PK_notification_recipients" PRIMARY KEY ("id")
       )`,
    );

    await queryRunner.query(
      `ALTER TABLE "notification_recipients"
         ADD CONSTRAINT "FK_notification_recipients_notification"
         FOREIGN KEY ("notificationId") REFERENCES "notifications"("id")
         ON DELETE CASCADE ON UPDATE NO ACTION`,
    );

    await queryRunner.query(
      `ALTER TABLE "notification_recipients"
         ADD CONSTRAINT "FK_notification_recipients_user"
         FOREIGN KEY ("userId") REFERENCES "users"("id")
         ON DELETE CASCADE ON UPDATE NO ACTION`,
    );

    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_notification_recipients" ON "notification_recipients" ("notificationId", "userId")`,
    );

    await queryRunner.query(
      `CREATE INDEX "IDX_notification_recipients_userId_unread" ON "notification_recipients" ("userId", "readAt") WHERE "readAt" IS NULL`,
    );

    await queryRunner.query(
      `CREATE INDEX "IDX_notification_recipients_userId_createdAt" ON "notification_recipients" ("userId", "createdAt")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX "public"."IDX_notification_recipients_userId_createdAt"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_notification_recipients_userId_unread"`,
    );
    await queryRunner.query(`DROP INDEX "public"."UQ_notification_recipients"`);
    await queryRunner.query(
      `ALTER TABLE "notification_recipients" DROP CONSTRAINT "FK_notification_recipients_user"`,
    );
    await queryRunner.query(
      `ALTER TABLE "notification_recipients" DROP CONSTRAINT "FK_notification_recipients_notification"`,
    );
    await queryRunner.query(`DROP TABLE "notification_recipients"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_notifications_entity"`);
    await queryRunner.query(`DROP TABLE "notifications"`);
    await queryRunner.query(
      `DROP TYPE "public"."notifications_entitytype_enum"`,
    );
  }
}
