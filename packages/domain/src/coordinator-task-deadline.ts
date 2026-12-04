// Static SQL fragments for task alias t and enrolment alias e. `now` is a trusted
// SQL expression (or a bound parameter in tests), never client-supplied SQL.
export function coordinatorTaskDeadline(now = 'now()') {
  const deadline = `(CASE WHEN t.due_date IS NOT NULL
    THEN (t.due_date + 1)::timestamp AT TIME ZONE e.timezone ELSE t.due_at END)`;
  const overdue = `(t.completed_at IS NULL AND CASE WHEN t.due_date IS NOT NULL
    THEN t.due_date < (${now} AT TIME ZONE e.timezone)::date
    ELSE t.due_at < ${now} END)`;
  const soon = `(t.completed_at IS NULL AND NOT ${overdue}
    AND ${deadline} < (${now} + interval '7 days'))`;
  return { deadline, overdue, soon };
}
