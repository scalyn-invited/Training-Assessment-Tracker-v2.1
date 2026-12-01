ALTER TABLE assessment_appeals ADD COLUMN resolved_review_id uuid,
  ADD FOREIGN KEY (organisation_id, environment, resolved_review_id, assignment_id)
    REFERENCES assessment_reviews (organisation_id, environment, id, assignment_id);

-- Upholding retains the appealed decision. A replacement decision was inserted
-- in the same transaction as closure, so its created_at equals the closure time.
UPDATE assessment_appeals SET resolved_review_id = review_id
WHERE status = 'resolved' AND learner_outcome = 'upheld';

UPDATE assessment_appeals p SET resolved_review_id = replacement.id
FROM assessment_reviews original, assessment_reviews replacement
WHERE p.status = 'resolved' AND original.id = p.review_id
  AND replacement.attempt_id = original.attempt_id
  AND replacement.sequence > original.sequence
  AND replacement.kind = 'decision' AND replacement.status = p.learner_outcome
  AND replacement.actor_id = p.reviewer_id AND replacement.created_at = p.updated_at;
