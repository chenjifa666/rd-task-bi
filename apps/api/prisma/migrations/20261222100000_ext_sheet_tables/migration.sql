-- CreateTable
CREATE TABLE `ext_sheet_menus` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `sheet_id` INTEGER NOT NULL,
    `name` VARCHAR(128) NOT NULL,
    `table_name` VARCHAR(64) NOT NULL,
    `sheet_index` INTEGER NOT NULL,
    `row_from` INTEGER NOT NULL DEFAULT 0,
    `col_from` INTEGER NOT NULL DEFAULT 0,
    `row_count` INTEGER NOT NULL,
    `col_count` INTEGER NOT NULL,
    `data_row_count` INTEGER NOT NULL DEFAULT 0,
    `synced_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `ext_sheet_menus_sheet_id_key`(`sheet_id`),
    INDEX `ext_sheet_menus_sheet_index_idx`(`sheet_index`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ext_sheet_tab_1` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `row_no` INTEGER NOT NULL,
    `is_header` BOOLEAN NOT NULL DEFAULT false,
    `row_title` VARCHAR(255) NOT NULL DEFAULT '',
    `row_text` TEXT NOT NULL,
    `named_json` JSON NOT NULL,
    `cells_json` JSON NOT NULL,
    `merges_json` JSON NOT NULL,
    `synced_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `ext_sheet_tab_1_row_no_key`(`row_no`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ext_sheet_tab_2` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `row_no` INTEGER NOT NULL,
    `is_header` BOOLEAN NOT NULL DEFAULT false,
    `row_title` VARCHAR(255) NOT NULL DEFAULT '',
    `row_text` TEXT NOT NULL,
    `named_json` JSON NOT NULL,
    `cells_json` JSON NOT NULL,
    `merges_json` JSON NOT NULL,
    `synced_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `ext_sheet_tab_2_row_no_key`(`row_no`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ext_sheet_tab_3` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `row_no` INTEGER NOT NULL,
    `is_header` BOOLEAN NOT NULL DEFAULT false,
    `row_title` VARCHAR(255) NOT NULL DEFAULT '',
    `row_text` TEXT NOT NULL,
    `named_json` JSON NOT NULL,
    `cells_json` JSON NOT NULL,
    `merges_json` JSON NOT NULL,
    `synced_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `ext_sheet_tab_3_row_no_key`(`row_no`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ext_sheet_tab_4` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `row_no` INTEGER NOT NULL,
    `is_header` BOOLEAN NOT NULL DEFAULT false,
    `row_title` VARCHAR(255) NOT NULL DEFAULT '',
    `row_text` TEXT NOT NULL,
    `named_json` JSON NOT NULL,
    `cells_json` JSON NOT NULL,
    `merges_json` JSON NOT NULL,
    `synced_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `ext_sheet_tab_4_row_no_key`(`row_no`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ext_sheet_tab_5` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `row_no` INTEGER NOT NULL,
    `is_header` BOOLEAN NOT NULL DEFAULT false,
    `row_title` VARCHAR(255) NOT NULL DEFAULT '',
    `row_text` TEXT NOT NULL,
    `named_json` JSON NOT NULL,
    `cells_json` JSON NOT NULL,
    `merges_json` JSON NOT NULL,
    `synced_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `ext_sheet_tab_5_row_no_key`(`row_no`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ext_sheet_tab_6` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `row_no` INTEGER NOT NULL,
    `is_header` BOOLEAN NOT NULL DEFAULT false,
    `row_title` VARCHAR(255) NOT NULL DEFAULT '',
    `row_text` TEXT NOT NULL,
    `named_json` JSON NOT NULL,
    `cells_json` JSON NOT NULL,
    `merges_json` JSON NOT NULL,
    `synced_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `ext_sheet_tab_6_row_no_key`(`row_no`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ext_sheet_tab_7` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `row_no` INTEGER NOT NULL,
    `is_header` BOOLEAN NOT NULL DEFAULT false,
    `row_title` VARCHAR(255) NOT NULL DEFAULT '',
    `row_text` TEXT NOT NULL,
    `named_json` JSON NOT NULL,
    `cells_json` JSON NOT NULL,
    `merges_json` JSON NOT NULL,
    `synced_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `ext_sheet_tab_7_row_no_key`(`row_no`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ext_sheet_tab_8` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `row_no` INTEGER NOT NULL,
    `is_header` BOOLEAN NOT NULL DEFAULT false,
    `row_title` VARCHAR(255) NOT NULL DEFAULT '',
    `row_text` TEXT NOT NULL,
    `named_json` JSON NOT NULL,
    `cells_json` JSON NOT NULL,
    `merges_json` JSON NOT NULL,
    `synced_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `ext_sheet_tab_8_row_no_key`(`row_no`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ext_sheet_tab_9` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `row_no` INTEGER NOT NULL,
    `is_header` BOOLEAN NOT NULL DEFAULT false,
    `row_title` VARCHAR(255) NOT NULL DEFAULT '',
    `row_text` TEXT NOT NULL,
    `named_json` JSON NOT NULL,
    `cells_json` JSON NOT NULL,
    `merges_json` JSON NOT NULL,
    `synced_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `ext_sheet_tab_9_row_no_key`(`row_no`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ext_sheet_tab_extra` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `sheet_id` INTEGER NOT NULL,
    `row_no` INTEGER NOT NULL,
    `is_header` BOOLEAN NOT NULL DEFAULT false,
    `row_title` VARCHAR(255) NOT NULL DEFAULT '',
    `row_text` TEXT NOT NULL,
    `named_json` JSON NOT NULL,
    `cells_json` JSON NOT NULL,
    `merges_json` JSON NOT NULL,
    `synced_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `ext_sheet_tab_extra_sheet_id_idx`(`sheet_id`),
    UNIQUE INDEX `ext_sheet_tab_extra_sheet_id_row_no_key`(`sheet_id`, `row_no`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ext_sheet_sync_runs` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `status` ENUM('RUNNING', 'SUCCESS', 'FAILED', 'PARTIAL') NOT NULL DEFAULT 'RUNNING',
    `actor` VARCHAR(64) NOT NULL DEFAULT 'manual',
    `sheets_count` INTEGER NOT NULL DEFAULT 0,
    `error` TEXT NULL,
    `started_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `finished_at` DATETIME(3) NULL,

    INDEX `ext_sheet_sync_runs_started_at_idx`(`started_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

