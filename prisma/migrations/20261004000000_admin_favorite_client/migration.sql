-- CreateTable
CREATE TABLE "admin_favorite_client" (
    "id" TEXT NOT NULL,
    "admin_id" TEXT NOT NULL,
    "client_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "admin_favorite_client_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "admin_favorite_client_admin_id_client_id_key" ON "admin_favorite_client"("admin_id", "client_id");

-- CreateIndex
CREATE INDEX "admin_favorite_client_admin_id_idx" ON "admin_favorite_client"("admin_id");
