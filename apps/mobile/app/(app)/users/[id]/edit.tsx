import { useLocalSearchParams } from 'expo-router';
import type { ReactElement } from 'react';
import { UserFormScreen } from '@/users/form/user-form-screen';

export default function EditUser(): ReactElement {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <UserFormScreen userId={id} />;
}
