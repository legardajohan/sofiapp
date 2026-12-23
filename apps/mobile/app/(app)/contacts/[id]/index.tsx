import { useLocalSearchParams } from 'expo-router';
import type { ReactElement } from 'react';
import { ContactScreen } from '@/contacts/contact-screen';

export default function Contact(): ReactElement {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ContactScreen key={id} contactId={id} />;
}
