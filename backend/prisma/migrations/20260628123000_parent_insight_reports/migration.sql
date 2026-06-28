-- Persist parent AI analysis reports so parent pages can show the latest saved result without re-running AI.
CREATE TABLE "ParentInsightReport" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "childId" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "insightJson" JSONB NOT NULL,
    "statsJson" JSONB NOT NULL,
    "sourceRangeJson" JSONB,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ParentInsightReport_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "ParentInsightReport_userId_childId_createdAt_idx" ON "ParentInsightReport"("userId", "childId", "createdAt");
