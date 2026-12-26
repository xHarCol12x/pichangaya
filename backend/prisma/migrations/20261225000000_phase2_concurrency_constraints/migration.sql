-- Phase 2: PostgreSQL concurrency constraints, Decimal(10, 2) monetary columns, and missing indexes

CREATE EXTENSION IF NOT EXISTS btree_gist;

-- 1. Migrate monetary Float columns to DECIMAL(10, 2)
ALTER TABLE "Field"
  ALTER COLUMN "pricePerHour" TYPE DECIMAL(10, 2)
  USING ROUND("pricePerHour"::numeric, 2);

ALTER TABLE "Booking"
  ALTER COLUMN "totalPrice" TYPE DECIMAL(10, 2)
  USING ROUND("totalPrice"::numeric, 2);

ALTER TABLE "Payment"
  ALTER COLUMN "amount" TYPE DECIMAL(10, 2)
  USING ROUND("amount"::numeric, 2);

ALTER TABLE "SubscriptionPlan"
  ALTER COLUMN "priceMensual" TYPE DECIMAL(10, 2)
  USING ROUND("priceMensual"::numeric, 2),
  ALTER COLUMN "priceAnual" TYPE DECIMAL(10, 2)
  USING ROUND("priceAnual"::numeric, 2);

ALTER TABLE "TenantInvoice"
  ALTER COLUMN "amount" TYPE DECIMAL(10, 2)
  USING ROUND("amount"::numeric, 2);

-- 2. Missing B-tree and unique indexes
CREATE INDEX IF NOT EXISTS "Tenant_isActive_subscriptionEndsAt_idx" ON "Tenant"("isActive", "subscriptionEndsAt");
CREATE INDEX IF NOT EXISTS "TenantMembership_userId_idx" ON "TenantMembership"("userId");
CREATE INDEX IF NOT EXISTS "Session_expiresAt_idx" ON "Session"("expiresAt");
CREATE INDEX IF NOT EXISTS "Venue_tenantId_deletedAt_idx" ON "Venue"("tenantId", "deletedAt");
CREATE INDEX IF NOT EXISTS "Field_venueId_deletedAt_idx" ON "Field"("venueId", "deletedAt");
CREATE INDEX IF NOT EXISTS "Client_venueId_deletedAt_idx" ON "Client"("venueId", "deletedAt");
CREATE INDEX IF NOT EXISTS "Booking_clientId_idx" ON "Booking"("clientId");
CREATE INDEX IF NOT EXISTS "Booking_fieldId_deletedAt_startTime_endTime_idx" ON "Booking"("fieldId", "deletedAt", "startTime", "endTime");
CREATE INDEX IF NOT EXISTS "Payment_userId_idx" ON "Payment"("userId");
CREATE INDEX IF NOT EXISTS "Payment_status_idx" ON "Payment"("status");
CREATE INDEX IF NOT EXISTS "Payment_createdAt_idx" ON "Payment"("createdAt");
CREATE UNIQUE INDEX IF NOT EXISTS "Payment_transactionId_key" ON "Payment"("transactionId");
CREATE INDEX IF NOT EXISTS "AnalyticsLog_event_createdAt_idx" ON "AnalyticsLog"("event", "createdAt");
CREATE INDEX IF NOT EXISTS "AnalyticsLog_userId_idx" ON "AnalyticsLog"("userId");
CREATE INDEX IF NOT EXISTS "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");
CREATE INDEX IF NOT EXISTS "AuditLog_entityType_entityId_idx" ON "AuditLog"("entityType", "entityId");
CREATE INDEX IF NOT EXISTS "AuditLog_userId_idx" ON "AuditLog"("userId");
CREATE INDEX IF NOT EXISTS "PasswordResetToken_userId_idx" ON "PasswordResetToken"("userId");
CREATE INDEX IF NOT EXISTS "PasswordResetToken_expiresAt_idx" ON "PasswordResetToken"("expiresAt");
CREATE INDEX IF NOT EXISTS "TenantInvoice_userId_idx" ON "TenantInvoice"("userId");
CREATE INDEX IF NOT EXISTS "TenantInvoice_paymentId_idx" ON "TenantInvoice"("paymentId");
CREATE INDEX IF NOT EXISTS "PushSubscription_userId_idx" ON "PushSubscription"("userId");

-- 3. Partial unique index for active clients per venue
CREATE UNIQUE INDEX IF NOT EXISTS "Client_venueId_phone_active_key"
  ON "Client"("venueId", "phone")
  WHERE "deletedAt" IS NULL;

-- 4. Booking integrity check constraint: endTime must be strictly after startTime
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'booking_end_after_start'
      AND conrelid = '"Booking"'::regclass
  ) THEN
    ALTER TABLE "Booking"
      ADD CONSTRAINT "booking_end_after_start"
      CHECK ("endTime" > "startTime");
  END IF;
END $$;

-- 5. PostgreSQL GiST exclusion constraint preventing overlapping active bookings on the same field
-- Uses tsrange (not tstzrange) because Prisma DateTime maps to timestamp(3) without time zone
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'booking_no_overlapping_active_slots'
      AND conrelid = '"Booking"'::regclass
  ) THEN
    ALTER TABLE "Booking"
      ADD CONSTRAINT "booking_no_overlapping_active_slots"
      EXCLUDE USING gist (
        "fieldId" WITH =,
        tsrange("startTime", "endTime", '[)') WITH &&
      )
      WHERE ("status" IN ('CONFIRMED', 'PENDING') AND "deletedAt" IS NULL);
  END IF;
END $$;
