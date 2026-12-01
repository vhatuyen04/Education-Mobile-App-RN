CREATE TABLE "GoalRecoveryMove" (
    "id" TEXT NOT NULL,
    "goalId" TEXT NOT NULL,
    "stepId" TEXT NOT NULL,
    "missedDate" DATE NOT NULL,
    "recoveryDate" DATE NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "GoalRecoveryMove_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "GoalRecoveryMove_date_order" CHECK ("missedDate" < "recoveryDate")
);

CREATE UNIQUE INDEX "GoalStep_id_goalId_key" ON "GoalStep"("id", "goalId");
CREATE UNIQUE INDEX "GoalRecoveryMove_stepId_missedDate_key" ON "GoalRecoveryMove"("stepId", "missedDate");
CREATE UNIQUE INDEX "GoalRecoveryMove_stepId_recoveryDate_key" ON "GoalRecoveryMove"("stepId", "recoveryDate");
CREATE INDEX "GoalRecoveryMove_goalId_idx" ON "GoalRecoveryMove"("goalId");

ALTER TABLE "GoalRecoveryMove" ADD CONSTRAINT "GoalRecoveryMove_goalId_fkey"
    FOREIGN KEY ("goalId") REFERENCES "Goal"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "GoalRecoveryMove" ADD CONSTRAINT "GoalRecoveryMove_stepId_goalId_fkey"
    FOREIGN KEY ("stepId", "goalId") REFERENCES "GoalStep"("id", "goalId") ON DELETE CASCADE ON UPDATE CASCADE;
