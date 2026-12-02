-- Phase 3 (contracting): new enum values. Kept in its own file because a new enum
-- value cannot be used in the same transaction that adds it.
-- Spec: docs/specs/contracting.md. Decisions: D-36 to D-43.

alter type public.project_status add value if not exists 'in_progress';
alter type public.project_status add value if not exists 'completed';

alter type public.proposal_status add value if not exists 'shortlisted';
alter type public.proposal_status add value if not exists 'accepted';
alter type public.proposal_status add value if not exists 'rejected';
