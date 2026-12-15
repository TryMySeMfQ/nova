-- Team reputation (issue #13, D-110). New migration: earlier ones are never edited.
-- No new table: the reputation of a team is DERIVED from reviews that already exist (D-57 to D-60),
-- so it cannot drift from them, and a review hidden by the moderation leaves the number at once.
--
-- Rule (proposed in the issue, confirmed by the person in charge of the task):
--   * Counts the ratings a contractor gave to the developers hired, on COMPLETED contracts that came from a
--     TEAM proposal of that team. A simple average of all those ratings, rounded to 1 decimal like
--     `developer_rating`, plus how many ratings there are.
--   * Only published (D-59) and not hidden reviews count.
--   * What does not count: an individual contract of a member outside the team, and the ratings a developer
--     gave to a contractor (the reviewee must be a participant of the contract).
--   * A member who left the team later still counts: the review belongs to the team's contract (D-48).
--   * It is separate from each member's own reputation, and it is not a search filter or a ranking (D-66).
--   * A team with no rating returns (null, 0): the app shows "Sem avaliações ainda", never a zero grade.
--   * Visible to anyone only when the team is public (D-86); a private team shows it to its members only.
--     Only the aggregate leaves the database, never a single review or who wrote it.
-- Spec: docs/specs/novadev-areas.md (5.8).

create function public.team_rating(p_team uuid)
returns table (average numeric, total integer)
language sql stable security definer set search_path = '' as $$
  select round(avg(r.rating)::numeric, 1), count(*)::integer
  from public.teams t
  join public.proposals pr on pr.team_id = t.id
  join public.contracts c on c.proposal_id = pr.id and c.status = 'completed'
  join public.reviews r on r.contract_id = c.id and r.reviewer_id = c.client_id
  join public.contract_participants cp on cp.contract_id = c.id and cp.developer_id = r.reviewee_id
  where t.id = p_team
    and (t.is_public or public.is_team_member(t.id))
    and r.hidden_at is null
    and public.review_is_published(r.id);
$$;

revoke all on function public.team_rating(uuid) from public;
grant execute on function public.team_rating(uuid) to anon, authenticated;
