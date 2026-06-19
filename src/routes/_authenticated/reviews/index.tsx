import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/lib/auth-context";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/dashboard-bits";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";

export const Route = createFileRoute("/_authenticated/reviews/")({
  component: ReviewsList,
});

function ReviewsList() {
  const { profile, primaryRole } = useAuth();
  const now = new Date();
  const period_month = now.getMonth() + 1;
  const period_year = now.getFullYear();

  // People I can review: same-dept employees + my direct reports (for managers).
  const { data: reviewables = [] } = useQuery({
    queryKey: ["reviewables", profile?.id, primaryRole],
    enabled: !!profile,
    queryFn: async () => {
      const queries: any[] = [];
      if (profile!.department_id) {
        queries.push(supabase.from("profiles").select("*")
          .eq("department_id", profile!.department_id).neq("id", profile!.id).eq("status", "active"));
      }
      if (primaryRole && primaryRole !== "employee") {
        // management can review their direct reports + (md) everyone
        if (primaryRole === "md") {
          queries.push(supabase.from("profiles").select("*").neq("id", profile!.id).eq("status", "active"));
        } else {
          queries.push(supabase.from("profiles").select("*").eq("reporting_manager_id", profile!.id).eq("status", "active"));
        }
      }
      const results = await Promise.all(queries);
      const map = new Map<string, any>();
      for (const r of results) for (const p of (r.data ?? [])) map.set(p.id, p);
      return Array.from(map.values());
    },
  });

  const { data: thisPeriod = [] } = useQuery({
    queryKey: ["my-reviews-period", profile?.id, period_month, period_year],
    enabled: !!profile,
    queryFn: async () => (await supabase.from("reviews").select("*")
      .eq("reviewer_id", profile!.id).eq("period_month", period_month).eq("period_year", period_year)).data ?? [],
  });

  const { data: mineGiven = [] } = useQuery({
    queryKey: ["mine-given", profile?.id],
    enabled: !!profile,
    queryFn: async () => (await supabase.from("reviews").select(`*, reviewee:profiles!reviews_reviewee_id_fkey(full_name)`)
      .eq("reviewer_id", profile!.id).order("created_at", { ascending: false }).limit(50)).data ?? [],
  });

  const submittedIds = new Set(thisPeriod.filter((r: any) => r.status === "submitted").map((r: any) => r.reviewee_id));
  const draftMap: Record<string, any> = {};
  thisPeriod.forEach((r: any) => { if (r.status === "draft") draftMap[r.reviewee_id] = r; });

  return (
    <div>
      <PageHeader title="Reviews" subtitle={`Period: ${period_year}-${String(period_month).padStart(2, "0")}`} />
      <Tabs defaultValue="todo">
        <TabsList>
          <TabsTrigger value="todo">To review ({reviewables.length})</TabsTrigger>
          <TabsTrigger value="history">My submitted ({mineGiven.length})</TabsTrigger>
        </TabsList>
        <TabsContent value="todo" className="mt-4">
          <Card>
            <CardHeader><CardTitle>People you can review</CardTitle></CardHeader>
            <CardContent>
              {reviewables.length === 0 ? <p className="text-sm text-muted-foreground">Nobody to review.</p> : (
                <ul className="divide-y">
                  {reviewables.map((p: any) => {
                    const submitted = submittedIds.has(p.id);
                    const draft = draftMap[p.id];
                    return (
                      <li key={p.id} className="py-3 flex items-center justify-between gap-3">
                        <div>
                          <div className="font-medium text-sm">{p.full_name} <span className="text-muted-foreground text-xs">({p.employee_id})</span></div>
                          <div className="text-xs text-muted-foreground">{p.designation}</div>
                        </div>
                        <div className="flex items-center gap-2">
                          {submitted && <Badge variant="secondary">Submitted</Badge>}
                          {draft && !submitted && <Badge>Draft</Badge>}
                          <Link to="/reviews/$revieweeId" params={{ revieweeId: p.id }}>
                            <Button size="sm" variant={submitted ? "outline" : "default"}>
                              {submitted ? "View" : draft ? "Continue" : "Start"}
                            </Button>
                          </Link>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="history" className="mt-4">
          <Card>
            <CardHeader><CardTitle>Reviews you have submitted</CardTitle></CardHeader>
            <CardContent>
              {mineGiven.length === 0 ? <p className="text-sm text-muted-foreground">No reviews yet.</p> : (
                <table className="w-full text-sm">
                  <thead className="text-xs text-muted-foreground border-b">
                    <tr><th className="text-left py-2">Reviewee</th><th className="text-left">Period</th><th className="text-left">Status</th><th className="text-left">Submitted</th></tr>
                  </thead>
                  <tbody>
                    {mineGiven.map((r: any) => (
                      <tr key={r.id} className="border-b last:border-0">
                        <td className="py-2">{r.reviewee?.full_name}</td>
                        <td>{r.period_year}-{String(r.period_month).padStart(2, "0")}</td>
                        <td className="capitalize">{r.status}</td>
                        <td>{r.submitted_at ? new Date(r.submitted_at).toLocaleDateString() : "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
