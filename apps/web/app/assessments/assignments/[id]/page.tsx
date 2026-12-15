import { AssessmentResponse } from '../../../components/assessment-response';
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ result?: string; completed?: string }>;
}) {
  const { id } = await params;
  const { result, completed } = await searchParams;
  return <AssessmentResponse id={id} result={result} completed={completed} />;
}
