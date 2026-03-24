-- CreateIndex
CREATE INDEX "AuthSession_userId_lastUsedAt_idx" ON "AuthSession"("userId", "lastUsedAt");

-- CreateIndex
CREATE INDEX "CreativeSession_userId_updatedAt_idx" ON "CreativeSession"("userId", "updatedAt");

-- CreateIndex
CREATE INDEX "InviteCode_userId_createdAt_idx" ON "InviteCode"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "UniverseAsset_userId_childId_createdAt_idx" ON "UniverseAsset"("userId", "childId", "createdAt");
