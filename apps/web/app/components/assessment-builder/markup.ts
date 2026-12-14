const actionGuide = (active: number) => `
<section class="panel builder-guide"><h3 class="builder-card-heading">What each action does</h3>
<ol class="builder-guide-list">
${[
  ['Save draft', 'Keeps your work. A saved draft is not published and cannot be assigned.'],
  [
    'Publish',
    'Makes this revision available for assignment. Its questions and scoring rules are frozen.',
  ],
  [
    'Assign',
    'Sends a published revision to the recipients you choose. This is done on the Assign Assessment screen.',
  ],
]
  .map(
    ([title, text], i) =>
      `<li><span class="builder-guide-number${i === active ? ' active' : ''}">${i + 1}</span><div><strong>${title}</strong><p>${text}</p></div></li>`,
  )
  .join('')}
</ol></section>`;

export const builderMarkup = `
<a class="builder-back" href="/assessments">Back to assessments</a>
<header class="builder-header"><div><p class="eyebrow">ASSESSMENT BUILDER</p><h1 id="builder-heading">Build an assessment</h1><div class="builder-save-state"><span class="builder-badge"><img src="/figma/assessment-builder/dot-neutral.svg" alt="" width="6" height="6"><span id="definition-status">Draft</span></span><p id="save-status" role="status" aria-live="polite">Loading builder…</p></div></div><div class="builder-actions"><button id="preview-assessment" type="button">Preview assessment</button><a id="assign-definition" class="button secondary" hidden>Assign assessment</a><button class="primary" id="save-definition" type="button">Save draft</button></div></header>
<nav class="builder-nav" aria-label="Assessment sections"><button type="button" data-section="details" aria-current="step">Details</button><button type="button" data-section="questions">Questions</button><button type="button" data-section="rubric">Rubric</button><button type="button" data-section="review">Review</button></nav>
<div id="builder-errors" role="alert" hidden></div>
<section id="section-details" class="builder-section builder-columns" aria-labelledby="details-heading">
<div class="builder-stack"><section class="panel"><h2 id="details-heading" class="builder-card-heading" tabindex="-1">Assessment details</h2><div class="builder-card-body"><p>A clear title helps members recognise their assessment.</p><div><label for="assessment-title">Assessment title</label><input id="assessment-title" maxlength="180" autocomplete="off" aria-describedby="title-help"><p class="builder-help" id="title-help">Required to publish. Up to 180 characters.</p></div><div><label for="assessment-threshold">Success threshold (optional, 0–100)</label><input id="assessment-threshold" type="number" min="0" max="100" step="0.001" aria-describedby="threshold-help"><p class="builder-help" id="threshold-help">Applies to the rubric score only. Multiple-choice scores are reported separately. Leave blank when no threshold has been approved.</p></div></div></section>
<section class="panel"><div class="builder-card-heading"><h3>Questions in this draft</h3><button type="button" id="go-to-questions" class="secondary">Go to Questions</button></div><ol id="draft-question-list" class="builder-draft-list"></ol></section></div>
<aside class="builder-stack" aria-label="Authoring guidance">${actionGuide(0)}<div class="notice"><strong>Details, Questions, Rubric and Review can be opened in any order.</strong><p>Moving between tabs does not save. Use Save draft to keep your work.</p></div></aside>
</section>
<section id="section-questions" class="builder-section" aria-labelledby="questions-heading" hidden>
<h2 id="questions-heading" class="builder-sr-only" tabindex="-1">Questions</h2><div class="builder-scoring-strip"><div id="scoring-counts" class="builder-badges"></div><p>Open-response questions are scored by the rubric for the whole assessment. There are no points to set per question.</p></div>
<div id="removed-question" class="notice" hidden><span id="removed-message"></span> <button type="button" id="undo-question">Undo removal</button></div>
<button type="button" class="secondary" id="outline-toggle" aria-controls="assessment-outline" aria-expanded="false">Show assessment outline</button>
<div class="builder-question-layout"><aside class="panel" id="assessment-outline" aria-labelledby="question-list-heading"><h3 id="question-list-heading">Assessment outline</h3><p id="question-count"></p><nav id="question-list" aria-label="Assessment outline"></nav></aside><div class="builder-stack"><div class="panel" id="assessment-section-manager"></div><div class="panel" id="question-card"></div><section class="panel" id="question-scoring"></section></div></div>
</section>
<section id="section-rubric" class="builder-section builder-columns" aria-labelledby="rubric-heading" hidden>
<div class="builder-stack"><div class="builder-section-heading"><div><h2 id="rubric-heading" tabindex="-1">Rubric criteria</h2><p id="weight-total" role="status" class="builder-badge"></p></div><div><button type="button" id="equal-weights" class="secondary">Distribute equally</button><button type="button" id="add-criterion" class="secondary">Add criterion</button></div></div><div id="criterion-cards" class="builder-stack"></div></div>
<aside class="builder-stack" aria-label="Rubric guidance"><section class="panel"><h3 class="builder-card-heading">Rubric rules</h3><div class="builder-card-body"><p>Open-response questions need a rubric. Multiple-choice-only assessments do not.</p><p>Each criterion needs a category, a name, scoring guidance and a weight above zero.</p><p>Weights must total 100%. Up to 30 criteria.</p><p>The success threshold applies to the rubric score only. If evidence is missing, the rubric score is unavailable.</p></div></section><section class="panel"><h3 class="builder-card-heading">Which questions use the rubric</h3><div class="builder-card-body" id="rubric-question-list"></div></section></aside>
</section>
<section id="section-review" class="builder-section builder-review-grid" aria-labelledby="review-heading" hidden>
<h2 id="review-heading" class="builder-sr-only" tabindex="-1">Review assessment</h2>
<section class="panel builder-readiness"><div class="builder-card-heading"><h3>Readiness checklist</h3><span id="readiness-status" class="builder-badge"></span></div><div id="readiness-list"></div></section>
<section class="panel builder-publish"><h3 class="builder-card-heading">Publish this revision</h3><div class="builder-card-body"><div><p class="builder-help">Revision to publish</p><p id="publish-revision"></p></div><div><p class="builder-help">Contents</p><p id="publish-contents"></p></div><button type="button" id="publish-definition" class="primary">Publish assessment</button><p id="publish-help">Save the latest changes before publishing.</p></div></section>
<section class="panel builder-preview" aria-labelledby="preview-heading"><h3 id="preview-heading" class="builder-card-heading">Learner preview</h3><div class="builder-card-body"><p>Answer keys and the author rubric are excluded from this preview. It is a preview, not a submitted attempt.</p><div id="learner-preview"></div></div></section>
<div class="builder-review-guide">${actionGuide(1)}</div>
<section class="panel builder-rubric-summary"><div class="builder-card-heading"><h3>Author rubric summary</h3><span class="builder-badge">Authors only</span></div><div id="rubric-summary" class="builder-card-body"></div></section>
</section>
<div id="builder-mobile-actions"></div>
<details class="builder-provenance"><summary>Revision and source details</summary><div id="definition-provenance"></div></details>
<input type="hidden" id="builder-csrf">`;
