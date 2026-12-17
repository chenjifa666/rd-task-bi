-- CreateTable
CREATE TABLE `sync_locks` (
    `lock_name` VARCHAR(64) NOT NULL,
    `locked_by` VARCHAR(128) NULL,
    `locked_at` DATETIME(3) NULL,
    `expires_at` DATETIME(3) NULL,

    PRIMARY KEY (`lock_name`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `wps_sync_runs` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `trigger` ENUM('SCHEDULE', 'MANUAL', 'REPROCESS', 'SNAPSHOT') NOT NULL DEFAULT 'SCHEDULE',
    `status` ENUM('RUNNING', 'SUCCESS', 'FAILED', 'PARTIAL') NOT NULL DEFAULT 'RUNNING',
    `started_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `finished_at` DATETIME(3) NULL,
    `fetched` INTEGER NOT NULL DEFAULT 0,
    `created` INTEGER NOT NULL DEFAULT 0,
    `updated` INTEGER NOT NULL DEFAULT 0,
    `skipped` INTEGER NOT NULL DEFAULT 0,
    `deleted` INTEGER NOT NULL DEFAULT 0,
    `warnings` JSON NULL,
    `attempt` INTEGER NOT NULL DEFAULT 1,
    `error` TEXT NULL,

    INDEX `wps_sync_runs_started_at_idx`(`started_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `wps_sync_records` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `sheet_id` INTEGER NOT NULL,
    `wps_record_id` VARCHAR(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
    `raw_json` JSON NOT NULL,
    `raw_hash` CHAR(64) NOT NULL,
    `first_seen_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `last_seen_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `last_changed_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `last_sync_run_id` INTEGER NULL,
    `is_deleted` BOOLEAN NOT NULL DEFAULT false,
    `deleted_at` DATETIME(3) NULL,

    INDEX `wps_sync_records_raw_hash_idx`(`raw_hash`),
    UNIQUE INDEX `wps_sync_records_sheet_id_wps_record_id_key`(`sheet_id`, `wps_record_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `wps_record_versions` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `sync_record_id` INTEGER NOT NULL,
    `raw_json` JSON NOT NULL,
    `raw_hash` CHAR(64) NOT NULL,
    `fetched_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `sync_run_id` INTEGER NOT NULL,

    UNIQUE INDEX `wps_record_versions_sync_record_id_raw_hash_key`(`sync_record_id`, `raw_hash`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `companies` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(64) NOT NULL,

    UNIQUE INDEX `companies_name_key`(`name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `modules` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(64) NOT NULL,

    UNIQUE INDEX `modules_name_key`(`name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `people` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(64) NOT NULL,

    UNIQUE INDEX `people_name_key`(`name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `task_statuses` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(32) NOT NULL,
    `category` ENUM('DONE', 'DEV', 'TODO', 'SUSPENDED') NOT NULL DEFAULT 'TODO',
    `sort_order` INTEGER NOT NULL DEFAULT 0,

    UNIQUE INDEX `task_statuses_name_key`(`name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `tasks` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `wps_record_id` VARCHAR(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
    `sync_record_id` INTEGER NULL,
    `feature` VARCHAR(500) NOT NULL,
    `description` TEXT NOT NULL,
    `source_text` TEXT NOT NULL,
    `status_id` INTEGER NOT NULL,
    `status_display` VARCHAR(32) NOT NULL,
    `module_id` INTEGER NULL,
    `module_display` VARCHAR(64) NOT NULL DEFAULT '',
    `type` VARCHAR(32) NOT NULL DEFAULT '迭代',
    `priority` VARCHAR(16) NOT NULL DEFAULT 'P2',
    `platform` VARCHAR(128) NOT NULL DEFAULT '',
    `company_display` VARCHAR(64) NOT NULL DEFAULT '',
    `company_all_display` VARCHAR(255) NOT NULL DEFAULT '',
    `owner_product_display` VARCHAR(255) NOT NULL DEFAULT '',
    `owner_backend_display` VARCHAR(255) NOT NULL DEFAULT '',
    `owner_frontend_display` VARCHAR(255) NOT NULL DEFAULT '',
    `owner_test_display` VARCHAR(255) NOT NULL DEFAULT '',
    `opened_at` DATE NULL,
    `uat_plan` DATE NULL,
    `release_actual` DATE NULL,
    `release_kind` VARCHAR(32) NOT NULL DEFAULT '',
    `workload` TEXT NOT NULL,
    `progress_text` VARCHAR(255) NOT NULL DEFAULT '',
    `test_result` VARCHAR(64) NOT NULL DEFAULT '',
    `test_result_remark` TEXT NOT NULL,
    `sync_state` ENUM('SYNCED', 'LOCAL_DIRTY', 'CONFLICT', 'GONE') NOT NULL DEFAULT 'SYNCED',
    `rev` INTEGER NOT NULL DEFAULT 1,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    UNIQUE INDEX `tasks_wps_record_id_key`(`wps_record_id`),
    UNIQUE INDEX `tasks_sync_record_id_key`(`sync_record_id`),
    INDEX `tasks_status_id_uat_plan_idx`(`status_id`, `uat_plan`),
    INDEX `tasks_company_display_status_id_idx`(`company_display`, `status_id`),
    INDEX `tasks_uat_plan_idx`(`uat_plan`),
    INDEX `tasks_deleted_at_idx`(`deleted_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `task_companies` (
    `task_id` INTEGER NOT NULL,
    `company_id` INTEGER NOT NULL,
    `is_primary` BOOLEAN NOT NULL DEFAULT false,

    INDEX `task_companies_company_id_idx`(`company_id`),
    PRIMARY KEY (`task_id`, `company_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `task_owners` (
    `task_id` INTEGER NOT NULL,
    `person_id` INTEGER NOT NULL,
    `role` ENUM('PRODUCT', 'BACKEND', 'FRONTEND', 'TEST') NOT NULL,

    INDEX `task_owners_person_id_role_idx`(`person_id`, `role`),
    PRIMARY KEY (`task_id`, `person_id`, `role`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `task_changes` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `task_id` INTEGER NOT NULL,
    `field` VARCHAR(64) NOT NULL,
    `before` JSON NULL,
    `after` JSON NULL,
    `actor` VARCHAR(64) NOT NULL DEFAULT 'system:sync',
    `source` VARCHAR(32) NOT NULL DEFAULT 'sync',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `task_changes_task_id_created_at_idx`(`task_id`, `created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `attachments` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `task_id` INTEGER NOT NULL,
    `upload_id` VARCHAR(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
    `name` VARCHAR(255) NOT NULL,
    `mime` VARCHAR(64) NOT NULL DEFAULT '',
    `size` INTEGER NOT NULL DEFAULT 0,
    `cache_path` VARCHAR(255) NOT NULL DEFAULT '',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `attachments_upload_id_idx`(`upload_id`),
    UNIQUE INDEX `attachments_task_id_upload_id_key`(`task_id`, `upload_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `users` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `username` VARCHAR(64) NOT NULL,
    `display_name` VARCHAR(64) NOT NULL,
    `password_hash` VARCHAR(255) NOT NULL,
    `role` ENUM('ADMIN', 'PM', 'DEV', 'VIEWER') NOT NULL DEFAULT 'DEV',
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `users_username_key`(`username`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `user_companies` (
    `user_id` INTEGER NOT NULL,
    `company_id` INTEGER NOT NULL,

    PRIMARY KEY (`user_id`, `company_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `wps_sync_records` ADD CONSTRAINT `wps_sync_records_last_sync_run_id_fkey` FOREIGN KEY (`last_sync_run_id`) REFERENCES `wps_sync_runs`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wps_record_versions` ADD CONSTRAINT `wps_record_versions_sync_record_id_fkey` FOREIGN KEY (`sync_record_id`) REFERENCES `wps_sync_records`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `tasks` ADD CONSTRAINT `tasks_sync_record_id_fkey` FOREIGN KEY (`sync_record_id`) REFERENCES `wps_sync_records`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `tasks` ADD CONSTRAINT `tasks_status_id_fkey` FOREIGN KEY (`status_id`) REFERENCES `task_statuses`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `tasks` ADD CONSTRAINT `tasks_module_id_fkey` FOREIGN KEY (`module_id`) REFERENCES `modules`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `task_companies` ADD CONSTRAINT `task_companies_task_id_fkey` FOREIGN KEY (`task_id`) REFERENCES `tasks`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `task_companies` ADD CONSTRAINT `task_companies_company_id_fkey` FOREIGN KEY (`company_id`) REFERENCES `companies`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `task_owners` ADD CONSTRAINT `task_owners_task_id_fkey` FOREIGN KEY (`task_id`) REFERENCES `tasks`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `task_owners` ADD CONSTRAINT `task_owners_person_id_fkey` FOREIGN KEY (`person_id`) REFERENCES `people`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `task_changes` ADD CONSTRAINT `task_changes_task_id_fkey` FOREIGN KEY (`task_id`) REFERENCES `tasks`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `attachments` ADD CONSTRAINT `attachments_task_id_fkey` FOREIGN KEY (`task_id`) REFERENCES `tasks`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `user_companies` ADD CONSTRAINT `user_companies_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `user_companies` ADD CONSTRAINT `user_companies_company_id_fkey` FOREIGN KEY (`company_id`) REFERENCES `companies`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

