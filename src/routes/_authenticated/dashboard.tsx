import { createFileRoute } from "@tanstack/react-router";
import { useAuth } from "@/lib/auth-context";
import { EmployeeDashboard } from "@/components/dashboards/employee-dashboard";
import { ManagerDashboard } from "@/components/dashboards/manager-dashboard";
import { DirectorDashboard } from "@/components/dashboards/director-dashboard";
import { MDDashboard } from "@/components/dashboards/md-dashboard";

export const Route = createFileRoute("/_authenticated/dashboard")({
  component: DashboardRouter,
});

function DashboardRouter() {
  const { primaryRole } = useAuth();
  if (primaryRole === "md") return <MDDashboard />;
  if (primaryRole === "director") return <DirectorDashboard />;
  if (primaryRole === "manager" || primaryRole === "coordinator") return <ManagerDashboard />;
  return <EmployeeDashboard />;
}
