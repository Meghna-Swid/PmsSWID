import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth, ROLE_LABEL, type AppRole } from "@/lib/auth-context";
import { PageHeader } from "@/components/dashboard-bits";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useState } from "react";
import { toast } from "sonner";
import { Loader2, Trash2, UserPlus, Plus } from "lucide-react";

export const Route = createFileRoute("/_authenticated/admin")({
  component: AdminPage,
});

const ROLES: AppRole[] = ["employee", "manager", "coordinator", "director", "md"];

function AdminPage() {
  const { primaryRole } = useAuth();
  if (primaryRole !== "md" && primaryRole !== "director") {
    return <div className="text-sm text-muted-foreground">You don't have access to the admin console.</div>;
  }
  return (
    <div>
      <PageHeader title="Admin" subtitle="Manage departments, users, and roles" />
      <Tabs defaultValue="users">
        <TabsList>
          <TabsTrigger value="users">Users</TabsTrigger>
          <TabsTrigger value="departments">Departments</TabsTrigger>
          {primaryRole === "md" && <TabsTrigger value="audit">Audit log</TabsTrigger>}
        </TabsList>
        <TabsContent value="users" className="mt-4"><UsersTab /></TabsContent>
        <TabsContent value="departments" className="mt-4"><DepartmentsTab /></TabsContent>
        {primaryRole === "md" && <TabsContent value="audit" className="mt-4"><AuditTab /></TabsContent>}
      </Tabs>
    </div>
  );
}

function UsersTab() {
  const { primaryRole } = useAuth();
  const qc = useQueryClient();
  const { data: profiles = [] } = useQuery({
    queryKey: ["profiles-all"], queryFn: async () => (await supabase.from("profiles").select("*").order("full_name")).data ?? [],
  });
  const { data: departments = [] } = useQuery({
    queryKey: ["departments"], queryFn: async () => (await supabase.from("departments").select("*")).data ?? [],
  });
  const { data: rolesData = [] } = useQuery({
    queryKey: ["all-roles"], queryFn: async () => (await supabase.from("user_roles").select("*")).data ?? [],
  });
  const roleOf = (uid: string) => (rolesData.find((r: any) => r.user_id === uid)?.role ?? "—") as string;
  const deptName = (id: string | null) => departments.find((d: any) => d.id === id)?.name ?? "—";

  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ email: "", password: "", full_name: "", employee_id: "", department_id: "", designation: "", reporting_manager_id: "", role: "employee" as AppRole });
  const [busy, setBusy] = useState(false);

  const createUser = async () => {
    setBusy(true);
    try {
      const { error } = await supabase.functions.invoke("admin-users", {
        body: { action: "create_user", ...form, department_id: form.department_id || null, reporting_manager_id: form.reporting_manager_id || null },
      });
      if (error) throw error;
      toast.success("User created");
      setOpen(false);
      qc.invalidateQueries({ queryKey: ["profiles-all"] });
      qc.invalidateQueries({ queryKey: ["all-roles"] });
    } catch (e: any) {
      toast.error(e.message ?? "Failed");
    } finally { setBusy(false); }
  };

  const changeRole = async (user_id: string, role: AppRole) => {
    const { error } = await supabase.functions.invoke("admin-users", { body: { action: "update_role", user_id, role } });
    if (error) toast.error(error.message); else { toast.success("Role updated"); qc.invalidateQueries({ queryKey: ["all-roles"] }); }
  };
  const removeUser = async (user_id: string) => {
    if (!confirm("Delete this user permanently?")) return;
    const { error } = await supabase.functions.invoke("admin-users", { body: { action: "delete_user", user_id } });
    if (error) toast.error(error.message); else { toast.success("User deleted"); qc.invalidateQueries({ queryKey: ["profiles-all"] }); }
  };

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle>Users ({profiles.length})</CardTitle>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild><Button size="sm"><UserPlus className="size-4 mr-2" />New user</Button></DialogTrigger>
          <DialogContent className="max-w-lg">
            <DialogHeader><DialogTitle>Create user</DialogTitle></DialogHeader>
            <div className="grid gap-3">
              {[
                ["full_name", "Full name", "text"],
                ["employee_id", "Employee ID", "text"],
                ["email", "Email", "email"],
                ["password", "Initial password", "password"],
                ["designation", "Designation", "text"],
              ].map(([k, lbl, type]) => (
                <div key={k} className="grid gap-1.5">
                  <Label>{lbl}</Label>
                  <Input type={type} value={(form as any)[k]} onChange={e => setForm({ ...form, [k]: e.target.value })} />
                </div>
              ))}
              <div className="grid gap-1.5">
                <Label>Department</Label>
                <Select value={form.department_id} onValueChange={v => setForm({ ...form, department_id: v })}>
                  <SelectTrigger><SelectValue placeholder="Pick department" /></SelectTrigger>
                  <SelectContent>{departments.map((d: any) => <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="grid gap-1.5">
                <Label>Reporting manager</Label>
                <Select value={form.reporting_manager_id} onValueChange={v => setForm({ ...form, reporting_manager_id: v })}>
                  <SelectTrigger><SelectValue placeholder="None" /></SelectTrigger>
                  <SelectContent>{profiles.map((p: any) => <SelectItem key={p.id} value={p.id}>{p.full_name}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="grid gap-1.5">
                <Label>Role</Label>
                <Select value={form.role} onValueChange={v => setForm({ ...form, role: v as AppRole })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{ROLES.map(r => <SelectItem key={r} value={r}>{ROLE_LABEL[r]}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <Button onClick={createUser} disabled={busy}>{busy && <Loader2 className="size-4 mr-2 animate-spin" />}Create</Button>
            </div>
          </DialogContent>
        </Dialog>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-xs text-muted-foreground border-b">
              <tr><th className="text-left py-2">ID</th><th className="text-left">Name</th><th className="text-left">Email</th><th className="text-left">Department</th><th className="text-left">Role</th><th /></tr>
            </thead>
            <tbody>
              {profiles.map((p: any) => (
                <tr key={p.id} className="border-b last:border-0">
                  <td className="py-2">{p.employee_id}</td>
                  <td className="font-medium">{p.full_name}</td>
                  <td>{p.email}</td>
                  <td>{deptName(p.department_id)}</td>
                  <td>
                    {primaryRole === "md" ? (
                      <Select value={roleOf(p.id)} onValueChange={v => changeRole(p.id, v as AppRole)}>
                        <SelectTrigger className="h-8 w-36"><SelectValue /></SelectTrigger>
                        <SelectContent>{ROLES.map(r => <SelectItem key={r} value={r}>{ROLE_LABEL[r]}</SelectItem>)}</SelectContent>
                      </Select>
                    ) : (
                      <span className="capitalize">{roleOf(p.id)}</span>
                    )}
                  </td>
                  <td className="text-right">
                    {primaryRole === "md" && (
                      <Button variant="ghost" size="icon" onClick={() => removeUser(p.id)} aria-label="Delete">
                        <Trash2 className="size-4 text-destructive" />
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}

function DepartmentsTab() {
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const { data: departments = [] } = useQuery({
    queryKey: ["departments"], queryFn: async () => (await supabase.from("departments").select("*").order("name")).data ?? [],
  });
  const add = async () => {
    if (!name.trim()) return;
    const { error } = await supabase.from("departments").insert({ name: name.trim() });
    if (error) toast.error(error.message); else { setName(""); qc.invalidateQueries({ queryKey: ["departments"] }); }
  };
  const remove = async (id: string) => {
    if (!confirm("Delete this department?")) return;
    const { error } = await supabase.from("departments").delete().eq("id", id);
    if (error) toast.error(error.message); else qc.invalidateQueries({ queryKey: ["departments"] });
  };
  return (
    <Card>
      <CardHeader><CardTitle>Departments</CardTitle></CardHeader>
      <CardContent>
        <div className="flex gap-2 mb-4">
          <Input placeholder="New department name" value={name} onChange={e => setName(e.target.value)} className="max-w-sm" />
          <Button onClick={add}><Plus className="size-4 mr-2" />Add</Button>
        </div>
        <ul className="divide-y">
          {departments.map((d: any) => (
            <li key={d.id} className="py-2 flex items-center justify-between">
              <span>{d.name}</span>
              <Button variant="ghost" size="icon" onClick={() => remove(d.id)}><Trash2 className="size-4 text-destructive" /></Button>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

function AuditTab() {
  const { data: logs = [] } = useQuery({
    queryKey: ["audit-logs"],
    queryFn: async () => (await supabase.from("audit_logs").select("*").order("created_at", { ascending: false }).limit(200)).data ?? [],
  });
  return (
    <Card>
      <CardHeader><CardTitle>Audit log</CardTitle></CardHeader>
      <CardContent>
        {logs.length === 0 ? <p className="text-sm text-muted-foreground">No entries yet.</p> : (
          <table className="w-full text-sm">
            <thead className="text-xs text-muted-foreground border-b">
              <tr><th className="text-left py-2">When</th><th className="text-left">Actor</th><th className="text-left">Action</th><th className="text-left">Target</th></tr>
            </thead>
            <tbody>
              {logs.map((l: any) => (
                <tr key={l.id} className="border-b last:border-0">
                  <td className="py-2 text-xs">{new Date(l.created_at).toLocaleString()}</td>
                  <td className="font-mono text-xs">{l.actor_id?.slice(0, 8)}</td>
                  <td>{l.action}</td>
                  <td className="font-mono text-xs">{l.target_id?.slice(0, 8)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </CardContent>
    </Card>
  );
}
