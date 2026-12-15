import { matrixReadiness } from './assessment-matrix.js';

export function builderIssues(state) {
  const errors = {};
  const validDuration = (value) =>
    value === undefined || (Number.isInteger(value) && value > 0 && value <= 2147483647);
  if (state.sections !== null) {
    if (!state.sections.length) errors.sections = 'Add at least one section.';
    state.sections.forEach((s, i) => {
      if (!validDuration(s.introduction_seconds))
        errors[`sections.${i}.introduction_seconds`] =
          `Section ${i + 1}: enter a positive whole number of seconds.`;
      if (!s.title?.trim()) errors[`sections.${i}.title`] = `Section ${i + 1}: add a title.`;
      if (!s.question_ids.length)
        errors[`sections.${i}.question_ids`] = `Section ${i + 1}: add at least one question.`;
    });
  }
  if (!state.title.trim()) errors.title = 'Add an assessment title.';
  if (
    state.threshold !== null &&
    (!Number.isFinite(state.threshold) || state.threshold < 0 || state.threshold > 100)
  )
    errors.threshold = 'Use a threshold from 0 to 100.';
  if (!state.questions.length) errors.questions = 'Add at least one question.';
  state.questions.forEach((q, i) => {
    if (!validDuration(q.duration_seconds))
      errors[`questions.${i}.duration_seconds`] =
        `Question ${i + 1}: enter a positive whole number of seconds.`;
    if (!q.prompt.trim()) errors[`questions.${i}.prompt`] = `Question ${i + 1}: add a prompt.`;
    // Rich-text length is checked after server-side HTML normalization.
    else if (q.prompt_html === undefined && q.prompt.length > 4000)
      errors[`questions.${i}.prompt`] = `Question ${i + 1}: keep the prompt within 4,000 characters.`;
    if (q.type === 'self_assessment') Object.assign(errors, matrixReadiness(q, i));
    if (q.type === 'multiple_choice') {
      if (q.choices.length < 2)
        errors[`questions.${i}.choices`] =
          `Question ${i + 1}: add at least two choices and complete every choice.`;
      q.choices.forEach((choice, j) => {
        if (!choice.text.trim())
          errors[`questions.${i}.choices.${j}.text`] =
            `Question ${i + 1}: enter text for choice ${j + 1}.`;
      });
      if (!q.choices.some((c) => c.id === state.answer_key[q.id]))
        errors[`questions.${i}.correct`] = `Question ${i + 1}: select one correct answer.`;
    }
  });
  if (state.questions.some((q) => q.type === 'open_response') && !state.criteria.length)
    errors.criteria = 'Add a rubric for open responses.';
  state.criteria.forEach((c, i) => {
    for (const field of ['category', 'label', 'guidance', 'weight'])
      if (
        !c[field] ||
        (field === 'weight' && (c.weight < 0 || c.weight > 1)) ||
        (typeof c[field] === 'string' && !c[field].trim())
      )
        errors[`criteria.${i}.${field}`] = `Criterion ${i + 1}: complete ${field}.`;
  });
  if (
    state.criteria.length &&
    Math.abs(state.criteria.reduce((n, c) => n + Number(c.weight || 0), 0) - 1) >= 0.000001
  )
    errors.criteria = 'Criterion weights must total 100%.';
  return errors;
}

export function questionStatuses(questions, errors) {
  const statuses = new Map(questions.map((q) => [q.id, 'Complete']));
  for (const key of Object.keys(errors)) {
    const [group, index, field, kind, item] = key.split('.');
    const q = questions[index];
    if (group !== 'questions' || !q || statuses.get(q.id) === 'Invalid') continue;
    const invalid =
      (field === 'prompt' && Boolean(q.prompt.trim())) ||
      field === 'duration_seconds' ||
      (field === 'matrix' && kind === 'ratings' && q.matrix?.ratings[item]?.text.trim()) ||
      !['prompt', 'choices', 'correct', 'matrix'].includes(field);
    statuses.set(q.id, invalid ? 'Invalid' : 'Incomplete');
  }
  return statuses;
}
