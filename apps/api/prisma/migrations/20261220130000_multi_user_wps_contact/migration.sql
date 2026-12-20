-- AlterTable
ALTER TABLE `people`
    ADD COLUMN `wps_user_id` VARCHAR(64) NULL;

-- AlterTable
ALTER TABLE `users`
    ADD COLUMN `default_owner_role` ENUM('PRODUCT', 'BACKEND', 'FRONTEND', 'TEST') NULL;
