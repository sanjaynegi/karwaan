-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_ItineraryItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "tripId" TEXT NOT NULL,
    "day" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "note" TEXT,
    "time" TEXT,
    "category" TEXT NOT NULL DEFAULT 'other',
    "location" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdById" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ItineraryItem_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "Trip" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_ItineraryItem" ("createdAt", "day", "id", "note", "time", "title", "tripId") SELECT "createdAt", "day", "id", "note", "time", "title", "tripId" FROM "ItineraryItem";
DROP TABLE "ItineraryItem";
ALTER TABLE "new_ItineraryItem" RENAME TO "ItineraryItem";
CREATE INDEX "ItineraryItem_tripId_day_idx" ON "ItineraryItem"("tripId", "day");
CREATE TABLE "new_Trip" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'group',
    "destination" TEXT,
    "startDate" DATETIME,
    "endDate" DATETIME,
    "datesLocked" BOOLEAN NOT NULL DEFAULT false,
    "joinMode" TEXT NOT NULL DEFAULT 'open',
    "planDays" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO "new_Trip" ("createdAt", "datesLocked", "destination", "endDate", "id", "joinMode", "name", "slug", "startDate", "type") SELECT "createdAt", "datesLocked", "destination", "endDate", "id", "joinMode", "name", "slug", "startDate", "type" FROM "Trip";
DROP TABLE "Trip";
ALTER TABLE "new_Trip" RENAME TO "Trip";
CREATE UNIQUE INDEX "Trip_slug_key" ON "Trip"("slug");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
