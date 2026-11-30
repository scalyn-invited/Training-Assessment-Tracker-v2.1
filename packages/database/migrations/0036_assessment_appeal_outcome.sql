ALTER TABLE assessment_appeals
  ADD COLUMN learner_explanation text,
  ADD COLUMN learner_outcome text,
  ADD CONSTRAINT assessment_appeal_learner_outcome CHECK (
    (learner_explanation IS NULL AND learner_outcome IS NULL) OR
    (status = 'resolved' AND learner_explanation IS NOT NULL AND learner_outcome IS NOT NULL
     AND learner_outcome IN ('approved', 'rejected', 'upheld'))
  );
