export type PeopleFilter = { view: 'all' | 'admins'; search: string; page: number };
export const globalAdminsHref = '/platform/people?view=admins';

export function readPeopleFilter(params: URLSearchParams): PeopleFilter {
  const page = Number(params.get('page') ?? 1);
  return {
    view: params.get('view') === 'admins' ? 'admins' : 'all',
    search: (params.get('search') ?? '').slice(0, 120),
    page: Number.isInteger(page) && page >= 1 && page <= 100000 ? page : 1,
  };
}

// Carry only directory state, never an arbitrary return URL or account/client authority.
export function peopleDirectoryQuery(filter: PeopleFilter): string {
  const params = new URLSearchParams();
  if (filter.view === 'admins') params.set('view', filter.view);
  if (filter.search) params.set('search', filter.search);
  if (filter.page !== 1) params.set('page', String(filter.page));
  return params.size ? '?' + params.toString() : '';
}
