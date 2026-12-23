import { createContactsHooks, type ContactsHooks } from '@sofiapp/api-client';
import { contactsApi } from '@/lib/api';

// MOB-12: the same contact card hooks as the web, over the Bearer transport.
export const contactsHooks: ContactsHooks = createContactsHooks(contactsApi);
