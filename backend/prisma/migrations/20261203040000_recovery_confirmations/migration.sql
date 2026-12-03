CREATE TABLE "RecoveryConfirmation" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "goalId" TEXT NOT NULL,
    "authKind" TEXT NOT NULL,
    "authId" TEXT NOT NULL,
    "applicationToken" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),
    "invalidatedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RecoveryConfirmation_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "RecoveryConfirmation_userId_consumedAt_expiresAt_idx" ON "RecoveryConfirmation"("userId", "consumedAt", "expiresAt");
CREATE INDEX "RecoveryConfirmation_authKind_authId_idx" ON "RecoveryConfirmation"("authKind", "authId");
CREATE INDEX "RecoveryConfirmation_expiresAt_idx" ON "RecoveryConfirmation"("expiresAt");

ALTER TABLE "RecoveryConfirmation" ADD CONSTRAINT "RecoveryConfirmation_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
