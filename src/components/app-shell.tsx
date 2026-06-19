import { Link, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import { LayoutDashboard, ClipboardList, Users, Settings, Moon, Sun, LogOut, Building2 } from "lucide-react";
import { useAuth, ROLE_LABEL } from "@/lib/auth-context";
import { useTheme } from "@/lib/theme";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Nav = { to: string; label: string; icon: typeof LayoutDashboard; roles?: string[] };

const NAV: Nav[] = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/reviews", label: "Reviews", icon: ClipboardList },
  { to: "/employees", label: "Employees", icon: Users, roles: ["manager", "coordinator", "director", "md"] },
  { to: "/admin", label: "Admin", icon: Settings, roles: ["md", "director"] },
];

export function AppShell() {
  const { profile, primaryRole, signOut } = useAuth();
  const { theme, toggle } = useTheme();
  const navigate = useNavigate();
  const path = useRouterState({ select: s => s.location.pathname });

  const visible = NAV.filter(n => !n.roles || (primaryRole && n.roles.includes(primaryRole)));

  return (
    <div className="min-h-screen flex bg-background">
      <aside className="hidden md:flex w-60 flex-col bg-sidebar text-sidebar-foreground border-r border-sidebar-border">
        <div className="px-5 py-5 flex items-center gap-2 border-b border-sidebar-border">
          <div className="size-8 rounded-md bg-sidebar-primary grid place-items-center">
            <Building2 className="size-4 text-sidebar-primary-foreground" />
          </div>
          <div>
            <div className="font-semibold tracking-tight">PMS</div>
            <div className="text-xs opacity-70">Performance</div>
          </div>
        </div>
        <nav className="flex-1 p-3 space-y-1">
          {visible.map(n => {
            const active = path === n.to || (n.to !== "/dashboard" && path.startsWith(n.to));
            return (
              <Link key={n.to} to={n.to}
                className={cn(
                  "flex items-center gap-3 px-3 py-2 rounded-md text-sm transition-colors",
                  active ? "bg-sidebar-accent text-sidebar-accent-foreground" : "hover:bg-sidebar-accent/60"
                )}>
                <n.icon className="size-4" /> {n.label}
              </Link>
            );
          })}
        </nav>
        <div className="p-3 border-t border-sidebar-border">
          <div className="px-2 py-2 text-xs">
            <div className="font-medium truncate">{profile?.full_name}</div>
            <div className="opacity-70 truncate">{primaryRole && ROLE_LABEL[primaryRole]}</div>
          </div>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-14 border-b bg-card flex items-center justify-between px-4 md:px-6">
          <div className="md:hidden font-semibold">PMS</div>
          <div className="flex-1" />
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="icon" onClick={toggle} aria-label="Toggle theme">
              {theme === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />}
            </Button>
            <Button variant="ghost" size="sm" onClick={async () => { await signOut(); navigate({ to: "/auth" }); }}>
              <LogOut className="size-4 mr-2" /> Sign out
            </Button>
          </div>
        </header>
        <main className="flex-1 p-4 md:p-8 overflow-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
