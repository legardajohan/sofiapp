import type { ReactElement } from 'react';
import { UsersScreen } from '@/users/users-screen';

// MOB-18: replaces MOB-10's placeholder. The «Más» entry and the deletion-request push still
// point to `/users`.
export default function Users(): ReactElement {
  return <UsersScreen />;
}
