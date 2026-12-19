-- AlterTable
ALTER TABLE `users`
    ADD COLUMN `wps_owner_name` VARCHAR(64) NULL,
    ADD COLUMN `wps_account` VARCHAR(128) NULL;
