import { AssessmentResponse } from '../../../components/assessment-response';
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ result?: string }>;
}) {
  const { id } = await params;
  return <AssessmentResponse id={id} result={(await searchParams).result} />;
}
