-- CreateIndex
CREATE INDEX "Message_contextId_createdAt_idx" ON "Message"("contextId", "createdAt");

-- CreateIndex
CREATE INDEX "GeneratedItem_contextId_createdAt_idx" ON "GeneratedItem"("contextId", "createdAt");
