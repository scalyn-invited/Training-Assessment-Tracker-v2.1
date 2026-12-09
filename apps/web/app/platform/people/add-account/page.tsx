import AccountManagement from '../../../components/account-management';
import {
  peopleDirectoryQuery,
  readPeopleFilter,
} from '../../../components/people-directory-navigation';

export default async function AddAccountPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const supplied = await searchParams;
  const params = new URLSearchParams();
  for (const key of ['view', 'search', 'page']) {
    const value = supplied[key];
    if (typeof value === 'string') params.set(key, value);
  }
  const backHref = '/platform/people' + peopleDirectoryQuery(readPeopleFilter(params));
  return <AccountManagement platform backHref={backHref} />;
}
