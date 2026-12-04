import { beforeAll, afterAll, it, expect } from 'vitest';
import { testDatabase } from './helpers.js';
import { coordinatorTaskDeadline } from '../packages/domain/src/coordinator-task-deadline.js';
import { formatTaskDueDate } from '../packages/contracts/src/task-deadline.js';

let instance: Awaited<ReturnType<typeof testDatabase>>;
beforeAll(async () => {
  instance = await testDatabase({ port: 55492, migrate: false });
});
afterAll(async () => {
  await instance?.close();
});
const expressions = coordinatorTaskDeadline('$1::timestamptz');
it.each([
  [
    'before instant',
    '2026-11-23T08:59:59.999Z',
    '2026-11-23T09:00:00Z',
    null,
    'Asia/Manila',
    null,
    false,
    true,
  ],
  [
    'at instant',
    '2026-11-23T09:00:00Z',
    '2026-11-23T09:00:00Z',
    null,
    'Asia/Manila',
    null,
    false,
    true,
  ],
  [
    'after instant',
    '2026-11-23T09:00:00.001Z',
    '2026-11-23T09:00:00Z',
    null,
    'Asia/Manila',
    null,
    true,
    false,
  ],
  [
    'due date still current',
    '2026-11-23T15:59:59.999Z',
    null,
    '2026-11-23',
    'Asia/Manila',
    null,
    false,
    true,
  ],
  [
    'due date ended locally',
    '2026-11-23T16:00:00Z',
    null,
    '2026-11-23',
    'Asia/Manila',
    null,
    true,
    false,
  ],
  [
    'UTC next day but local due date',
    '2026-11-24T07:59:59Z',
    null,
    '2026-11-23',
    'America/Los_Angeles',
    null,
    false,
    true,
  ],
  [
    'spring DST due day',
    '2026-03-09T03:59:59Z',
    null,
    '2026-03-08',
    'America/New_York',
    null,
    false,
    true,
  ],
  [
    'spring DST next day',
    '2026-03-09T04:00:00Z',
    null,
    '2026-03-08',
    'America/New_York',
    null,
    true,
    false,
  ],
  [
    'fall DST due day',
    '2026-11-02T04:59:59Z',
    null,
    '2026-11-01',
    'America/New_York',
    null,
    false,
    true,
  ],
  [
    'fall DST next day',
    '2026-11-02T05:00:00Z',
    null,
    '2026-11-01',
    'America/New_York',
    null,
    true,
    false,
  ],
  [
    'completed timed task',
    '2026-11-24T00:00:00Z',
    '2026-11-23T09:00:00Z',
    null,
    'UTC',
    '2026-11-23T08:00:00Z',
    false,
    false,
  ],
  [
    'completed date task',
    '2026-11-24T00:00:00Z',
    null,
    '2026-11-22',
    'UTC',
    '2026-11-23T08:00:00Z',
    false,
    false,
  ],
  [
    'seven day window end',
    '2026-11-23T09:00:00Z',
    '2026-11-30T09:00:00Z',
    null,
    'UTC',
    null,
    false,
    false,
  ],
] as const)('%s', async (_name, now, dueAt, dueDate, timezone, completedAt, overdue, soon) => {
  const result = await instance.db.pool.query(
    `WITH t AS (SELECT $2::timestamptz due_at,$3::date due_date,$4::timestamptz completed_at),
    e AS (SELECT $5::text timezone) SELECT ${expressions.overdue} overdue,${expressions.soon} soon FROM t CROSS JOIN e`,
    [now, dueAt, dueDate, completedAt, timezone],
  );
  expect(result.rows[0]).toEqual({ overdue, soon });
});
it('formats dates explicitly in the enrolment zone and preserves date-only values', () => {
  expect(formatTaskDueDate({ due_at: '2026-11-23T23:30:00Z', timezone: 'Asia/Manila' })).toBe(
    '24 Nov 2026',
  );
  expect(
    formatTaskDueDate({ due_at: '2026-11-23T00:30:00Z', timezone: 'America/Los_Angeles' }),
  ).toBe('22 Nov 2026');
  expect(
    formatTaskDueDate({
      due_at: '2026-11-24T08:00:00Z',
      due_date: '2026-11-23',
      timezone: 'America/Los_Angeles',
    }),
  ).toBe('23 Nov 2026');
});
