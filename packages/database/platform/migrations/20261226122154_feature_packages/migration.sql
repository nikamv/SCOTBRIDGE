-- AlterTable
ALTER TABLE "tenants" ADD COLUMN     "package_id" TEXT;

-- CreateTable
CREATE TABLE "feature_packages" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "price" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "enabled_modules" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "limits" JSONB NOT NULL,
    "mobile_app_access" BOOLEAN NOT NULL DEFAULT true,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "feature_packages_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "feature_packages_name_key" ON "feature_packages"("name");

-- AddForeignKey
ALTER TABLE "tenants" ADD CONSTRAINT "tenants_package_id_fkey" FOREIGN KEY ("package_id") REFERENCES "feature_packages"("id") ON DELETE SET NULL ON UPDATE CASCADE;
