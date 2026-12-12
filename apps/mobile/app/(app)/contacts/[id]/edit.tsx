import { useLocalSearchParams } from 'expo-router';
import type { ReactElement } from 'react';
import { ContactEditScreen } from '@/contacts/edit/contact-edit-screen';

export default function EditContact(): ReactElement {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ContactEditScreen key={id} contactId={id} />;
}
