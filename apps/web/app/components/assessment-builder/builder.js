import { MAX_ASSESSMENT_QUESTIONS } from '../../../../../packages/contracts/src/assessment-limits';
import {icon,workspaceControls} from './workspace.js';
import { styleBuilderElement, styleBuilderRoot } from './presentation';
import { mountJsonProposalImport } from './proposal-preview.js';
import { mountTopicGeneration } from './topic-generation.js';
import { mountProposalDialogs } from './proposal-dialogs';
import { mountSectionDialog } from './section-dialog';
import { openLearnerPreview } from './learner-preview';
import { Editor } from '@tiptap/core';
import { mountPromptEditor, renderPromptPreview, promptExtensions } from '../rich-text-editor/editor.js';
import { registerWorkGuard } from '../work-guard';
import { questionReference } from '../question-reference';
import { builderIssues, questionStatuses } from './readiness.js';
import { defaultMatrix, matrixPreview } from './assessment-matrix.js';

export function mountAssessmentBuilder(root, initial) {
const lifetime = new AbortController();
styleBuilderRoot(root);

const $ = id => root.querySelector('#'+CSS.escape(id));
const uuid = () => crypto.randomUUID();
const clone = value => JSON.parse(JSON.stringify(value));
const state = structuredClone(initial);
const generationAvailable = state.generationAvailable === true;
delete state.generationAvailable;

state.answer_key ||= {};
const blankChoices = () => [{ id: uuid(), text: '' }, { id: uuid(), text: '' }];
const newQuestion = type => ({ id: uuid(), type, prompt: '', choices: type === 'multiple_choice' ? blankChoices() : [] });
if (!state.id && !state.questions.length) state.questions.push(newQuestion('open_response'));
state.sections ??= null;
let selectedSection = state.sections?.[0]?.id;
const removedSections = [];
syncOrder();
selectedSection = state.sections?.find(s => s.question_ids.includes(state.questions[0]?.id))?.id ?? selectedSection;
state.questions.forEach(q => { q.type ||= 'open_response'; q.choices ||= []; });
let selected = state.questions[0]?.id, dirty = !state.id, saving = false, generation = 0, retryPayload = null;
let serverErrors = {}, removed = [], uploadPending = false;
// Keep upload/retry state with its question, not a disposable editor render.
let publicationMessage = '', rejectedFields;
let checkedGeneration, checkedServer, checkedErrors;
const savedQuestions = new Set(state.id ? state.questions.map(q => q.id) : []);
const reviewedQuestions = new Set(savedQuestions);
const imageUploads = new Map();
let matrixRemoved = [];
let publication = null, conflict = false;
const csrf = $('builder-csrf').value;
const status = message => $('save-status').textContent = message;
const el = (tag, text, attrs = {}) => {
    const node = document.createElement(tag);
    if (text !== null) node.textContent = text;
    Object.entries(attrs).forEach(([key, value]) => node.setAttribute(key, value));
    styleBuilderElement(node);
    return node;
};
function button(text, action, attrs = {}) {
    const node = el('button', text, { type: 'button', class: 'secondary', ...attrs });
    if (action) node.addEventListener('click', action);
    return node;
}
function changed() {
    publicationMessage = ''; dirty = true; generation++;
    serverErrors = rejectedFields ? mapSaveErrors(rejectedFields.errors, rejectedFields.payload) : {};
    if (rejectedFields) {
        const list = $('builder-errors').querySelector('ul');
        if (list) list.replaceWith(errorList(serverErrors));
        if (!Object.keys(serverErrors).length) { rejectedFields = undefined; $('builder-errors').hidden = true; }
    }
    status('Unsaved changes');
    $('save-definition').textContent = 'Save draft';
    updatePublish();
    updateOutlineStatus();
    updateCardErrors();
    updateSectionErrors();
    refreshFieldMessage();
}
function field(parent, label, value, change, id, type = 'text') {
    const input = el(type === 'textarea' ? 'textarea' : 'input', null, { id });
    if (type !== 'textarea') input.type = type;
    input.value = value ?? '';
    input.addEventListener('input', () => { change(input.value); changed(); });
    parent.append(el('label', label, { for: id }), input);
    return input;
}
function durationField(host, label, object, key) {
    const input = field(host, label, object[key] ?? 60, value => object[key] = Number(value), key, 'number');
    input.min = '1';
    input.step = '1';
}
function move(items, index, delta) {
    const target = index + delta;
    if (target < 0 || target >= items.length) return;
    [items[index], items[target]] = [items[target], items[index]];
    changed();
}
function section(name, focus = true) {
    root.dataset.activeSection = name;
    root.querySelectorAll('[data-section]').forEach(b => {
        if (b.dataset.section === name) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
    });
    clearFieldMessage();
    root.querySelectorAll('.builder-section').forEach(s => s.hidden = s.id !== 'section-' + name);

    if (name === 'review') renderReview();
    renderAuthoringSummary();
    if (focus) $(name + '-heading').focus();
}
root.querySelectorAll('[data-section]').forEach(b => b.addEventListener('click', () => section(b.dataset.section)));
$('go-to-questions').addEventListener('click', () => section('questions'));
const mobileLayout = matchMedia('(max-width: 800px)');
const headerActions = root.querySelector('.builder-header .builder-actions');
function placeSaveAction() {
    (mobileLayout.matches ? $('builder-mobile-actions') : headerActions).append($('preview-assessment'), $('save-definition'));
}
mobileLayout.addEventListener('change', placeSaveAction);
placeSaveAction();
$('assessment-title').value = state.title;
$('assessment-title').addEventListener('input', e => { state.title = e.target.value; changed(); });
$('assessment-threshold').value = state.threshold ?? '';
$('assessment-threshold').addEventListener('input', e => { state.threshold = e.target.value === '' ? null : Number(e.target.value); changed(); });

function activeSection() { return state.sections?.find(s => s.id === selectedSection); }
function syncOrder() {
    if (state.sections === null) return;
    const questions = new Map(state.questions.map(q => [q.id, q]));
    state.questions = state.sections.flatMap(s => s.question_ids.map(id => questions.get(id))).filter(Boolean);
}
const {utility,hint,menu,hide} = workspaceControls(root,lifetime.signal,el,button);
const editors = new Map(), expanded = new Set(), collapsed = new Set();
let view, editingSection;
const fieldId = (id,key) => 'q-' + id + '-' + key;
const questionField = (id,key) => $(fieldId(id,key));
const toggle = $('outline-toggle');
function showOutline(open) {
    toggle.setAttribute('aria-expanded', String(open));
    toggle.textContent = open ? 'Hide sections' : 'Show sections';
}
toggle.onclick = () => showOutline(toggle.getAttribute('aria-expanded') !== 'true');
$('assessment-outline').onkeydown = event => {
    if (event.key === 'Escape' && mobileLayout.matches) { showOutline(false); toggle.focus(); }
};
function selectQuestion(id) {
    selected = id; selectedSection = owner(id)?.id;
    if (view) view = selectedSection;
    expanded.add(id); collapsed.delete(selectedSection); showOutline(false);
    renderList(); renderSections();
    const type = questionField(id,'question-type');
    type.scrollIntoView({block:'center'}); type.focus({preventScroll:true});
}
function selectAssessmentSection(id, edit = true) {
    view = selectedSection = id; selected = undefined; editingSection = edit && id; showOutline(false);
    renderList(); renderSections();
    ($(edit ? 'section-title' : 'workspace-title') || $('workspace-title')).focus();
}
function renderSections() {
    const host = $('assessment-section-manager'); host.replaceChildren();
    const current = activeSection();
    host.hidden = !current || editingSection !== current.id || view !== current.id;
    if (host.hidden) return;
    host.append(el('h3', 'Section ' + (state.sections.indexOf(current) + 1)), el('p', current.question_ids.length + (current.question_ids.length === 1 ? ' question' : ' questions')));
    const title = field(host, 'Section title (required for publication)', current.title, value => {
        current.title = value;
        $('workspace-title').textContent = value || 'Untitled section';
        const nav = $('question-list').querySelector('[aria-pressed=true]');
        nav.firstChild.textContent = value || 'Untitled section';
        nav.setAttribute('aria-label',(state.sections.indexOf(current)+1)+'. '+nav.firstChild.textContent);
        $('workspace-groups').firstChild.setAttribute('aria-label',nav.getAttribute('aria-label'));
    }, 'section-title'); title.maxLength = 180;
    durationField(host, 'Introduction duration (seconds)', current, 'introduction_seconds');
    field(host, 'Learner instructions (optional)', current.instructions, value => current.instructions = value, 'section-instructions', 'textarea').maxLength = 4000;
    const actions = el('div', null, { class: 'builder-actions' });
    for (const [label, delta] of [['Move section up', -1], ['Move section down', 1]]) {
        const index = state.sections.indexOf(current);
        const b = button(label, () => { relocate('section', current.id, 'section', state.sections[index + delta].id, delta > 0); $('section-title').focus(); });
        b.disabled = index + delta < 0 || index + delta >= state.sections.length; actions.append(b);
    }
    const removal = el('details', null); removal.append(el('summary', 'Remove section'), el('p', `This section contains ${current.question_ids.length} questions. Move them to another section, or remove them with the section. Undo is available until saving.`));
    const destinations = state.sections.filter(s => s.id !== current.id);
    const destination = el('select', null, { id: 'remove-section-destination' });
    destinations.forEach(s => destination.append(el('option', s.title || 'Untitled section', { value: s.id })));
    if (destinations.length && current.question_ids.length) {
        removal.append(el('label', 'Move questions to', { for: destination.id }), destination, button('Move questions and remove section', () => removeSection(current, destination.value)));
    } else if (current.question_ids.length) removal.append(el('p', 'Create another section first to move these questions.'));
    removal.append(button(current.question_ids.length ? 'Remove section and questions' : 'Remove empty section', () => {
        if (current.question_ids.length && !confirm(`Remove this section and its ${current.question_ids.length} questions? You can undo before saving.`)) return;
        removeSection(current);
    }), button('Cancel removal', () => { removal.open = false; removal.querySelector('summary').focus(); })); actions.append(removal); host.append(actions);
    host.append(el('div', null, { id: 'section-field-errors' }));
    updateSectionErrors();
}
function updateSectionErrors() {
    const host = $('section-field-errors'); if (!host) return;
    const index = state.sections.indexOf(activeSection());
    const messages = Object.entries(readiness()).filter(([key]) => key.startsWith(`sections.${index}.`));
    host.replaceChildren(errorList(Object.fromEntries(messages))); host.hidden = !messages.length;
}
function removeSection(current, destination) {
    removedSections.push(clone({ section: current, index: state.sections.indexOf(current), questions: state.questions.filter(q => current.question_ids.includes(q.id)), keys: state.answer_key }));
    if (destination) state.sections.find(s => s.id === destination).question_ids.push(...current.question_ids);
    else { current.question_ids.forEach(id => delete state.answer_key[id]); state.questions = state.questions.filter(q => !current.question_ids.includes(q.id)); }
    state.sections = state.sections.filter(s => s.id !== current.id); syncOrder(); changed(); selectAssessmentSection(destination || state.sections[0]?.id);
    if (!activeSection()) {
        showOutline(true);
        $('workspace-toolbar').querySelector('[data-add-question]').focus();
    }
    status('Section removed. Undo is available until saving.');
}
function questionType(q) {
    return q.type === 'multiple_choice' ? 'Multiple choice' : q.type === 'self_assessment' ? 'Self assessment' : 'Open response';
}
function scoringBadge(q) {
    const tone = q.type === 'multiple_choice' ? 'success' : q.type === 'open_response' ? 'info' : 'neutral';
    const badge = el('span', null, { class: `builder-badge builder-tone-${tone}` });
    badge.append(el('img', null, { src: `/figma/assessment-builder/dot-${tone}.svg`, alt: '', width: '6', height: '6' }), document.createTextNode(q.type === 'multiple_choice' ? 'Automatic score' : q.type === 'open_response' ? 'Rubric' : 'Not graded'));
    return badge;
}
function renderAuthoringSummary() {
    const draft = $('draft-question-list'), rubric = $('rubric-question-list');
    draft.replaceChildren(); rubric.replaceChildren();
    state.questions.forEach((q, i) => {
        const row = el('li', null);
        row.append(el('span', String(i + 1)), el('span', q.prompt.trim() || 'Untitled question'), el('span', questionType(q), { class: 'builder-badge' })); draft.append(row);
        const item = el('div', null);
        item.append(el('strong', `Q${i + 1} · ${questionType(q)}`), el('p', q.type === 'open_response' ? 'Scored by the rubric.' : q.type === 'multiple_choice' ? 'Automatic score. Not in the rubric.' : 'Not graded. Not in the rubric.'));
        rubric.append(item);
    });
    if (!state.questions.length) {
        draft.append(el('li', 'No questions yet. Open Questions to add one.'));
        rubric.append(el('p', 'No questions yet. Add questions to see how they are scored.'));
    }
    $('scoring-counts').replaceChildren(...[['multiple_choice', 'automatic', 'success'], ['open_response', 'rubric', 'info'], ['self_assessment', 'not graded', 'neutral']].map(([type, label, tone]) => el('span', `${state.questions.filter(q => q.type === type).length} ${label}`, { class: `builder-badge builder-tone-${tone}` })));
}
function renderScoring(q, host) { host.replaceChildren(); host.hidden = !q;
    if (!q) return;
    const heading = el('div', null, { class: 'builder-card-heading' });
    heading.append(el('h3', 'How this question is scored'), scoringBadge(q));
    const body = el('dl', null, { class: 'builder-card-body builder-scoring-rules' });
    const rules = q.type === 'multiple_choice' ? [
        ['Scoring', 'The answer is checked against the correct choice. Multiple-choice score is separate from the rubric score.'],
        ['Unanswered', 'An unanswered question scores zero.'],
        ['Weight', 'Equal weight across multiple-choice questions. There is no points setting.'],
        ['Rubric', 'Not used for this question.'],
    ] : q.type === 'open_response' ? [
        ['Scoring', 'Scored using the rubric for the whole assessment. There are no per-question points.'],
        ['Evidence', 'Missing evidence leaves the rubric score unavailable.'],
        ['Threshold', 'The optional success threshold applies to the rubric score only.'],
    ] : [['Scoring', 'Self assessment is not graded.'], ['Rubric', 'Not included in the rubric or the multiple-choice score.']];
    rules.forEach(([label, text]) => body.append(el('dt', label), el('dd', text)));
    host.append(heading, body);
}
function copyQuestion(q) {
    const copy = clone(q), oldKey = state.answer_key[q.id]; copy.id = uuid();
    copy.choices.forEach(c => { const original = c.id; c.id = uuid(); if (original === oldKey) state.answer_key[copy.id] = c.id; });
    if (copy.matrix) for (const kind of ['areas', 'ratings']) copy.matrix[kind].forEach(item => item.id = uuid());
    return copy;
}
function owner(id) { return state.sections?.find(s => s.question_ids.includes(id)); }
function duplicateQuestion(q) {
    if (state.questions.length >= MAX_ASSESSMENT_QUESTIONS) return;
    const copy = copyQuestion(q), group = owner(q.id);
    state.questions.splice(state.questions.indexOf(q) + 1, 0, copy);
    group?.question_ids.splice(group.question_ids.indexOf(q.id) + 1, 0, copy.id);
    changed(); selectQuestion(copy.id);
}
function duplicateSection(group) {
    if (state.sections.length >= 30 || state.questions.length + group.question_ids.length > MAX_ASSESSMENT_QUESTIONS) return;
    const copies = group.question_ids.map(id => copyQuestion(state.questions.find(q => q.id === id)));
    const copy = {...clone(group), id: uuid(), question_ids: copies.map(q => q.id)};
    state.questions.push(...copies);
    state.sections.splice(state.sections.indexOf(group) + 1, 0, copy);
    syncOrder(); changed(); selectAssessmentSection(copy.id);
}
function updateRemovalNotice() {
    $('removed-question').hidden = !removed.length;
    $('removed-message').textContent = removed.length + ' question(s) removed. Undo is available until you save.';
}
function removeQuestion(q) {
    const index = state.questions.indexOf(q), group = owner(q.id);
    selectedSection = group?.id;
    const localIndex = group ? group.question_ids.indexOf(q.id) : index;
    removed.push({ question: clone(q), key: state.answer_key[q.id], index, sectionId: selectedSection, localIndex });
    activeSection()?.question_ids.splice(localIndex, 1); state.questions.splice(index, 1); delete state.answer_key[q.id]; selected = state.sections !== null ? activeSection()?.question_ids[Math.min(localIndex, activeSection().question_ids.length - 1)] : state.questions[Math.min(index, state.questions.length - 1)]?.id;
    updateRemovalNotice();
    changed(); renderList(); renderSections(); $('undo-question').focus();
}
function relocate(kind, id, targetKind, targetId, after) {
    const sectionMove = kind === 'section';
    if (sectionMove && targetKind !== 'section' || id === targetId && kind === targetKind) return false;
    const group = targetKind === 'section' ? state.sections?.find(s => s.id === targetId) : owner(targetId);
    const source = sectionMove ? state.sections : owner(id)?.question_ids ?? state.questions;
    const dest = sectionMove ? state.sections : group?.question_ids ?? state.questions;
    const indexOf = (items, key) => items?.findIndex(item => (item.id ?? item) === key) ?? -1;
    const from = indexOf(source, id);
    const append = !sectionMove && targetKind === 'section';
    let to = append && group ? dest.length : indexOf(dest, targetId);
    if (from < 0 || to < 0) return false;
    if (!append && after) to++;
    if (source === dest && from < to) to--;
    if (source === dest && from === to) return false;
    dest.splice(to, 0, source.splice(from, 1)[0]);
    syncOrder();
    if (!sectionMove) collapsed.delete(group?.id);
    if (view && !sectionMove) view = group?.id;
    selectedSection = view || owner(selected)?.id;
    changed(); renderList(); renderSections();
    $('actions-' + kind + '-' + id)?.focus();
    status((sectionMove ? 'Section' : 'Question') + ' moved. Unsaved changes.');
    return true;
}
let dragging, indicator;
function clearDrag() {
    indicator?.removeAttribute('data-insert'); indicator = undefined; dragging = undefined;
}
function preview(section) {
    const sections = section ? [section] : state.sections;
    const questions = section ? state.questions.filter(q => section.question_ids.includes(q.id)) : state.questions;
    const trigger = section ? document.activeElement : $('preview-assessment');
    openLearnerPreview(root, {
        title: state.title || 'Untitled assessment',
        references: state.questions.map(({id}) => ({id})),
        warnings: Object.entries(builderIssues({...state, questions, sections})).filter(([key]) => /^(questions|sections|title)/.test(key) && !key.endsWith('.correct')).map(([, message]) => message),
        sections: clone(sections),
        questions: questions.map(q => {
            const copy = clone(q);
            if (copy.prompt_html) {
                const host = document.createElement('div');
                renderPromptPreview(host, copy.prompt_html);
                copy.prompt_html = host.innerHTML;
            }
            return copy;
        }),
        scope: section ? 'Section preview - ' + (section.title || 'Untitled section') : 'Assessment preview',
    }, trigger, lifetime.signal);
}
$('preview-assessment').onclick = () => preview();
function rowControls(row, kind, id, label, entries, groupHeader = false) {
    const trigger = utility('more', kind === 'section' ? 'Section actions' : 'Question actions', null, {
        id: (groupHeader ? 'group-' : '') + 'actions-' + kind + '-' + id,
        'aria-label': label + (groupHeader ? ' group actions' : ' actions')
    });
    const panel = menu(trigger, entries);
    const handle = utility('drag', 'Reorder ' + kind, () => trigger.click(), {
        draggable: 'true',
        'aria-label': 'Reorder ' + label
    });
    if (kind === 'section')
        handle.replaceChildren(String(state.sections.findIndex((s) => s.id === id) + 1).padStart(2, '0'));
    handle.ondragstart = (event) => {
        clearDrag();
        dragging = { kind, id };
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('application/x-assessment-outline', kind);
    };
    handle.ondragend = clearDrag;
    row.ondragenter = row.ondragover = (event) => {
        event.stopPropagation();
        indicator?.removeAttribute('data-insert');
        indicator = undefined;
        if (
            !dragging ||
            (dragging.kind === 'section' && kind !== 'section') ||
            (dragging.kind === kind && dragging.id === id)
        )
            return;
        event.preventDefault();
        const box = row.getBoundingClientRect();
        row.dataset.insert =
            dragging.kind !== kind ? 'inside' : event.clientY >= box.top + box.height / 2 ? 'after' : 'before';
        indicator = row;
    };
    row.ondragleave = (event) => {
        if (!row.contains(event.relatedTarget)) row.removeAttribute('data-insert');
    };
    row.ondrop = (event) => {
        event.stopPropagation();
        if (!dragging || !row.dataset.insert) return;
        event.preventDefault();
        relocate(dragging.kind, dragging.id, kind, id, row.dataset.insert === 'after');
        clearDrag();
    };

    if (!groupHeader) row.prepend(handle);
    row.append(trigger, panel);
}
function questionCount(n) {
    return n + (n === 1 ? ' question' : ' questions');
}
function renderList() {
    hide();
    for (const editor of editors.values()) editor.destroy();
    editors.clear();
    const host = $('question-list'),
        workspace = $('workspace-groups'),
        toolbar = $('workspace-toolbar');
    host.replaceChildren();
    workspace.replaceChildren();
    toolbar.replaceChildren();
    const groups = state.sections || [];
    const scope = groups.find((group) => group.id === view);
    view = scope?.id;
    const ids = scope ? scope.question_ids : state.questions.map((q) => q.id);
    function addButton(group, global = false) {
        function create(target) {
            if (!target) state.sections = null;
            const q = newQuestion('multiple_choice');
            state.questions.push(q);
            target?.question_ids.push(q.id);
            syncOrder();
            changed();
            selectQuestion(q.id);
        }
        const add = button('Add question', groups.length ? null : () => create(), {
            class: global ? 'primary' : 'secondary',
            'data-add-question': ''
        });
        add.prepend(icon('add'));
        add.disabled = state.questions.length >= MAX_ASSESSMENT_QUESTIONS;
        if (group && !global) add.id = 'add-question-' + group.id;
        if (!group && !groups.length) return [add];
        const methods = (target) => [
            ['Create manually', () => create(target), false, 'add'],
            ...(generationAvailable
                ? [
                      [
                          'Generate with AI (synthetic demo)',
                          () => generationDestination.open(target.id, add, topicGeneration.work())
                      ]
                  ]
                : []),
            ['Import from JSON', () => importDestination.open(target.id, add, proposalImport.work())]
        ];
        const entries = group
            ? methods(group)
            : groups.map((target, i) => [
                  i + 1 + '. ' + (target.title || 'Untitled section'),
                  null,
                  false,
                  null,
                  () => methods(target)
              ]);
        return [add, menu(add, entries)];
    }
    const all = button(
        'All questions',
        () => {
            view = undefined;
            selected = undefined;
            selectedSection = undefined;
            showOutline(false);
            renderList();
            renderSections();
            $('workspace-title').focus();
        },
        { 'aria-pressed': String(!scope), class: 'workspace-all' }
    );
    all.prepend(icon('list'));
    all.append(el('span', String(state.questions.length)));
    host.append(all);
    const heading = el('div', null);
    heading.append(
        el('h3', scope ? scope.title || 'Untitled section' : 'All questions', {
            id: 'workspace-title',
            tabindex: '-1'
        }),
        el(
            'small',
            (scope ? '' : groups.length + (groups.length === 1 ? ' section · ' : ' sections · ')) +
                questionCount(ids.length) +
                ' · ' +
                state.questions.length +
                ' of ' + MAX_ASSESSMENT_QUESTIONS + ' used',
            { id: 'question-count' }
        )
    );
    const tools = el('div', null, { class: 'workspace-tools' });
    function bulk(open) {
        for (const id of ids) {
            if (open) expanded.add(id);
            else expanded.delete(id);
            collapsed.delete(owner(id)?.id);
        }
        renderList();
        $('workspace-title').focus();
    }
    const expand = utility('unfold', 'Expand all questions', () => bulk(true));
    const fold = utility('fold', 'Collapse all questions', () => bulk(false));
    function updateTools() {
        expand.disabled = ids.every((id) => expanded.has(id) && (scope || !collapsed.has(owner(id)?.id)));
        fold.disabled = !ids.some((id) => expanded.has(id));
    }
    updateTools();
    tools.append(expand, fold, ...addButton(scope || (groups.length === 1 ? groups[0] : undefined), true));
    toolbar.append(heading, tools);
    function questionRows(items) {
        const list = el('ol', null, { class: 'workspace-list' });
        for (const [n, id] of items.entries()) {
            const i = state.questions.findIndex((q) => q.id === id),
                q = state.questions[i];
            let open = expanded.has(id);
            const card = el('li', null, { class: 'panel workspace-card', 'data-card': id });
            const row = el('div', null, { class: 'workspace-row' });
            const summary = hint(
                button(
                    '',
                    () => {
                        open = !open;
                        if (open) {
                            expanded.add(id);
                            card.append(el('div', null, { id: 'editor-' + id, class: 'question-body' }));
                            renderQuestion(q);
                        } else {
                            expanded.delete(id);
                            editors.get(id)?.destroy();
                            editors.delete(id);
                            $('editor-' + id).remove();
                        }
                        summary.setAttribute('aria-expanded', String(open));
                        summary.dataset.tip = open ? 'Collapse question' : 'Expand question';
                        summary.lastChild.replaceWith(icon(open ? 'collapse' : 'expand'));
                        updateTools();
                    },
                    { id: 'summary-' + id, class: 'workspace-summary', 'aria-expanded': String(open) }
                ),
                open ? 'Collapse question' : 'Expand question'
            );
            const meta = el(
                'small',
                'Question ' + (i + 1) + ' · ' + questionType(q) + (savedQuestions.has(id) ? '' : ' · New') + ' · '
            );
            meta.append(el('span', '', { 'data-question-status': id }));
            summary.append(
                meta,
                el('span', q.prompt.trim() || 'Untitled question', { 'data-question-title': id }),
                icon(open ? 'collapse' : 'expand')
            );
            row.append(summary);
            const entries = [
                ['Duplicate question', () => duplicateQuestion(q), state.questions.length >= MAX_ASSESSMENT_QUESTIONS, 'copy'],
                ['Move up', () => relocate('question', id, 'question', items[n - 1], false), n === 0, 'up'],
                [
                    'Move down',
                    () => relocate('question', id, 'question', items[n + 1], true),
                    n === items.length - 1,
                    'down'
                ]
            ];
            if (groups.length > 1)
                entries.push([
                    'Move to section',
                    null,
                    false,
                    'move',
                    () =>
                        groups
                            .filter((group) => !group.question_ids.includes(id))
                            .map((group) => [
                                'Move to ' +
                                    (group.title || 'Untitled section') +
                                    ' (section ' +
                                    (groups.indexOf(group) + 1) +
                                    ')',
                                () => relocate('question', id, 'section', group.id, true)
                            ])
                ]);
            entries.push(['Delete question', () => removeQuestion(q), false, 'delete']);
            rowControls(row, 'question', id, 'Question ' + (i + 1), entries);
            card.append(row);
            if (open) card.append(el('div', null, { id: 'editor-' + id, class: 'question-body' }));
            list.append(card);
        }
        return list;
    }
    if (!groups.length) {
        workspace.append(
            el('p', 'No sections yet. Add a section to group existing questions, or keep a single list.'),
            questionRows(ids)
        );
    }
    for (const [index, group] of groups.entries()) {
        const name = index + 1 + '. ' + (group.title || 'Untitled section');
        const entries = [
            ['Edit section', () => {
                const opener = document.activeElement.id;
                sectionDialog.open(group, values => {
                    Object.assign(group, values);
                    editingSection = undefined;
                    changed(); renderList(); renderSections();
                    $(opener)?.focus({preventScroll:true});
                });
            }, false, 'edit'],
            ['Preview section', () => preview(group), false, 'preview'],
            [
                'Add question',
                () => {
                    if (view && view !== group.id) view = group.id;
                    collapsed.delete(group.id);
                    showOutline(false);
                    renderList();
                    const add = $('add-question-' + group.id);
                    add.scrollIntoView({ block: 'center' });
                    add.click();
                },
                state.questions.length >= MAX_ASSESSMENT_QUESTIONS,
                'add'
            ],
            [
                'Duplicate section',
                () => duplicateSection(group),
                groups.length >= 30 || state.questions.length + group.question_ids.length > MAX_ASSESSMENT_QUESTIONS,
                'copy'
            ],
            [
                'Move up',
                () => relocate('section', group.id, 'section', groups[index - 1].id, false),
                index === 0,
                'up'
            ],
            [
                'Move down',
                () => relocate('section', group.id, 'section', groups[index + 1].id, true),
                index === groups.length - 1,
                'down'
            ],
            [
                'Delete section',
                () => {
                    selectAssessmentSection(group.id);
                    const removal = $('assessment-section-manager').querySelector('details');
                    removal.open = true;
                    removal.querySelector('summary').focus();
                },
                false,
                'delete'
            ]
        ];
        const nav = el('div', null, { class: 'workspace-row' });
        const select = button(group.title || 'Untitled section', () => selectAssessmentSection(group.id, false), {
            'aria-pressed': String(view === group.id),
            'aria-label': name
        });
        select.append(
            el('small', questionCount(group.question_ids.length)),
            el('small', '', { 'data-section-status': group.id })
        );
        nav.append(select);
        rowControls(nav, 'section', group.id, 'Section ' + (index + 1), entries);
        host.append(nav);
        if (scope && scope !== group) continue;
        const block = el('div', null, { class: 'workspace-group', role: 'group', 'aria-label': name });
        const closed = !scope && collapsed.has(group.id);
        if (!scope) {
            const header = el('div', null, { class: 'workspace-row workspace-group-header' });
            const toggleGroup = button(
                '',
                () => {
                    if (closed) collapsed.delete(group.id);
                    else collapsed.add(group.id);
                    renderList();
                    $('expand-' + group.id).focus({ preventScroll: true });
                },
                { id: 'expand-' + group.id, 'aria-expanded': String(!closed) }
            );
            toggleGroup.append(icon(closed ? 'right' : 'expand'), el('span', name));
            toggleGroup.append(el('small', questionCount(group.question_ids.length)));
            header.append(toggleGroup);
            rowControls(header, 'section', group.id, 'Section ' + (index + 1), entries, true);
            block.append(header);
        }
        if (!closed) {
            if (!group.question_ids.length) block.append(el('p', 'No questions in this section yet.'));
            block.append(questionRows(group.question_ids), ...addButton(group));
        }
        workspace.append(block);
    }
    const add = button('Add section', () => {
        const group = {id: uuid(), title: '', instructions: '', question_ids: state.sections === null ? state.questions.map(q => q.id) : []};
        for (const entry of removed) {
            if (!entry.sectionId) entry.sectionId = group.id;
        }
        state.sections ??= []; state.sections.push(group); changed(); selectAssessmentSection(group.id);
    });
    add.id = 'add-assessment-section';
    add.disabled = groups.length >= 30;
    add.prepend(icon('add')); host.append(hint(add,'Add section'));
    for (const q of state.questions) if ($('editor-'+q.id)) renderQuestion(q);
    updateOutlineStatus();
    renderAuthoringSummary();
    if (removedSections.length) host.append(button('Undo section removal', () => {
        const sectionUndo = removedSections.at(-1);
        const missing = sectionUndo.questions.filter(q => !state.questions.some(existing => existing.id === q.id));
        if (state.questions.length + missing.length > MAX_ASSESSMENT_QUESTIONS || (state.sections?.length || 0) >= 30) { status('Make room before restoring this section (' + MAX_ASSESSMENT_QUESTIONS + ' questions and 30 sections maximum).'); return; }
        const restored = clone(sectionUndo.section);
        if (!state.sections) {
            restored.question_ids.push(...state.questions.map(q => q.id));
            for (const entry of removed) if (!entry.sectionId) entry.sectionId = restored.id;
            state.sections = [];
        }
        state.sections.forEach(s => s.question_ids = s.question_ids.filter(id => !restored.question_ids.includes(id)));
        state.sections.splice(sectionUndo.index, 0, restored);
        for (const q of missing) {
            // A moved question may have been edited and deleted after removing its section.
            const latest = removed.find(entry => entry.question.id === q.id);
            state.questions.push(latest ? latest.question : q);
            const key = latest ? latest.key : sectionUndo.keys[q.id];
            if (key !== undefined) state.answer_key[q.id] = key;
        }
        removed = removed.filter(entry => !missing.some(q => q.id === entry.question.id));
        updateRemovalNotice();
        removedSections.pop(); syncOrder(); changed(); selectAssessmentSection(restored.id); status('Section removal undone. Unsaved changes.');
    }));
}
function renderQuestion(q) {
    const card = $('editor-'+q.id);
    editors.get(q.id)?.destroy();
    card.replaceChildren();
    const index = state.questions.indexOf(q);
    const group = owner(q.id);
    const scoring = el('details',null,{class:'question-scoring'});
    scoring.append(el('summary','Scoring guidance'));
    const rules = el('div',null); scoring.append(rules); renderScoring(q,rules);
    const heading = el('h3','Question '+(index+1),{class:'builder-sr-only'});
    card.append(heading);
    const navigation = el('div', null, {class: 'builder-actions'});
    for (const [label, target] of [['Previous question', state.questions[index - 1]], ['Next question', state.questions[index + 1]]]) {
        const jump = button(label, () => selectQuestion(target.id)); jump.disabled = !target; navigation.append(jump);
    }
    const settings = el('div',null,{class:'builder-actions'});
    const order = group?.question_ids || state.questions;
    const localIndex = group ? order.indexOf(q.id) : index;
    const actions = el('div', null, { class: 'builder-actions' });
    for (const [label, delta] of [['Move question up', -1], ['Move question down', 1]]) {
        const b = button(label, () => { const target = order[localIndex + delta]; relocate('question', q.id, 'question', target.id ?? target, delta > 0); questionField(q.id,'question-type')?.focus(); });
        b.disabled = localIndex + delta < 0 || localIndex + delta >= order.length; actions.append(b);
    }
    const duplicate = button('Duplicate question', () => {
        duplicateQuestion(q);
    });
    duplicate.disabled = state.questions.length >= MAX_ASSESSMENT_QUESTIONS;
    actions.append(duplicate, button('Remove question', () => {
        removeQuestion(q);
    })); card.append(actions);
    if (state.sections !== null && state.sections.length > 1) {
        const target = el('select', null, { id: 'question-destination' });
        state.sections.filter(s => s.id !== group?.id).forEach(s => target.append(el('option', s.title || 'Untitled section', { value: s.id })));
        settings.append(el('label', 'Move question to section', { for: target.id }), target, button('Move question', () => {
            relocate('question', q.id, 'section', target.value, true); questionField(q.id,'question-type')?.focus();
        }));
    }
    card.append(el('label', 'Question type', { for: 'question-type' }));
    const type = el('select', null, { id: 'question-type' });
    type.append(el('option', 'Open response', { value: 'open_response' }), el('option', 'Multiple choice', { value: 'multiple_choice' }), el('option', 'Self assessment', { value: 'self_assessment' })); type.value = q.type;
    type.addEventListener('change', () => {
        q.type = type.value;
        if (q.type === 'multiple_choice' && !q.choices.length) q.choices = blankChoices();
        if (q.type === 'self_assessment') q.matrix ||= defaultMatrix();
        changed(); renderList(); questionField(q.id,'question-type')?.focus();
    }); card.append(type);
    card.append(el('label', q.type === 'self_assessment' ? 'Matrix heading' : 'Question prompt', { id: fieldId(q.id,'prompt-label') }));
    const editorHost = el('div', null);
    card.append(editorHost);
    const content = q.prompt_html ?? `<p>${escapeText(q.prompt).replaceAll('\n', '<br>')}</p>`;
    if (imageUploads.get(q.id)?.question !== q) imageUploads.set(q.id, { question: q });
    const imageUpload = imageUploads.get(q.id);
    const editor = mountPromptEditor(editorHost, { content, labelledBy: fieldId(q.id,'prompt-label'),
        onUpdate: instance => { q.prompt_html = instance.getHTML(); q.prompt = instance.getText(); changed();
            const title = root.querySelector('[data-question-title="' + q.id + '"]');
            if (title) {
                title.textContent = q.prompt.trim() || 'Untitled question';
            } },
        onImage: () => { if (!uploadPending) { imageUpload.pickerPosition = editor.state.selection.to; imageUpload.file.click(); } },
        canImage: () => !uploadPending,
        getBusy: () => imageUpload.busy || '',
    });
    editors.set(q.id,editor);
    editor.on('transaction', ({ transaction }) => {
        if (imageUpload.position != null) imageUpload.position = transaction.mapping.map(imageUpload.position);
    });
    if (!imageUpload.nodes) {
    const file = el('input', null, { type: 'file', accept: '.png,.jpg,.jpeg,.webp', hidden: '', 'aria-label': 'Image file (PNG, JPEG or WebP, up to 2 MiB)' });
    imageUpload.file = file;
    const uploadStatus = el('p', '', { role: 'status' });
    const progress = el('progress', null, { max: '100', value: '0', 'aria-label': 'Image upload progress', hidden: '' });
    let mediaId, selectedFile;
    file.addEventListener('change', () => {
        if (!file.files[0] || uploadPending) return;
        imageUpload.position = imageUpload.pickerPosition;
        mediaId = null; selectedFile = file.files[0]; file.value = '';
        uploadButton.click();
    });
    const uploadButton = button('Retry image upload', async () => {
        if (uploadPending) return;
        if (!selectedFile && !mediaId) { uploadStatus.textContent = 'Choose an image to upload.'; return; }
        if (selectedFile?.size > 2 * 1024 * 1024) { uploadStatus.textContent = 'Choose an image smaller than 2 MiB.'; return; }
        uploadPending = true; imageUpload.busy = 'Uploading image…'; uploadButton.disabled = true; uploadStatus.textContent = 'Uploading image…'; updatePublish(); editors.forEach(instance=>instance.emit('imageAvailability'));
        uploadButton.hidden = true;
        const altText = (selectedFile.name.replace(/\.[^.]+$/, '') || selectedFile.name).slice(0, 500);
        try {
            if (mediaId) {
                const previous = await request(`/assessments/media/${mediaId}/status`);
                if (previous.status === 'unavailable') await request(`/assessments/media/${mediaId}/retry`, {});
            }
            else {
                const data = new FormData(); data.append('csrf',csrf); data.append('clientId',root.dataset.client); data.append('image', selectedFile); progress.hidden = false;
                const result = await upload(data, percent => progress.value = percent); mediaId = result.id;
            }
            progress.hidden = true; uploadStatus.textContent = 'Checking the image. Your prompt is preserved.';
            imageUpload.busy = 'Checking image…'; editors.forEach(instance=>instance.emit('imageAvailability'));
            let result;
            for (let i = 0; i < 75; i++) {
                result = await request(`/assessments/media/${mediaId}/status`);
                if (!['quarantined', 'scanning'].includes(result.status)) break;
                await new Promise(resolve => setTimeout(resolve, 2000));
            }
            if (result.status !== 'ready') {
                if (result.status === 'rejected') { mediaId = null; throw Error('This image was rejected. Choose another image.'); }
                throw Error('Image processing is unavailable or still pending. Retry after the scanner and worker are available.');
            }
            if (lifetime.signal.aborted || !state.questions.includes(q)) return;
            const mounted = editors.get(q.id);
            if (mounted) mounted.chain().setTextSelection(imageUpload.position ?? mounted.state.selection.to).setImage({ src: result.url, alt: altText }).run();
            else {
                // The author may edit another question while scanning. Insert at
                // the mapped original cursor without stealing their current focus.
                const target = new Editor({ extensions: promptExtensions(), content: q.prompt_html ?? `<p>${escapeText(q.prompt)}</p>`, parseOptions: { preserveWhitespace: 'full' } });
                try {
                    target.chain().setTextSelection(imageUpload.position ?? target.state.doc.content.size).setImage({ src: result.url, alt: altText }).run();
                    q.prompt_html = target.getHTML(); q.prompt = target.getText(); changed(); renderList();
                } finally { target.destroy(); }
            }
            mediaId = null; selectedFile = null; file.value = ''; uploadStatus.textContent = 'Image inserted. Save the draft to keep it.';
        } catch (error) { uploadStatus.textContent = error.message + ' Your prompt is intact.'; uploadButton.hidden = false; }
        finally { uploadPending = false; imageUpload.busy = ''; uploadButton.disabled = false; progress.hidden = true; if (!lifetime.signal.aborted) { updatePublish(); editors.forEach(instance=>instance.emit('imageAvailability')); } }
    });
    uploadButton.hidden = true;
    imageUpload.nodes = [file, progress, uploadStatus, uploadButton];
    }
    card.append(...imageUpload.nodes);
    if (q.type === 'multiple_choice') renderChoices(card, q);
    if (q.type === 'self_assessment') renderMatrix(card, q);
    const errors = reviewedQuestions.has(q.id) ? readiness() : {};
    const relevant = Object.entries(errors).filter(([key]) => key.startsWith(`questions.${index}.`));
    { const list = el('ul', null, { class: 'builder-field-errors' }); relevant.forEach(([, message]) => list.append(el('li', message))); list.hidden = !relevant.length; card.append(list); }
    durationField(card, 'Time allowed (seconds)', q, 'duration_seconds');
    if (settings.childElementCount) card.append(settings);
    card.append(scoring,actions,navigation);
    for (const field of card.querySelectorAll('input[id],select[id],textarea[id],button[id]')) {
        field.dataset.field = field.id;
        field.id = fieldId(q.id,field.id);
    }
    for (const label of card.querySelectorAll('label[for]')) label.htmlFor = fieldId(q.id,label.htmlFor);
}
function renderMatrix(card, q) {
    const m = q.matrix;
    field(card, 'Matrix learner instructions (optional)', m.instructions, value => m.instructions = value, 'matrix-instructions', 'textarea').maxLength = 4000;
    for (const [key, text] of [['required', 'Require a rating for every area'], ['notes_enabled', 'Include optional Notes column']]) {
        const label = el('label', null, { class: 'correct-choice' }), checkbox = el('input', null, { type: 'checkbox' }); checkbox.checked = m[key];
        checkbox.addEventListener('change', () => { m[key] = checkbox.checked; changed(); }); label.append(checkbox, document.createTextNode(text)); card.append(label);
    }
    for (const [kind, singular, maximum] of [['areas', 'Assessment area', 30], ['ratings', 'Rating heading', 10]]) {
        const group = el('fieldset', null); group.append(el('legend', kind === 'areas' ? 'Assessment areas' : 'Rating columns'));
        m[kind].forEach((item, i) => {
            const row = el('div', null, { class: 'matrix-author-row' });
            field(row, `${singular} ${i + 1}`, item.text, value => item.text = value, `matrix-${kind}-${item.id}`, kind === 'areas' ? 'textarea' : 'text').maxLength = kind === 'areas' ? 4000 : 120;
            const actions = el('div', null, { class: 'builder-actions' });
            for (const [direction, delta] of [['up', -1], ['down', 1]]) {
                const control = button(`Move ${kind === 'areas' ? 'area' : 'rating'} ${i + 1} ${direction}`, () => { move(m[kind], i, delta); renderQuestion(q); questionField(q.id,`matrix-${kind}-${item.id}`)?.focus(); });
                control.disabled = i + delta < 0 || i + delta >= m[kind].length; actions.append(control);
            }
            actions.append(button(`Remove ${kind === 'areas' ? 'area' : 'rating'} ${i + 1}`, () => { matrixRemoved.push({ question: q.id, kind, item: clone(item), index: i }); m[kind].splice(i, 1); changed(); renderQuestion(q); questionField(q.id,`add-matrix-${kind}`)?.focus(); }));
            row.append(actions); group.append(row);
        });
        const add = button(kind === 'areas' ? 'Add assessment area' : 'Add rating column', () => { const item = { id: uuid(), text: '' }; m[kind].push(item); changed(); renderQuestion(q); questionField(q.id,`matrix-${kind}-${item.id}`)?.focus(); }, { id: `add-matrix-${kind}` }); add.disabled = m[kind].length >= maximum; group.append(add); card.append(group);
    }
    const removedIndex = matrixRemoved.findLastIndex(item => item.question === q.id);
    if (removedIndex >= 0) card.append(button('Undo matrix removal', () => {
        const last = matrixRemoved[removedIndex]; if (m[last.kind].length >= (last.kind === 'areas' ? 30 : 10)) { status('Make room before restoring this item.'); return; }
        m[last.kind].splice(last.index, 0, last.item); matrixRemoved.splice(removedIndex, 1); changed(); renderQuestion(q); questionField(q.id,`matrix-${last.kind}-${last.item.id}`)?.focus();
    }));
}
function renderChoices(card, q) {
    const group = el('fieldset', null); group.append(el('legend', 'Answer choices'), el('p', 'Choose one correct answer. Unanswered learner questions score zero.'));
    q.choices.forEach((choice, i) => {
        const row = el('div', null, { class: 'builder-choice' });
        const input = field(row, `Choice ${i + 1}`, choice.text, value => choice.text = value, 'choice-' + choice.id); input.maxLength = 1000;
        const label = el('label', null, { class: 'correct-choice' });
        const radio = el('input', null, { type: 'radio', name: 'correct-' + q.id, value: choice.id, 'aria-label': `Correct answer: choice ${i + 1}` }); radio.checked = state.answer_key[q.id] === choice.id;
        radio.addEventListener('change', () => { state.answer_key[q.id] = choice.id; changed(); }); label.append(radio, document.createTextNode('Correct answer')); row.append(label);
        const actions = el('div', null, { class: 'builder-actions' });
        for (const [name, delta] of [['up', -1], ['down', 1]]) {
            const b = button(`Move choice ${name}`, () => { move(q.choices, i, delta); renderQuestion(q); questionField(q.id,'choice-' + choice.id)?.focus(); }, { 'aria-label': `Move choice ${i + 1} ${name}` });
            b.disabled = i + delta < 0 || i + delta >= q.choices.length; actions.append(b);
        }
        actions.append(button('Remove choice', () => {
            q.choices.splice(i, 1); if (state.answer_key[q.id] === choice.id) delete state.answer_key[q.id]; changed(); renderQuestion(q); questionField(q.id,'add-choice')?.focus();
        }, { 'aria-label': `Remove choice ${i + 1}` })); row.append(actions); group.append(row);
    });
    const add = button('Add choice', () => { const c = { id: uuid(), text: '' }; q.choices.push(c); changed(); renderQuestion(q); questionField(q.id,'choice-' + c.id)?.focus(); }, { id: 'add-choice' }); add.disabled = q.choices.length >= 30;
    group.append(add); card.append(group);
}

$('undo-question').addEventListener('click', () => {
    if (state.questions.length >= MAX_ASSESSMENT_QUESTIONS) { status('Remove another question before restoring this one; the limit is ' + MAX_ASSESSMENT_QUESTIONS + '.'); return; }
    const last = removed[removed.length - 1]; if (!last) return;
    if (state.sections !== null && !state.sections.some(s => s.id === last.sectionId)) { status('Undo the section removal first, or restore the question before removing its section.'); return; }
    removed.pop();
    if (state.sections !== null) { selectedSection = last.sectionId; collapsed.delete(selectedSection); activeSection().question_ids.splice(last.localIndex, 0, last.question.id); }
    state.questions.splice(Math.min(last.index, state.questions.length), 0, last.question); if (last.key) state.answer_key[last.question.id] = last.key;
    syncOrder(); updateRemovalNotice(); changed(); selectQuestion(last.question.id);
});
function renderRubric(openId) {
    const cards = $('criterion-cards'); cards.replaceChildren();
    if (!state.criteria.length) cards.append(el('p', 'No criteria yet. Add a criterion for open responses. A multiple-choice-only assessment does not need a rubric.'));
    state.criteria.forEach((c, i) => {
        const details = el('details', null, { class: 'panel builder-criterion' }); details.open = true;
        details.append(el('summary', `Criterion ${i + 1} · ${c.label || 'Untitled criterion'}`, { class: 'builder-card-heading' }));
        const fields = el('div', null, { class: 'builder-criterion-fields' });
        for (const [key, label, type, max] of [['category', 'Category', 'text', 120], ['label', 'Criterion', 'text', 180], ['guidance', 'Scoring guidance', 'textarea', 4000]]) {
            const group = el('div', null, { class: `criterion-${key}` }); fields.append(group);
            const input = field(group, label, c[key], value => { c[key] = value; if (key === 'label') details.querySelector('summary').textContent = `Criterion ${i + 1} · ${value || 'Untitled criterion'}`; }, `criterion-${c.id}-${key}`, type); input.maxLength = max;
        }
        const weightGroup = el('div', null, { class: 'criterion-weight' }); fields.append(weightGroup); details.append(fields);
        const weight = field(weightGroup, 'Weight (%)', c.weight == null ? '' : Number((c.weight * 100).toFixed(4)), value => { c.weight = value === '' ? null : Number(value) / 100; weightTotal(); }, `criterion-${c.id}-weight`, 'number');
        weight.min = '0'; weight.max = '100'; weight.step = '0.0001';
        details.append(button('Remove criterion', () => { if (!confirm('Remove this scoring criterion from the draft?')) return; state.criteria.splice(i, 1); changed(); renderRubric(); $('add-criterion').focus(); })); cards.append(details);
    });
    $('add-criterion').disabled = state.criteria.length >= 30; $('equal-weights').disabled = !state.criteria.length; weightTotal();
}
function weightTotal() {
    const total = state.criteria.reduce((sum, c) => sum + Number(c.weight || 0), 0);
    $('weight-total').textContent = `Total weight: ${(total * 100).toFixed(4).replace(/\.?0+$/, '') || '0'}% · Required: 100%`;
    $('weight-total').classList.toggle('builder-tone-success', Math.abs(total - 1) < 0.000001);
}
$('add-criterion').addEventListener('click', () => { const c = { id: uuid(), category: '', label: '', guidance: '', weight: null }; state.criteria.push(c); changed(); renderRubric(c.id); $(`criterion-${c.id}-category`).focus(); });
$('equal-weights').addEventListener('click', () => { const n = state.criteria.length, base = Math.floor(1000000 / n), extra = 1000000 % n; state.criteria.forEach((c, i) => c.weight = (base + (i < extra ? 1 : 0)) / 1000000); changed(); renderRubric(state.criteria[0]?.id); });
function readiness() {
    if (generation === checkedGeneration && checkedServer === serverErrors) return checkedErrors;
    checkedGeneration = generation;
    checkedServer = serverErrors;
    checkedErrors = { ...builderIssues(state), ...serverErrors };
    return checkedErrors;
}
function updateOutlineStatus() {
    const statuses = questionStatuses(state.questions, readiness());
    for (const node of root.querySelectorAll('[data-question-status]')) {
        const id = node.dataset.questionStatus;
        node.dataset.validation = statuses.get(id) || '';
        const value = statuses.get(id) || '';
        if (node.textContent !== value) node.textContent = value;
    }
    for (const node of root.querySelectorAll('[data-section-status]')) {
        const group = state.sections?.find(s => s.id === node.dataset.sectionStatus);
        if (!group) continue;
        const index = state.sections.indexOf(group);
        const invalidSection = Object.keys(readiness()).some(key => key.startsWith('sections.' + index + '.'));
        const value = invalidSection || group.question_ids.some(id=>statuses.get(id)==='Invalid') ? 'Needs attention' : '';
        if (node.textContent !== value) node.textContent = value;
    }
}
function updateCardErrors() {
    for (const id of editors.keys()) {
        const list = $('editor-'+id)?.querySelector('ul.builder-field-errors');
        if (!list) continue;
        const index = state.questions.findIndex(q => q.id === id);
        const errors = Object.entries(reviewedQuestions.has(id) ? readiness() : {}).filter(([key]) => key.startsWith('questions.'+index+'.') && !(activeIssue?.target.isConnected && activeIssue.key === key));
        list.replaceChildren(...errors.map(([, message]) => el('li', Array.isArray(message) ? message.join(' ') : message)));
        list.hidden = !errors.length;
    }
}
function goError(key) {
    const [group, index, field, part, item] = key.replace(/^rubric\./, '').split('.');
    let target;
    if (group === 'questions') {
        section('questions');
        const q = state.questions[index];
        if (q) {
            reviewedQuestions.add(q.id); selectQuestion(q.id);
            if (field === 'choices') target = questionField(q.id,'choice-' + q.choices[part]?.id) || questionField(q.id,'add-choice');
            else if (field === 'correct') target = root.querySelector('[data-card="'+CSS.escape(q.id)+'"]').querySelector('input[type=radio]') || questionField(q.id,'add-choice');
            else if (field === 'matrix') target = questionField(q.id,'matrix-' + part + '-' + q.matrix?.[part]?.[item]?.id) || questionField(q.id,'add-matrix-' + part);
            else if (field === 'duration_seconds') target = questionField(q.id,field);
            target ||= editors.get(q.id)?.view.dom;
        } else { showOutline(true); target = $('workspace-toolbar').querySelector('[data-add-question]'); }
    } else if (group === 'sections') {
        section('questions');
        const group = state.sections?.[index];
        if (group) {
            collapsed.delete(group.id); selectAssessmentSection(group.id);
            if (field === 'question_ids') { showOutline(true); target = $('add-question-' + group.id); }
            else target = $(field === 'introduction_seconds' ? field : 'section-title');
        } else { showOutline(true); target = $('add-assessment-section'); }
    } else if (group === 'criteria') {
        section('rubric');
        const c = state.criteria[index]; renderRubric(c?.id);
        target = c ? $('criterion-' + c.id + '-' + field) : (state.criteria.length ? $('criterion-' + state.criteria[0].id + '-weight') : $('add-criterion'));
    } else {
        section('details'); target = $(group === 'threshold' ? 'assessment-threshold' : 'assessment-title');
    }
    if (target) {
        target.scrollIntoView({block: 'center'}); target.focus();
        showFieldMessage(target, key);
    }
}
let activeIssue;
function showFieldMessage(target, key) {
    if (activeIssue?.target !== target) clearFieldMessage();
    activeIssue = { target, key };
    updateCardErrors();
    refreshFieldMessage();
}
function refreshFieldMessage() {
    if (!activeIssue) return;
    const { target, key } = activeIssue;
    const message = readiness()[key];
    if (!target.isConnected || !message) { clearFieldMessage(); return; }
    let note = $('active-field-issue');
    if (!note) {
        note = el('p', '', {id: 'active-field-issue', class: 'builder-field-errors'});
        const anchor = target.closest('.tiptap')?.parentElement || target;
        anchor.after(note);
    }
    note.textContent = Array.isArray(message) ? message.join(' ') : message;
    target.setAttribute('aria-errormessage', note.id);
    target.setAttribute('aria-invalid', 'true');
}
function clearFieldMessage() {
    activeIssue?.target.removeAttribute('aria-errormessage');
    activeIssue?.target.removeAttribute('aria-invalid');
    $('active-field-issue')?.remove(); activeIssue = undefined;
    updateCardErrors();
}
// Finish pointer activation before inserting feedback that could shift the clicked control.
let pointerDown = false, pendingFeedback;
root.addEventListener('pointerdown', () => { pointerDown = true; }, {signal: lifetime.signal});
function finishPointer() {
    pointerDown = false;
    const feedback = pendingFeedback;
    pendingFeedback = undefined;
    if (feedback) setTimeout(feedback, 0);
}
window.addEventListener('pointerup', finishPointer, {signal: lifetime.signal});
window.addEventListener('pointercancel', finishPointer, {signal: lifetime.signal});
root.addEventListener('focusout', event => {
    const target = event.target;
    if (!(target instanceof HTMLElement) || !target.isConnected) return;
    const field = target.dataset.field || target.id;
    const q = state.questions.find(q => q.id === target.closest('[data-card]')?.dataset.card);
    const prefix = 'questions.' + state.questions.indexOf(q) + '.';
    let key;
    if (target.matches('[contenteditable=true]')) key = prefix + 'prompt';
    else if (field === 'duration_seconds') key = prefix + field;
    else if (field.startsWith('choice-')) key = prefix + 'choices.' + q?.choices.findIndex(c => 'choice-' + c.id === field) + '.text';
    else if (field.startsWith('matrix-')) {
        for (const kind of ['areas', 'ratings']) {
            const index = q?.matrix?.[kind]?.findIndex(v => 'matrix-' + kind + '-' + v.id === field);
            if (index >= 0) key = prefix + 'matrix.' + kind + '.' + index + '.text';
        }
    } else if (['assessment-title','assessment-threshold'].includes(field)) key = field.slice(11);
    else if (['section-title','introduction_seconds'].includes(field)) key = 'sections.' + state.sections?.indexOf(activeSection()) + '.' + (field === 'section-title' ? 'title' : field);
    else if (field.startsWith('criterion-')) {
        const keyPart = field.split('-').pop();
        const index = state.criteria.findIndex(c => field === 'criterion-' + c.id + '-' + keyPart);
        key = 'criteria.' + index + '.' + keyPart;
    }
    if (key && readiness()[key]) {
        const feedback = () => {
            if (target.isConnected && !target.closest('[hidden]') && readiness()[key]) showFieldMessage(target, key);
        };
        if (pointerDown) pendingFeedback = feedback;
        else feedback();
    }
}, {signal: lifetime.signal});
function errorList(errors) {
    const list = el('ul', null, { class: 'builder-checklist' });
    Object.entries(errors).forEach(([key, value]) => { const li = el('li', null); li.append(el('span', Array.isArray(value) ? value.join(' ') : value), button('Fix', () => goError(key), {'aria-label': 'Fix: ' + value})); list.append(li); });
    return list;
}
function issueValue(draft, key) {
    const [group, index, field] = key.split('.');
    if (group === 'questions' && field === 'correct') return draft.answer_key[draft.questions[index].id];
    if (group === 'questions' && field === 'prompt') return draft.questions[index].prompt_html ?? draft.questions[index].prompt;
    return key.split('.').reduce((object, part) => object?.[part], draft);
}
function mapSaveErrors(errors, payload) {
    const mapped = {};
    Object.entries(errors).forEach(([key, value]) => {
        key = key.replace(/^rubric\./, '');
        const original = key;
        const match = /^(questions|criteria|sections)\.(\d+)(.*)$/.exec(key);
        if (match) {
            const id = payload[match[1]][Number(match[2])]?.id;
            const index = state[match[1]]?.findIndex(item => item.id === id) ?? -1;
            if (index < 0) return;
            key = `${match[1]}.${index}${match[3]}`;
            const choice = /^\.choices\.(\d+)(.*)$/.exec(match[3]);
            if (match[1] === 'questions' && choice) {
                const id = payload.questions[Number(match[2])]?.choices[Number(choice[1])]?.id;
                const current = state.questions[index].choices.findIndex(item => item.id === id);
                if (current < 0) return;
                key = `questions.${index}.choices.${current}${choice[2]}`;
            }
            const matrix = /^\.matrix\.(areas|ratings)\.(\d+)(.*)$/.exec(match[3]);
            if (match[1] === 'questions' && matrix) {
                const itemId = payload.questions[Number(match[2])]?.matrix?.[matrix[1]]?.[Number(matrix[2])]?.id;
                const current = state.questions[index]?.matrix?.[matrix[1]]?.findIndex(item => item.id === itemId) ?? -1;
                if (current < 0) return;
                key = `questions.${index}.matrix.${matrix[1]}.${current}${matrix[3]}`;
            }
        }
        if (JSON.stringify(issueValue(payload, original)) === JSON.stringify(issueValue(state, key))) mapped[key] = value;
    });
    return mapped;
}
function renderReview() {
    const errors = readiness();
    $('readiness-status').textContent = Object.keys(errors).length ? `${Object.keys(errors).length} to resolve` : 'Ready for server checks';
    $('readiness-status').classList.toggle('builder-tone-success', !Object.keys(errors).length);
    if (!Object.keys(errors).length) {
        const checks = ['The assessment has a title.', 'Every question has a prompt.'];
        if (state.sections !== null) checks.push('Every section has a title and at least one question.');
        if (state.questions.some(q => q.type === 'multiple_choice')) checks.push('Every multiple-choice question has two or more choices and a correct answer.');
        if (state.questions.some(q => q.type === 'self_assessment')) checks.push('Every self-assessment has valid areas and rating headings.');
        if (state.criteria.length) checks.push('Every rubric criterion is complete and weights total 100%.');
        const list = el('ul', null, { class: 'builder-ready-list' });
        checks.forEach(text => { const row = el('li', null); row.append(el('img', null, { src: '/figma/assessment-builder/check-circle.svg', alt: '', width: '20', height: '20' }), el('span', text), el('strong', 'Ready')); list.append(row); });
        $('readiness-list').replaceChildren(list, el('p', 'The server verifies the saved revision before publishing.', { class: 'builder-readiness-note' }));
    }
    const complete = [...questionStatuses(state.questions, errors).values()].filter(status => status === 'Complete').length;
    const categories = {title: 'Assessment details', threshold: 'Assessment details', sections: 'Sections', questions: 'Questions', criteria: 'Rubric'};
    if (Object.keys(errors).length) {
        const groups = new Map();
        for (const [key, message] of Object.entries(errors)) {
            const category = categories[key.split('.')[0]] || 'Other requirements';
            if (!groups.has(category)) groups.set(category, {});
            groups.get(category)[key] = message;
        }
        $('readiness-list').replaceChildren();
        groups.forEach((issues, category) => $('readiness-list').append(el('h4', category), errorList(issues)));
    }
    $('readiness-list').prepend(el('p', complete + ' of ' + questionCountText() + ' complete'));
    if (publicationMessage) {
        $('readiness-status').textContent = 'Publication blocked';
        $('readiness-status').classList.remove('builder-tone-success');
        $('readiness-list').prepend(el('p', publicationMessage));
    }
    const preview = $('learner-preview'); preview.replaceChildren(el('h4', state.title || 'Untitled assessment'));
    preview.append(el('p', 'Content preview — responses are not saved'), el('p', dirty ? 'Current unsaved local edits' : `Saved revision ${state.revision ?? '—'} · ${state.status} · version ${state.version}`), el('p', 'Content only: save, submission, permissions and file scanning are not simulated. Author rubric is separate; answer keys are not shown.'));
    state.questions.forEach((q, i) => {
        const group = state.sections?.find(s => s.question_ids[0] === q.id);
        if (group) preview.append(el('h4', group.title || 'Untitled section'), el('p', group.instructions || '', { class: 'section-instructions' }));
        const article = el('article', null, { class: 'builder-preview-question' }); article.append(el('h4', questionReference(q.id, state.questions, state.sections)));
        const prompt = el('div', null, { class: 'assessment-prompt' });
        // Editor schema restricts this HTML; the server independently sanitises persisted markup.
        if (group) preview.append(el('p', `Introduction: ${group.introduction_seconds ?? 60} seconds`));
        article.append(el('p', `Time allowed: ${q.duration_seconds ?? 60} seconds`));
        renderPromptPreview(prompt, q.prompt_html ?? `<p>${escapeText(q.prompt)}</p>`); article.append(prompt);
        if (q.type === 'self_assessment') {
            article.append(matrixPreview(q, el));
        } else if (q.type === 'multiple_choice') {
            const choices = el('fieldset', null); choices.append(el('legend', 'Choose one answer'));
            q.choices.forEach(c => { const label = el('label', null, { class: 'correct-choice' }); label.append(el('input', null, { type: 'radio', name: 'preview-' + q.id, value: c.id }), document.createTextNode(c.text || 'Blank choice')); choices.append(label); }); article.append(choices);
        } else { article.append(el('label', 'Your response', { for: 'preview-' + q.id }), el('textarea', '', { id: 'preview-' + q.id, rows: '3' })); }
        preview.append(article);
    });
    const summary = $('rubric-summary'); summary.replaceChildren();
    state.criteria.forEach(c => summary.append(el('p', `${c.category || 'No category'} · ${c.label || 'Untitled criterion'} · ${Number(((c.weight || 0) * 100).toFixed(4))}% — ${c.guidance || 'No guidance'}`)));
    if (!state.criteria.length) summary.append(el('p', 'No rubric criteria.'));
    updatePublish();
}
function questionCountText() {
    return state.questions.length + (state.questions.length === 1 ? ' question' : ' questions');
}
function updatePublish() {
    $('definition-status').textContent = state.status === 'published' ? 'Published' : 'Draft';
    $('publish-revision').textContent = state.id ? `Revision ${state.revision ?? 'not yet known'} · ${dirty ? 'unsaved local changes' : state.status === 'published' ? 'published' : 'saved draft'}` : 'Not saved yet';
    $('publish-contents').textContent = `${questionCountText()} · ${state.criteria.length} rubric ${state.criteria.length === 1 ? 'criterion' : 'criteria'} · ${state.threshold === null ? 'no threshold' : `threshold ${state.threshold}`}`;
    const provenance = $('definition-provenance');
    if (provenance) {
        provenance.replaceChildren(el('p', `${state.status === 'published' ? 'Published definition' : 'Draft'} ${state.id ?? 'not saved'} · revision ${state.revision ?? 'not yet known'} · edit version ${state.version}`));
        if (state.source_definition_id) provenance.append(el('p', `Source definition ${state.source_definition_id} · revision ${state.source_revision}`));
        else if (state.id) provenance.append(el('p', 'No direct copy source is recorded for this revision.'));
        provenance.append(el('p','Existing assignments and team rules remain pinned to their original published revision. Saving a published definition creates a separate draft; it does not migrate assignments.'));
    }
    $('save-definition').disabled = saving || !!publication || conflict;
    const assign = $('assign-definition');
    assign.hidden = state.status !== 'published' || dirty || !state.id;
    assign.href = `/assessments/definitions/${state.id}/assign`;
    $('publish-definition').disabled = saving || !!publication || conflict || uploadPending || dirty || !state.id || state.status !== 'draft' || Object.keys(readiness()).length > 0;
    $('publish-help').textContent = state.status === 'published' ? 'Published. Save edits to create a new draft revision.' : dirty ? 'Save the latest changes before publishing.' : Object.keys(readiness()).length ? 'Resolve the checklist items before publishing.' : 'Publishing freezes this revision for assignment. Existing assignments remain unchanged.';
}
async function request(url, body) {
    if(url.startsWith('/assessments/media/'))url='/api'+url;
    const serialized = body === undefined ? undefined : JSON.stringify({...body,csrf,clientId:root.dataset.client});
    const tooLarge = () => Object.assign(Error('This request is too large. Shorten the draft and try again.'), { status: 413 });
    if (serialized && new TextEncoder().encode(serialized).byteLength > 3 * 1024 * 1024) throw tooLarge();
    const response = await fetch(url, { method: body === undefined ? 'GET' : 'POST', credentials: 'same-origin', signal: AbortSignal.any([lifetime.signal,AbortSignal.timeout(30000)]), headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-CSRF-TOKEN': csrf }, body: serialized });
    if (response.status === 413) throw tooLarge();
    let result; try { result = await response.json(); } catch { throw Error('The server did not return a save receipt. Retry or copy your content before reloading.'); }
    if (!response.ok) { const error = Error(result.message || 'The request failed. Retry when connected.'); error.errors = result.errors; error.status = response.status; throw error; } return result;
}
function upload(data, onProgress) {
    return new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest(); lifetime.signal.addEventListener('abort',()=>xhr.abort(),{once:true}); xhr.open('POST', root.dataset.upload); xhr.timeout = 30000; xhr.setRequestHeader('Accept', 'application/json'); xhr.setRequestHeader('X-CSRF-TOKEN', csrf);
        xhr.upload.onprogress = e => { if (e.lengthComputable) onProgress(100 * e.loaded / e.total); };
        xhr.onload = () => { try { const result = JSON.parse(xhr.responseText); if (xhr.status >= 400) reject(Error(result.message || 'Upload failed. Retry.')); else resolve(result); } catch { reject(Error('Upload failed. Retry when connected.')); } };
        xhr.onerror = () => reject(Error('Upload failed. Check your connection and retry.'));
        xhr.ontimeout = () => reject(Error('The upload timed out. Retry when connected.')); xhr.send(data);
    });
}
async function save() {
    if (saving || publication || conflict) return;
    const sentGeneration = generation;
    // Reuse the exact failed mutation first: an uncertain response may already have committed.
    const payload = retryPayload || { action: 'save', id: state.id, expected_version: state.version, save_token: uuid(), title: state.title, threshold: state.threshold, sections: clone(state.sections), questions: clone(state.questions), criteria: clone(state.criteria), answer_key: clone(state.answer_key) };
    const replay = !!retryPayload;
    saving = true; $('save-definition').disabled = true; status('Saving draft…'); updatePublish();
    try {
        const result = await request(root.dataset.endpoint, payload);
        if (state.id !== result.id) { state.revision = undefined; state.source_definition_id = null; state.source_revision = null; }
        state.id = result.id; state.version = result.version; state.status = result.status;
        if (result.revision !== undefined) state.revision = result.revision;
        if (result.source_definition_id !== undefined) { state.source_definition_id = result.source_definition_id; state.source_revision = result.source_revision; }
        dirty = replay || generation !== sentGeneration;
        rejectedFields = undefined; serverErrors = dirty ? {} : result.readiness; retryPayload = null;
        savedQuestions.clear();
        payload.questions.forEach(q => { savedQuestions.add(q.id); reviewedQuestions.add(q.id); });
        if (dirty) renderList();
        if (!dirty) { matrixRemoved = []; removedSections.length = 0; renderList(); removed = []; $('removed-question').hidden = true; }
        history.replaceState(null, '', '/assessments/definitions/' + state.id);
        status(dirty ? 'Previous changes saved. Save again to keep your latest edits.' : 'Draft saved. Not published.');
        $('builder-errors').hidden = true;
    } catch (error) {
        if (![422, 403, 404, 409, 413, 419].includes(error.status)) retryPayload = payload;
        else retryPayload = null;
        if (error.status === 409) { conflict = true; compareButton.hidden = false; }
        rejectedFields = error.errors && Object.keys(error.errors).length ? {errors: error.errors, payload} : undefined;
        serverErrors = mapSaveErrors(error.errors || {}, payload);
        $('builder-errors').replaceChildren(el('p', error.status === 409 ? 'This draft changed in another window. Writes are stopped. Your complete local draft remains here. Compare with the saved definition before deciding to discard and reload.' : 'Draft could not be saved. ' + error.message + ' Your entered content remains here.'), errorList(serverErrors)); $('builder-errors').hidden = false;
        status('Save failed. Your content is preserved.'); $('save-definition').textContent = 'Retry save';
    } finally { saving = false; $('save-definition').disabled = false; updatePublish(); updateOutlineStatus(); updateCardErrors(); if (root.dataset.activeSection === 'review') renderReview(); }
}
$('save-definition').addEventListener('click', save);
const comparison = el('div', null, {id:'definition-comparison'});
const compareButton = button('Compare with saved definition', async () => {
    compareButton.disabled = true;
    comparison.replaceChildren();
    try {
        const row = await request('/api/assessments/definitions?' + new URLSearchParams({clientId:root.dataset.client,id:state.id}));
        if (row.id !== state.id) throw Error('The returned definition does not match.');
        const details = el('details');
        details.append(el('summary','Private structured comparison'), el('p','Author-only snapshot at comparison time. Includes answer keys. Nothing is exported or merged; neither version is overwritten.'));
        for (const [label, data] of [['Local draft',state], ['Saved definition',row]]) {
            const pre = el('pre',JSON.stringify(data,null,2)); pre.style.whiteSpace = 'pre-wrap'; pre.style.overflowWrap = 'anywhere';
            details.append(el('h3',label),pre);
        }
        comparison.append(details, button('Discard local edits and reload', () => {
            if (confirm('Discard all local edits and load the saved definition? This cannot be undone.')) {
                window.dispatchEvent(new Event('tat:leave-committed')); window.location.reload();
            }
        }));
    } catch (error) { comparison.append(el('p','Comparison unavailable. Local edits are unchanged. ' + error.message)); }
    finally { compareButton.disabled = false; }
});
compareButton.hidden = true;
$('save-status').after(compareButton,comparison);
const reconcileButton = button('Check publication status', () => void reconcilePublication());
reconcileButton.hidden = true;
$('save-status').after(reconcileButton);
async function reconcilePublication() {
    if (!publication) return;
    reconcileButton.disabled = true;
    try {
        const row = await request('/api/assessments/definitions?' + new URLSearchParams({clientId: root.dataset.client, id: publication.id}));
        if (row.id !== publication.id) throw Error('The returned definition does not match.');
        // Publication increments the attempted saved version exactly once. A later
        // published version belongs to changed content, not this operation.
        if (row.status === 'published' && row.version === publication.version + 1) {
            state.status = row.status; state.version = row.version; publication = null;
            status('Publication confirmed for this exact definition. Existing assignments remain unchanged.');
        } else if (row.status === 'draft' && row.version === publication.version) {
            publication = null;
            status('This exact saved version is still a draft. You may explicitly retry publication.');
        } else if ((row.status === 'draft' || row.status === 'published') && row.version > publication.version) {
            // Exact-ID readback confirms changed saved content, not our publication.
            // Keep the local version/content intact and stop writes until explicit recovery.
            publication = null; conflict = true; compareButton.hidden = false;
            status(`Publication conflict: the saved version changed and ${row.status === 'published' ? 'a newer version was published' : 'is still a draft'}. Writes are stopped. Your complete local draft remains here; compare before deciding to discard and reload.`);
        } else {
            status('Publication outcome unknown: the saved version changed. Local edits are retained; reload only after comparing the current definition.');
        }
    } catch (error) {
        status('Publication outcome unknown. Writes are stopped; check status again when access and connection are restored. ' + error.message);
    } finally { reconcileButton.hidden = !publication; reconcileButton.disabled = false; updatePublish(); if (root.dataset.activeSection === 'review') renderReview(); }
}
$('publish-definition').addEventListener('click', async () => {
    if (saving || publication || conflict || dirty) return;
    if (!confirm('Publish this saved revision? Its questions and scoring rules will be frozen for new assignments.')) return;
    publicationMessage = '';
    const submitted = clone(state);
    publication = {id: state.id, version: state.version};
    saving = true; updatePublish(); status('Publishing assessment…');
    try { const result = await request(root.dataset.endpoint, { action: 'publish', id: publication.id, expected_version: publication.version }); state.version = result.version; state.status = result.status; publicationMessage = ''; publication = null; renderReview(); status('Assessment published. Save further edits as a new draft revision.'); }
    catch (error) {
        rejectedFields = error.errors ? {errors: error.errors, payload: submitted} : undefined;
        serverErrors = mapSaveErrors(error.errors || {}, submitted);
        if ([400, 401, 403, 404, 419, 422].includes(error.status)) { publicationMessage = error.message; publication = null; status('Publication was not accepted. Your local content remains here. ' + error.message); renderReview(); }
        else await reconcilePublication();
    }
    finally { saving = false; updatePublish(); }
});
function escapeText(value) { const div = el('div', value); return div.innerHTML.replaceAll('"', '&quot;'); }
const importHost = el('section', null, { class: 'proposal-import', 'aria-label': 'JSON question import' });
const proposalEntry = el('div', null, { class: 'proposal-entry', 'aria-label': 'Question sources' });
const importTrigger = button('Import questions', () => {});
const topicTrigger = button('Generate questions', () => {});
proposalEntry.append(importTrigger);
if (generationAvailable) proposalEntry.append(topicTrigger);
$('assessment-section-manager').before(proposalEntry);
function requireProposalEdit() {
    if (saving || publication || conflict || retryPayload || uploadPending) throw Error('Finish or resolve the current save, publication or upload before applying proposals.');
}
function destination(host, trigger) {
    const select = el('select', null);
    const label = el('label', 'Add questions to ');
    label.append(select); host.append(label);
    let initialized = false;
    function refresh(id) {
        select.replaceChildren();
        if (state.sections === null) select.append(el('option', 'Assessment questions', {value: ''}));
        for (const [i, group] of (state.sections || []).entries())
            select.append(el('option', (i + 1) + '. ' + (group.title || 'Untitled section'), {value: group.id}));
        select.value = id;
        if (select.selectedIndex < 0) {
            const missing = el('option', 'Choose a destination section', {value: '__missing', disabled: ''});
            select.prepend(missing); select.value = missing.value;
        }
        initialized = true;
    }
    trigger.addEventListener('click', () => refresh(initialized ? select.value : selectedSection || ''));
    return {
        open(id, opener, work) {
            if (initialized && select.value !== id && (work.dirty || work.pending) &&
                !confirm('Change the destination of this existing review or request? Applied questions stay in their original section.')) return;
            refresh(id);
            trigger.dispatchEvent(new CustomEvent('click', {detail: {opener, fallbackId: 'add-question-' + id}}));
        },
        section() {
            if (state.sections === null && select.value === '') return null;
            const group = state.sections?.find(s => s.id === select.value);
            if (!group) throw Error('The destination is unavailable. Choose a destination before applying.');
            return group;
        }
    };
}
const importDestination = destination(importHost, importTrigger);
const topicHost = el('section', null, { class: 'proposal-import', 'aria-label': 'Topic proposal generation' });
const generationDestination = destination(topicHost, topicTrigger);
const proposalActions = { el, button, request,
    append(questions, destination) {
        requireProposalEdit();
        if (!questions.length) throw Error('Select at least one unapplied question.');
        if (state.questions.length + questions.length > MAX_ASSESSMENT_QUESTIONS) throw Error('This assessment allows ' + MAX_ASSESSMENT_QUESTIONS + ' questions. Select fewer proposals or remove questions first.');
        const group = destination.section();
        const keys = {};
        const additions = questions.map(q => {
            const id = uuid();
            const choices = q.choices.map(c => {
                const choiceId = uuid();
                if (q.correct_choice_reference === c.reference) keys[id] = choiceId;
                return { id: choiceId, text: c.text };
            });
            // Explicit allowlist: suggested_answer never enters persisted/learner content.
            return { id, type: q.type, prompt: q.prompt, choices };
        });
        state.questions.push(...additions); Object.assign(state.answer_key, keys);
        group?.question_ids.push(...additions.map(q => q.id)); selectedSection = group?.id; syncOrder();
        changed(); selectQuestion(additions[0].id);
    },
    replaceRubric(rubric) {
        requireProposalEdit();
        state.criteria = rubric.criteria.map(c => ({ id: uuid(), category: c.category, label: c.label, guidance: c.guidance, weight: c.weight }));
        state.threshold = rubric.threshold; $('assessment-threshold').value = state.threshold ?? '';
        changed(); renderRubric();
    },
};
const proposalImport = mountJsonProposalImport(importHost, {...proposalActions, append: questions => proposalActions.append(questions, importDestination)});
const topicGeneration = mountTopicGeneration(topicHost, {...proposalActions, append: questions => proposalActions.append(questions, generationDestination)});
const proposalDialogs = mountProposalDialogs(root, [
    { id: 'import-questions', title: 'Import questions', host: importHost, trigger: importTrigger,
      help: 'Closing keeps your file and review while this builder remains open. Reopen Import questions to continue.' },
    { id: 'generate-questions', title: 'Generate questions', host: topicHost, trigger: topicTrigger,
      help: 'Closing does not cancel generation. Your request and review stay available while this builder remains open. Reopen Generate questions to continue or refresh status.' },
]);
const sectionDialog = mountSectionDialog(root);
const releaseGuard = registerWorkGuard(() => ({ dirty: dirty || conflict || sectionDialog.dirty() || proposalImport.work().dirty || topicGeneration.work().dirty, pending: saving || uploadPending || proposalImport.work().pending || topicGeneration.work().pending, uncertain: !!retryPayload || !!publication }));
root.dataset.activeSection = 'details';
renderList(); renderSections(); renderRubric(); updatePublish();
status(dirty ? 'Unsaved changes' : state.status === 'published' ? 'Published revision. Saving creates a new draft.' : 'Draft saved. Not published.');

return () => { mobileLayout.removeEventListener('change', placeSaveAction); proposalImport.dispose(); topicGeneration.dispose(); proposalDialogs.dispose(); sectionDialog.dispose(); lifetime.abort(); editors.forEach(instance=>instance.destroy()); releaseGuard(); };
}
