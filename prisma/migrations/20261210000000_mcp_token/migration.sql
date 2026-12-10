-- MCP API tokens: let external AI clients connect over MCP and control the app.
CREATE TABLE "mcp_token" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "token_hash" TEXT NOT NULL,
    "prefix" TEXT NOT NULL,
    "owner_id" TEXT NOT NULL,
    "last_used_at" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mcp_token_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "mcp_token_token_hash_key" ON "mcp_token"("token_hash");
