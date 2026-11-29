-- AlterTable
ALTER TABLE "clients" ADD COLUMN     "brand_color" TEXT,
ADD COLUMN     "domain" TEXT,
ADD COLUMN     "logo_url" TEXT,
ADD COLUMN     "short_name" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "clients_domain_key" ON "clients"("domain");

