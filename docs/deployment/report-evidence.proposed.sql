-- SUPERSEDED DESIGN: use the separately reviewed 20261123000000_moderation_and_report_evidence release migration. Never execute this proposal.
-- DESIGN DRAFT ONLY: NOT part of the release migration chain. Do not apply.
-- Requires a reviewed private-storage adapter, retention/access policy and
-- explicit migration authorization. Existing reports need no backfill.
CREATE TABLE `ReportEvidence` (
  `reportId` VARCHAR(191) NOT NULL,
  `objectKey` VARCHAR(512) NOT NULL,
  `mimeType` VARCHAR(32) NOT NULL,
  `byteLength` INT UNSIGNED NOT NULL,
  `width` INT UNSIGNED NOT NULL,
  `height` INT UNSIGNED NOT NULL,
  `sha256` CHAR(64) NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`reportId`),
  UNIQUE KEY `ReportEvidence_objectKey_key` (`objectKey`),
  CONSTRAINT `ReportEvidence_reportId_fkey` FOREIGN KEY (`reportId`)
    REFERENCES `UserReport` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `ReportEvidence_type_check` CHECK (`mimeType` IN ('image/jpeg','image/png','image/webp')),
  CONSTRAINT `ReportEvidence_size_check` CHECK (`byteLength` BETWEEN 1 AND 5242880),
  CONSTRAINT `ReportEvidence_dimensions_check` CHECK (`width` BETWEEN 1 AND 16000 AND `height` BETWEEN 1 AND 16000 AND `width` * `height` <= 40000000)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
