import type { ReactElement } from 'react';
import { TagsScreen } from '@/tags/tags-screen';

// MOB-15: replaces MOB-10's placeholder. The «Más» entry still points to `/tags`.
export default function Tags(): ReactElement {
  return <TagsScreen />;
}
