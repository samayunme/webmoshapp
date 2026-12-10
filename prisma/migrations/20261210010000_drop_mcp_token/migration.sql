-- MCP now authorizes from the admin login session; tokens are no longer used.
DROP TABLE IF EXISTS "mcp_token";
