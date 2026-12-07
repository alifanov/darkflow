-- DropForeignKey
ALTER TABLE "SecurityStatus" DROP CONSTRAINT "SecurityStatus_projectId_fkey";

-- DropForeignKey
ALTER TABLE "ArchitectureStatus" DROP CONSTRAINT "ArchitectureStatus_projectId_fkey";

-- DropForeignKey
ALTER TABLE "Commit" DROP CONSTRAINT "Commit_projectId_fkey";

-- DropForeignKey
ALTER TABLE "WorkerStatus" DROP CONSTRAINT "WorkerStatus_projectId_fkey";

-- DropTable
DROP TABLE "SecurityStatus";

-- DropTable
DROP TABLE "ArchitectureStatus";

-- DropTable
DROP TABLE "Commit";

-- DropTable
DROP TABLE "WorkerStatus";

