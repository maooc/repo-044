-- CreateTable
CREATE TABLE "AlertNotificationLog" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "alertId" TEXT NOT NULL,
    "channel" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "message" TEXT,
    "errorMessage" TEXT,
    "sentAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "AlertNotificationLog_alertId_fkey" FOREIGN KEY ("alertId") REFERENCES "DeviceAlert" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "AlertNotificationLog_alertId_idx" ON "AlertNotificationLog"("alertId");

-- CreateIndex
CREATE INDEX "AlertNotificationLog_channel_status_idx" ON "AlertNotificationLog"("channel", "status");

-- CreateIndex
CREATE INDEX "AlertNotificationLog_createdAt_idx" ON "AlertNotificationLog"("createdAt");

-- CreateIndex
CREATE INDEX "DeviceAlert_ruleId_triggeredAt_idx" ON "DeviceAlert"("ruleId", "triggeredAt");
