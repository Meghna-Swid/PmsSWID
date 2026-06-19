import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { fetchAllSubmittedAnswers, weightedScore, byReviewee } from "@/lib/scoring";
import { PageHeader, scoreColor } from "@/components/dashboard-bits";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useState } from "react";
import { useAuth } from "@/lib/auth-context";

export const Route = createFileRoute("/_authenticated/employees")({
  component: EmployeesPage,
});

function EmployeesPage() {
  const { primaryRole } = useAuth();
  const [q, setQ] = useState("");
  const { data: profiles = [] } = useQuery({
    queryKey: ["profiles-all"], queryFn: async () => (await supabase.from("profiles").select("*").order("full_name")).data ?? [],
  });
  const { data: departments = [] } = useQuery({
    queryKey: ["departments"], queryFn: async () => (await supabase.from("departments").select("*")).data ?? [],
  });
  const { data: answers = [] } = useQuery({
    queryKey: ["answers-all"], queryFn: fetchAllSubmittedAnswers,
  });
  const deptName = (id: string | null) => departments.find((d: any) => d.id === id)?.name ?? "—";
  const perPerson = byReviewee(answers);
  const filtered = profiles.filter((p: any) =>
    !q || p.full_name.toLowerCase().includes(q.toLowerCase()) || p.employee_id.toLowerCase().includes(q.toLowerCase()));

  const canReviewAnyone = primaryRole === "md";

  return (
    <div>
      <PageHeader title="Employees" subtitle="Directory and performance snapshot" />
      <div className="mb-4 max-w-sm">
        <Input placeholder="Search by name or employee ID" value={q} onChange={e => setQ(e.target.value)} />
      </div>
      <Card>
        <CardHeader><CardTitle>{filtered.length} employees</CardTitle></CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-xs text-muted-foreground border-b">
                <tr>
                  <th className="text-left py-2">Employee ID</th>
                  <th className="text-left">Name</th>
                  <th className="text-left">Department</th>
                  <th className="text-left">Designation</th>
                  <th className="text-left">Status</th>
                  <th className="text-right">Score</th>
                  {canReviewAnyone && <th />}
                </tr>
              </thead>
              <tbody>
                {filtered.map((p: any) => {
                  const score = weightedScore(perPerson[p.id] ?? []);
                  return (
                    <tr key={p.id} className="border-b last:border-0">
                      <td className="py-2">{p.employee_id}</td>
                      <td className="font-medium">{p.full_name}</td>
                      <td>{deptName(p.department_id)}</td>
                      <td>{p.designation ?? "—"}</td>
                      <td className="capitalize">{p.status}</td>
                      <td className={`text-right ${scoreColor(score ?? 0)}`}>{score ? score.toFixed(2) : "—"}</td>
                      {canReviewAnyone && (
                        <td className="text-right">
                          <Link to="/reviews/$revieweeId" params={{ revieweeId: p.id }}>
                            <Button size="sm" variant="outline">Review</Button>
                          </Link>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
