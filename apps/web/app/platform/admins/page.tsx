import { redirect } from 'next/navigation';
import { globalAdminsHref } from '../../components/people-directory-navigation';

export default function AdminsPage() {
  redirect(globalAdminsHref);
}
