-- Event definitions replace materialised occurrences.
-- Existing rows stay in place. The application collapses a series into one
-- definition and copies every extra row into EventArchive before removing it.

ALTER TABLE "Event" ADD COLUMN "description" TEXT;
ALTER TABLE "Event" ADD COLUMN "startDate" TIMESTAMP(3);
ALTER TABLE "Event" ADD COLUMN "endDate" TIMESTAMP(3);
ALTER TABLE "Event" ADD COLUMN "startTime" TEXT;
ALTER TABLE "Event" ADD COLUMN "endTime" TEXT;
ALTER TABLE "Event" ADD COLUMN "repeatDay" INTEGER;
ALTER TABLE "Event" ADD COLUMN "repeatMonth" INTEGER;
ALTER TABLE "Event" ADD COLUMN "repeatDays" INTEGER[] NOT NULL DEFAULT ARRAY[]::INTEGER[];
ALTER TABLE "Event" ADD COLUMN "customDates" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "Event" ADD COLUMN "excludedDates" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

CREATE TABLE "EventArchive" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "reason" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EventArchive_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "EventArchive_userId_idx" ON "EventArchive"("userId");
CREATE INDEX "EventArchive_sourceId_idx" ON "EventArchive"("sourceId");

ALTER TABLE "EventArchive" ADD CONSTRAINT "EventArchive_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
