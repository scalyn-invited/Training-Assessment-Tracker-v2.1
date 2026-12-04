import { AssignmentForm } from '../../components/assignment-form';

export default async function AssignTaskPage({
  searchParams,
}: {
  searchParams: Promise<{ task?: string; clientId?: string }>;
}) {
  const params = await searchParams;
  return (
    <AssignmentForm definition="" task={params.task ?? ''} sourceClient={params.clientId ?? ''} />
  );
}
