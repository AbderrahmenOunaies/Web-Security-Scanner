ALTER TABLE `Website`
  ADD COLUMN `verificationToken` VARCHAR(191) NULL,
  ADD COLUMN `verificationStatus` ENUM('PENDING', 'VERIFIED', 'FAILED') NOT NULL DEFAULT 'PENDING',
  ADD COLUMN `verifiedAt` DATETIME(3) NULL;

CREATE UNIQUE INDEX `Website_verificationToken_key` ON `Website`(`verificationToken`);
