-- CreateEnum
CREATE TYPE "Role" AS ENUM ('USER', 'ADMIN');

-- AlterTable: Add passwordHash and role columns
-- First update existing users to have a default password hash and USER role
-- The placeholder hash below is for "$$PLACEHOLDER$$" which will force re-registration
ALTER TABLE "User" ADD COLUMN "passwordHash" TEXT NOT NULL DEFAULT '$placeholder';
ALTER TABLE "User" ADD COLUMN "role" "Role" NOT NULL DEFAULT 'USER';

-- Remove the default after adding (existing rows already have the placeholder)
ALTER TABLE "User" ALTER COLUMN "passwordHash" DROP DEFAULT;

-- Add unique constraint on email
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");
