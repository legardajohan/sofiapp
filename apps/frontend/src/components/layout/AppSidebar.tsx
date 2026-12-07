import { ChevronLeft } from 'lucide-react';
import { NavLink, useLocation } from 'react-router-dom';
import { useAuthStore } from '@/stores/authStore';
import { LOCKED_NAV_TOOLTIP, navGroupsForRole } from '@/components/layout/nav-config';
import { SidebarUserBar } from '@/components/layout/SidebarUserBar';
import { SidebarLogo } from '@/components/layout/SidebarLogo';
import { cn } from '@/lib/utils';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  useSidebar,
} from '@/components/ui/sidebar';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

function SidebarCollapseTrigger(): React.ReactElement {
  const { state, toggleSidebar } = useSidebar();
  const collapsed = state === 'collapsed';

  return (
    <button
      type="button"
      onClick={toggleSidebar}
      aria-label={collapsed ? 'Expandir menú' : 'Colapsar menú'}
      className="absolute right-0 top-full z-20 flex h-6 w-6 -translate-y-1/2 translate-x-1/2 items-center justify-center rounded-full border border-sidebar-border bg-sidebar text-sidebar-foreground shadow-sm transition-colors duration-150 ease-out hover:bg-sidebar-accent hover:text-sidebar-accent-foreground active:scale-95"
    >
      <ChevronLeft
        className={cn('h-3.5 w-3.5 transition-transform duration-200 ease-out', collapsed && 'rotate-180')}
      />
    </button>
  );
}

export function AppSidebar({ locked = false }: { locked?: boolean }): React.ReactElement | null {
  const user = useAuthStore((s) => s.user);
  const location = useLocation();
  if (!user) return null;

  const groups = navGroupsForRole(user.rol, user.rolEmpresa, user.esPrincipal === true);

  function subActive(to: string): boolean {
    const [path, search] = to.split('?');
    if (location.pathname !== path) return false;
    // '/inbox' (Todos) solo está activo cuando no hay filtro en la URL.
    return search ? location.search === `?${search}` : location.search === '';
  }

  return (
    <Sidebar collapsible="icon">
      <div className="relative border-b border-sidebar-border">
        <SidebarHeader>
          <SidebarLogo />
        </SidebarHeader>
        <SidebarCollapseTrigger />
      </div>
      <SidebarContent>
        {groups.map((group) => (
          <SidebarGroup key={group.label}>
            <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
            <SidebarMenu>
              {group.items.map((item) => (
                <SidebarMenuItem key={item.to}>
                  {locked && !item.allowedWithoutSubscription ? (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        {/* Focusable wrapper: the inner button is aria-disabled (no pointer events in the
                            kit), so the wrapper receives hover and keyboard focus for the tooltip. */}
                        <span
                          tabIndex={0}
                          className="block cursor-not-allowed rounded-md outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring"
                        >
                          <SidebarMenuButton aria-disabled="true" tabIndex={-1}>
                            <item.icon />
                            <span>{item.label}</span>
                          </SidebarMenuButton>
                        </span>
                      </TooltipTrigger>
                      <TooltipContent side="right" align="center">
                        {LOCKED_NAV_TOOLTIP}
                      </TooltipContent>
                    </Tooltip>
                  ) : item.disabled ? (
                    <SidebarMenuButton disabled tooltip={`${item.label} (próximamente)`}>
                      <item.icon />
                      <span>{item.label}</span>
                    </SidebarMenuButton>
                  ) : (
                    <>
                      <SidebarMenuButton asChild tooltip={item.label}>
                        <NavLink to={item.to}>
                          <item.icon />
                          <span>{item.label}</span>
                        </NavLink>
                      </SidebarMenuButton>
                      {item.children && (
                        <SidebarMenuSub>
                          {item.children.map((sub) => (
                            <SidebarMenuSubItem key={sub.label}>
                              <SidebarMenuSubButton asChild isActive={subActive(sub.to)}>
                                <NavLink to={sub.to}>
                                  <sub.icon />
                                  <span>{sub.label}</span>
                                </NavLink>
                              </SidebarMenuSubButton>
                            </SidebarMenuSubItem>
                          ))}
                        </SidebarMenuSub>
                      )}
                    </>
                  )}
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroup>
        ))}
      </SidebarContent>
      <SidebarFooter>
        <SidebarUserBar showNotifications={!locked} />
      </SidebarFooter>
    </Sidebar>
  );
}
