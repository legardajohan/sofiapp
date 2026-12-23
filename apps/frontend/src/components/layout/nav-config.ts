import {
  ArrowRightLeft,
  BarChart3,
  BookText,
  CalendarClock,
  ClipboardList,
  Bot,
  Building2,
  Columns3,
  CreditCard,
  FileStack,
  Inbox,
  Landmark,
  LineChart,
  MessageCircleQuestion,
  MessageSquareText,
  Megaphone,
  Package,
  PieChart,
  ReceiptText,
  PackageSearch,
  Clock,
  FlaskConical,
  ScanSearch,
  Sparkles,
  Tags,
  Target,
  UserCheck,
  Users,
  UserX,
  Wallet,
  Workflow,
  Flag,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { RolEmpresa, UserRol } from '@/stores/authStore';
import {
  SETTINGS_ROLES,
  SENSITIVE_DATA_ROLES,
  USER_MANAGEMENT_ROLES,
  REPORTS_ROLES,
} from '@sofiapp/core';

export const LOCKED_NAV_TOOLTIP = 'Activa tu plan para usar esta sección';

export interface NavSubItem {
  label: string;
  to: string;
  icon: LucideIcon;
}

export interface NavItem {
  label: string;
  to: string;
  icon: LucideIcon;
  roles: UserRol[];
  /**
   * Restringe el ítem a estos roles de empresa (AUTH-04, ADR 0017). Es solo ocultar; la ruta y el
   * API deciden.
   */
  rolesEmpresa?: readonly RolEmpresa[];
  /** Principal user of the company only (AUTH-05). Hide-only; the API decides. */
  soloPrincipal?: boolean;
  /** Stays usable while the tenant has no current subscription (ADR 0025 §6). Billing only. */
  allowedWithoutSubscription?: boolean;
  disabled?: boolean;
  children?: NavSubItem[];
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

export const navGroups: NavGroup[] = [
  {
    label: 'Superadmin',
    items: [
      { label: 'Empresas', to: '/admin/tenants', icon: Building2, roles: ['superadmin'] },
      { label: 'Planes', to: '/admin/plans', icon: CreditCard, roles: ['superadmin'] },
      { label: 'Integración de pagos', to: '/admin/billing', icon: Landmark, roles: ['superadmin'] },
      { label: 'Facturas DIAN', to: '/admin/invoices', icon: ReceiptText, roles: ['superadmin'] },
      { label: 'Ingresos', to: '/admin/revenue', icon: Wallet, roles: ['superadmin'] },
      {
        label: 'Métricas globales',
        to: '/admin/metrics',
        icon: LineChart,
        roles: ['superadmin'],
      },
    ],
  },
  {
    label: 'Operación',
    items: [
      {
        label: 'Bandeja omnicanal',
        to: '/inbox',
        icon: Inbox,
        roles: ['admin'],
        children: [
          { label: 'Todos', to: '/inbox', icon: Inbox },
          { label: 'Míos', to: '/inbox?filtro=mios', icon: UserCheck },
          { label: 'Sin asignar', to: '/inbox?filtro=sin_asignar', icon: UserX },
          { label: 'Sofi activa', to: '/inbox?filtro=sofi', icon: Sparkles },
        ],
      },
      { label: 'Leads', to: '/leads', icon: Target, roles: ['admin'] },
      { label: 'Flujos', to: '/flows', icon: Workflow, roles: ['admin'], rolesEmpresa: SETTINGS_ROLES },
      { label: 'Etapas del embudo', to: '/etapas', icon: Columns3, roles: ['admin'], rolesEmpresa: SETTINGS_ROLES },
      // HU-PDF-02: inmediatamente debajo del embudo. Muestra el texto de las notas, así que lleva
      // el mismo gate de rol de empresa que leerlas (SENSITIVE_DATA_ROLES).
      {
        label: 'Organizador',
        to: '/organizador',
        // Mismo ícono que la columna Pendientes del embudo: es la misma lista, vista completa.
        icon: ClipboardList,
        roles: ['admin'],
        rolesEmpresa: SENSITIVE_DATA_ROLES,
      },
      { label: 'Etiquetas', to: '/etiquetas', icon: Tags, roles: ['admin'], rolesEmpresa: SETTINGS_ROLES },
      {
        label: 'Clientes',
        to: '/clientes',
        icon: Users,
        roles: ['admin'],
        disabled: true,
      },
      { label: 'Campañas', to: '/campanas', icon: Megaphone, roles: ['admin'], rolesEmpresa: SETTINGS_ROLES },
    ],
  },
  {
    label: 'Reportes',
    items: [
      {
        label: 'Productividad por asesor',
        to: '/reports/advisors',
        icon: BarChart3,
        roles: ['admin'],
        rolesEmpresa: REPORTS_ROLES,
      },
      {
        label: 'Tasa de escalamiento',
        to: '/reports/handoff-rate',
        icon: PieChart,
        roles: ['admin'],
        rolesEmpresa: REPORTS_ROLES,
      },
      {
        label: 'Productos más consultados',
        to: '/reports/top-products',
        icon: PackageSearch,
        roles: ['admin'],
        rolesEmpresa: REPORTS_ROLES,
      },
      {
        label: 'Horas pico',
        to: '/reports/peak-hours',
        icon: Clock,
        roles: ['admin'],
        rolesEmpresa: REPORTS_ROLES,
      },
    ],
  },
  {
    label: 'Configuración',
    items: [
      {
        label: 'WhatsApp',
        to: '/settings/channels/whatsapp',
        icon: MessageSquareText,
        roles: ['admin'],
        rolesEmpresa: SETTINGS_ROLES,
      },
      {
        label: 'Plantillas',
        to: '/settings/templates',
        icon: FileStack,
        roles: ['admin'],
        rolesEmpresa: SETTINGS_ROLES,
      },
      {
        label: 'Base de Conocimiento',
        to: '/settings/knowledge',
        icon: BookText,
        roles: ['admin'],
        rolesEmpresa: SETTINGS_ROLES,
        children: [
          { label: 'Documentos', to: '/settings/knowledge', icon: BookText },
          {
            label: 'Preguntas frecuentes',
            to: '/settings/knowledge/faqs',
            icon: MessageCircleQuestion,
          },
          {
            label: 'Fuentes / Contexto',
            to: '/settings/knowledge/context',
            icon: ScanSearch,
          },
        ],
      },
      {
        // Con hijos, como "Conocimiento": la transferencia a un asesor es comportamiento del
        // asistente, no una sección aparte. Agruparla aquí evita que "Configuración" siga
        // creciendo a lo ancho con conceptos que en la cabeza del admin son el mismo.
        label: 'Asistente IA',
        to: '/settings/assistant',
        icon: Bot,
        roles: ['admin'],
        rolesEmpresa: SETTINGS_ROLES,
        children: [
          { label: 'Comportamiento', to: '/settings/assistant', icon: Bot },
          { label: 'Probar asistente', to: '/settings/assistant/test', icon: FlaskConical },
          {
            label: 'Transferencia a un asesor',
            to: '/settings/assistant/handoff',
            icon: ArrowRightLeft,
          },
          { label: 'Reportes', to: '/settings/assistant/reports', icon: Flag },
        ],
      },
      {
        label: 'Horarios de envío',
        to: '/settings/send-hours',
        icon: CalendarClock,
        roles: ['admin'],
        rolesEmpresa: SETTINGS_ROLES,
      },
      // AUTH-04: el administrador gestiona a todos; el coordinador, solo a su equipo.
      {
        label: 'Usuarios',
        to: '/settings/users',
        icon: Users,
        roles: ['admin'],
        rolesEmpresa: USER_MANAGEMENT_ROLES,
      },
      // HU-BILL-02: billing belongs to the account owner (principal user), not to any admin.
      { label: 'Facturación', to: '/settings/billing', icon: CreditCard, roles: ['admin'], soloPrincipal: true, allowedWithoutSubscription: true },
      { label: 'Catálogo', to: '/catalogo', icon: Package, roles: ['admin'], disabled: true },
    ],
  },
];

function visiblePara(item: NavItem, rol: UserRol, rolEmpresa?: RolEmpresa, esPrincipal = false): boolean {
  if (!item.roles.includes(rol)) return false;
  if (item.soloPrincipal && !esPrincipal) return false;
  return !item.rolesEmpresa || (!!rolEmpresa && item.rolesEmpresa.includes(rolEmpresa));
}

export function navGroupsForRole(rol: UserRol, rolEmpresa?: RolEmpresa, esPrincipal = false): NavGroup[] {
  return navGroups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => visiblePara(item, rol, rolEmpresa, esPrincipal)),
    }))
    .filter((group) => group.items.length > 0);
}
