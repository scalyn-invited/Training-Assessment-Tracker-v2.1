import type { Context } from './auth-ui';

export function learningWorkspace(context: Context | null) {
  if (!context?.client) return 'member';
  if (context.canAdmin && !context.user?.global_admin) return 'admin';
  return context.canCoordinate ? 'coordinator' : 'member';
}
