-- Create partial unique index on notifications(type) to enforce database-level uniqueness for critical transaction emails
CREATE UNIQUE INDEX IF NOT EXISTS notifications_type_partial_unique_idx 
ON public.notifications(type) 
WHERE type LIKE 'expiry-reminder:%' 
   OR type LIKE 'upcoming-bill:%'
   OR type LIKE 'purchase-success:%'
   OR type LIKE 'purchase-failed:%';
