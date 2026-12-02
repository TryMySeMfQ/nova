-- Reviews can be reported. Kept in its own file because a new enum value cannot be used
-- in the same transaction that adds it. Spec: docs/specs/reviews-notifications.md.

alter type public.report_target add value if not exists 'review';
