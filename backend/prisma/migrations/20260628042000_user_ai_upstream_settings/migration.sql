-- Store account-level AI upstream preference. Empty URL/key/model fields are omitted by API normalization so backend env defaults still apply.
ALTER TABLE "User" ADD COLUMN "aiUpstreamJson" JSONB;
