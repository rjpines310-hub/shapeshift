-- DropForeignKey
ALTER TABLE `Payment` DROP FOREIGN KEY `Payment_membershipId_fkey`;

-- DropIndex
DROP INDEX `Payment_membershipId_fkey` ON `Payment`;

-- AlterTable
ALTER TABLE `GymSettings` ADD COLUMN `bankAccountName` VARCHAR(191) NULL,
    ADD COLUMN `bankAccountNumber` VARCHAR(191) NULL,
    ADD COLUMN `bankName` VARCHAR(191) NULL,
    ADD COLUMN `bankQr` VARCHAR(191) NULL,
    ADD COLUMN `gcashName` VARCHAR(191) NULL,
    ADD COLUMN `gcashNumber` VARCHAR(191) NULL,
    ADD COLUMN `gcashQr` VARCHAR(191) NULL,
    ADD COLUMN `mayaName` VARCHAR(191) NULL,
    ADD COLUMN `mayaNumber` VARCHAR(191) NULL,
    ADD COLUMN `mayaQr` VARCHAR(191) NULL;

-- AlterTable
ALTER TABLE `Payment` ADD COLUMN `trainingSessionId` VARCHAR(191) NULL,
    MODIFY `membershipId` VARCHAR(191) NULL;

-- AlterTable
ALTER TABLE `Trainer` ADD COLUMN `sessionRate` DECIMAL(10, 2) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE `TrainingSession` ADD COLUMN `price` DECIMAL(10, 2) NOT NULL DEFAULT 0;

-- AddForeignKey
ALTER TABLE `Payment` ADD CONSTRAINT `Payment_membershipId_fkey` FOREIGN KEY (`membershipId`) REFERENCES `Membership`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Payment` ADD CONSTRAINT `Payment_trainingSessionId_fkey` FOREIGN KEY (`trainingSessionId`) REFERENCES `TrainingSession`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
