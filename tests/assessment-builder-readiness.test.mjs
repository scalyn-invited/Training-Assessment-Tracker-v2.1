import assert from 'node:assert/strict';
import test from 'node:test';
import {
  builderIssues,
  questionStatuses,
} from '../apps/web/app/components/assessment-builder/readiness.js';

const open = { id: 'open', type: 'open_response', prompt: 'Explain.' };
const multiple = {
  id: 'mc',
  type: 'multiple_choice',
  prompt: 'Choose.',
  choices: [
    { id: 'a', text: 'First' },
    { id: 'b', text: 'Second' },
  ],
};
const matrix = {
  id: 'self',
  type: 'self_assessment',
  prompt: 'Reflect.',
  matrix: {
    areas: [{ id: 'area', text: 'Practice' }],
    ratings: [
      { id: 'high', text: 'Often' },
      { id: 'low', text: 'Rarely' },
    ],
  },
};
function valid() {
  return structuredClone({
    title: 'Practice',
    threshold: null,
    sections: null,
    questions: [open, multiple, matrix],
    answer_key: { mc: 'a' },
    criteria: [
      {
        id: 'c',
        category: 'Practice',
        label: 'Explain',
        guidance: 'Check the response.',
        weight: 1,
      },
    ],
  });
}
test('all supported question types can be complete in a sectionless assessment', () => {
  const draft = valid();
  assert.deepEqual(builderIssues(draft), {});
  assert.deepEqual(
    [...questionStatuses(draft.questions, {}).values()],
    ['Complete', 'Complete', 'Complete'],
  );
});
test('empty drafts and optional sections follow distinct existing requirements', () => {
  const draft = { ...valid(), title: '', questions: [], criteria: [], sections: [] };
  assert.deepEqual(Object.keys(builderIssues(draft)).sort(), ['questions', 'sections', 'title']);
  draft.sections.push({ title: ' ', question_ids: [], introduction_seconds: 0 });
  assert.deepEqual(Object.keys(builderIssues(draft)).sort(), [
    'questions',
    'sections.0.introduction_seconds',
    'sections.0.question_ids',
    'sections.0.title',
    'title',
  ]);
});
test('open-response rubric readiness is separate from question completion', () => {
  const draft = valid();
  draft.criteria = [];
  assert.deepEqual(Object.keys(builderIssues(draft)), ['criteria']);
  draft.questions.shift();
  assert.deepEqual(builderIssues(draft), {});
});
test('multiple-choice tracks missing options, blank individual answers and stale keys', () => {
  const draft = valid();
  draft.questions[1].choices = [{ id: 'blank', text: ' ' }];
  const errors = builderIssues(draft);
  assert.deepEqual(Object.keys(errors).sort(), [
    'questions.1.choices',
    'questions.1.choices.0.text',
    'questions.1.correct',
  ]);
  assert.equal(questionStatuses(draft.questions, errors).get('mc'), 'Incomplete');
});
test('matrix distinguishes missing content and duplicate nonblank rating headings', () => {
  const draft = valid(),
    q = draft.questions[2];
  q.matrix.areas = [];
  q.matrix.ratings = [];
  assert.deepEqual(Object.keys(builderIssues(draft)).sort(), [
    'questions.2.matrix.areas',
    'questions.2.matrix.ratings',
  ]);
  q.matrix.areas = [{ id: 'area', text: ' ' }];
  q.matrix.ratings = [
    { id: 'a', text: 'Often' },
    { id: 'b', text: ' often ' },
    { id: 'c', text: '' },
  ];
  const errors = builderIssues(draft);
  assert.deepEqual(Object.keys(errors), [
    'questions.2.matrix.areas.0.text',
    'questions.2.matrix.ratings.1.text',
    'questions.2.matrix.ratings.2.text',
  ]);
  assert.equal(questionStatuses(draft.questions, errors).get('self'), 'Invalid');
  q.matrix.ratings[1].text = 'Rarely';
  assert.equal(questionStatuses(draft.questions, builderIssues(draft)).get('self'), 'Incomplete');
});
test('plain-text proposal length uses the same limit as the draft schema', () => {
  const draft = valid();
  draft.questions[0].prompt = '😀'.repeat(2001);
  assert.equal(questionStatuses(draft.questions, builderIssues(draft)).get('open'), 'Invalid');
  draft.questions[0].prompt = '😀'.repeat(2000);
  assert.deepEqual(builderIssues(draft), {});
});
test('invalid durations take precedence over missing prompt and clear after correction', () => {
  const draft = valid(),
    q = draft.questions[0];
  q.prompt = '';
  for (const duration of [0, -2, 1.5, 2147483648]) {
    q.duration_seconds = duration;
    assert.equal(questionStatuses(draft.questions, builderIssues(draft)).get('open'), 'Invalid');
  }
  q.duration_seconds = 2147483647;
  assert.equal(questionStatuses(draft.questions, builderIssues(draft)).get('open'), 'Incomplete');
  q.prompt = 'Explain.';
  assert.deepEqual(builderIssues(draft), {});
});
test('threshold, criterion text and percentage boundaries match existing scoring checks', () => {
  const draft = valid();
  for (const threshold of [0, 100, null]) {
    draft.threshold = threshold;
    assert.deepEqual(builderIssues(draft), {});
  }
  draft.threshold = 101;
  draft.criteria[0] = { category: '', label: ' ', guidance: '', weight: 0 };
  assert.deepEqual(Object.keys(builderIssues(draft)).sort(), [
    'criteria',
    'criteria.0.category',
    'criteria.0.guidance',
    'criteria.0.label',
    'criteria.0.weight',
    'threshold',
  ]);
  for (const weight of [-0.1, 1.1, null]) {
    draft.criteria[0].weight = weight;
    assert.ok(builderIssues(draft)['criteria.0.weight']);
  }
});
