-- AlterTable
ALTER TABLE "drivers" ALTER COLUMN "rating" SET DATA TYPE DOUBLE PRECISION;

-- AlterTable
ALTER TABLE "ratings" ADD COLUMN "admin_id" INTEGER;

-- CreateIndex
CREATE UNIQUE INDEX "ratings_driver_id_admin_id_key" ON "ratings"("driver_id", "admin_id");

-- AddForeignKey
ALTER TABLE "ratings" ADD CONSTRAINT "ratings_admin_id_fkey" FOREIGN KEY ("admin_id") REFERENCES "admins"("id") ON DELETE SET NULL ON UPDATE CASCADE;
