/*
  Warnings:

  - You are about to drop the `Parcel` table. If the table is not empty, all the data it contains will be lost.
  - A unique constraint covering the columns `[username]` on the table `User` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `password` to the `User` table without a default value. This is not possible if the table is not empty.
  - Added the required column `username` to the `User` table without a default value. This is not possible if the table is not empty.

*/
-- DropForeignKey
ALTER TABLE "Parcel" DROP CONSTRAINT "Parcel_ownerId_fkey";

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "password" TEXT NOT NULL,
ADD COLUMN     "username" TEXT NOT NULL,
ALTER COLUMN "coins" SET DEFAULT 100;

-- DropTable
DROP TABLE "Parcel";

-- DropEnum
DROP TYPE "ParcelStatus";

-- DropEnum
DROP TYPE "ParcelTier";

-- CreateIndex
CREATE UNIQUE INDEX "User_username_key" ON "User"("username");
