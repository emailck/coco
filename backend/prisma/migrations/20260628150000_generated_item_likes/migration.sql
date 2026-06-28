-- Store account-owned likes for AI generated story segments.
CREATE TABLE "GeneratedItemLike" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "generatedItemId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "GeneratedItemLike_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "GeneratedItemLike_generatedItemId_fkey" FOREIGN KEY ("generatedItemId") REFERENCES "GeneratedItem" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "GeneratedItemLike_userId_generatedItemId_key" ON "GeneratedItemLike"("userId", "generatedItemId");
CREATE INDEX "GeneratedItemLike_userId_createdAt_idx" ON "GeneratedItemLike"("userId", "createdAt");
