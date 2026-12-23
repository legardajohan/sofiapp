import type { Href } from 'expo-router';
import {
  BarChart3,
  Bot,
  Filter,
  Layers,
  Megaphone,
  Settings,
  Tag,
  Users,
  type LucideIcon,
} from 'lucide-react-native';
import {
  REPORTS_ROLES,
  SETTINGS_ROLES,
  USER_MANAGEMENT_ROLES,
  hasCompanyRole,
} from '@sofiapp/core';
import type { CompanyRole, UserRole } from '@sofiapp/shared/auth';

// MOB-10 D3: twin of the web's `nav-config.ts`. Every entry of «Más» declares who sees it with the
// same `@sofiapp/core` constants; no screen decides its own visibility. Hiding is UX only: the route
// and the API decide. Nothing that sells or charges ever gets an entry (apps/mobile/CLAUDE.md §3).

export type MoreEntryKey =
  | 'pipeline'
  | 'stages'
  | 'tags'
  | 'campaigns'
  | 'reports'
  | 'users'
  | 'assistant-reports'
  | 'settings';

export interface MoreEntry {
  key: MoreEntryKey;
  label: string;
  href: Href;
  icon: LucideIcon;
  /** Company roles that see it; without it, every company user. */
  rolesEmpresa?: readonly CompanyRole[];
}

export const MORE_ENTRIES: readonly MoreEntry[] = [
  // The board lives in the Leads tab: opening it there keeps the tab bar (see `more-screen.tsx`).
  { key: 'pipeline', label: 'Embudo', href: '/leads', icon: Filter },
  { key: 'stages', label: 'Etapas', href: '/stages', icon: Layers, rolesEmpresa: SETTINGS_ROLES },
  { key: 'tags', label: 'Etiquetas', href: '/tags', icon: Tag, rolesEmpresa: SETTINGS_ROLES },
  { key: 'campaigns', label: 'Campañas', href: '/campaigns', icon: Megaphone, rolesEmpresa: SETTINGS_ROLES },
  { key: 'reports', label: 'Reportes', href: '/reports', icon: BarChart3, rolesEmpresa: REPORTS_ROLES },
  { key: 'users', label: 'Usuarios', href: '/users', icon: Users, rolesEmpresa: USER_MANAGEMENT_ROLES },
  {
    key: 'assistant-reports',
    label: 'Asistente IA › Reportes',
    href: '/assistant-reports',
    icon: Bot,
    rolesEmpresa: SETTINGS_ROLES,
  },
  { key: 'settings', label: 'Ajustes', href: '/settings', icon: Settings },
];

type RoleUser = { rol: UserRole; rolEmpresa?: CompanyRole } | null;

/** The entries of «Más» this user may see, in order. Only company users have the app. */
export function moreEntriesFor(user: RoleUser): MoreEntry[] {
  if (!user || user.rol !== 'admin') return [];
  return MORE_ENTRIES.filter((entry) => !entry.rolesEmpresa || hasCompanyRole(user, entry.rolesEmpresa));
}
