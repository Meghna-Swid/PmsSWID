import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/lib/auth-context";
import { supabase } from "@/integrations/supabase/client";
import { fetchAllSubmittedAnswers, weightedScore, byReviewee } from "@/lib/scoring";
import { StatCard, PageHeader, scoreColor } from "@/components/dashboard-bits";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Users, ClipboardList, Trophy, Activity } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer, Tooltip, CartesianGrid } from "recharts";

export function ManagerDashboard() {
  const { profile } = useAuth();

  const { data: team = [] } = useQuery({
    queryKey: ["my-team", profile?.id],
    enabled: !!profile,
    queryFn: async () => (await supabase.from("profiles").select("*").eq("reporting_manager_id", profile!.id)).data ?? [],
  });

  const { data: answers = [] } = useQuery({
    queryKey: ["answers-all"], queryFn: fetchAllSubmittedAnswers,
  });

  const teamIds = team.map((t: any) => t.id);
  const byPerson = byReviewee(answers.filter(a => teamIds.includes(a.reviewee_id)));
  const teamScores = team.map((t: any) => ({
    id: t.id, name: t.full_name, designation: t.designation,
    score: weightedScore(byPerson[t.id] ?? []),
  }));
  const avg = teamScores.filter(s => s.score !== null).reduce((a, b) => a + (b.score ?? 0), 0) / Math.max(1, teamScores.filter(s => s.score !== null).length);
  const top = [...teamScores].filter(s => s.score !== null).sort((a, b) => (b.score! - a.score!));

  const { data: pending = [] } = useQuery({
    queryKey: ["pending-reviews", profile?.id],
    enabled: !!profile,
    queryFn: async () => {
      // People I should review but haven't submitted this month
      const now = new Date();
      const m = now.getMonth() + 1, y = now.getFullYear();
      const { data: reviews } = await supabase.from("reviews")
        .select("reviewee_id, status").eq("reviewer_id", profile!.id)
        .eq("period_month", m).eq("period_year", y);
      const submitted = new Set((reviews ?? []).filter(r => r.status === "submitted").map(r => r.reviewee_id));
      return team.filter((t: any) => !submitted.has(t.id));
    },
  });

  return (
    <div>
      <PageHeader title="Team Performance" subtitle="Overview of your direct reports" actions={
        <Link to="/reviews"><Button>Go to reviews</Button></Link>
      } />

      <div className="grid gap-4 md:grid-cols-4 mb-6">
        <StatCard label="Team size" value={team.length} icon={<Users className="size-4" />} />
        <StatCard label="Team avg" value={<span className={scoreColor(avg)}>{isFinite(avg) ? avg.toFixed(2) : "—"}</span>} icon={<Activity className="size-4" />} />
        <StatCard label="Pending reviews" value={pending.length} icon={<ClipboardList className="size-4" />} />
        <StatCard label="Top performer" value={<span className="text-base">{top[0]?.name ?? "—"}</span>} sub={top[0]?.score ? `${top[0].score!.toFixed(2)} / 10` : ""} icon={<Trophy className="size-4" />} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2 mb-6">
        <Card>
          <CardHeader><CardTitle>Employee comparison</CardTitle></CardHeader>
          <CardContent className="h-[340px]">
            <ResponsiveContainer>
              <BarChart data={teamScores.map(s => ({ name: s.name.split(" ")[0], score: Number((s.score ?? 0).toFixed(2)) }))}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                <XAxis dataKey="name" />
                <YAxis domain={[0, 10]} />
                <Tooltip />
                <Bar dataKey="score" fill="var(--color-primary)" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Top performers</CardTitle></CardHeader>
          <CardContent>
            <ol className="space-y-3">
              {top.length === 0 && <li className="text-sm text-muted-foreground">No scored team members yet.</li>}
              {top.slice(0, 5).map((t, i) => (
                <li key={t.id} className="flex items-center gap-3">
                  <div className="size-7 rounded-full bg-muted grid place-items-center text-xs font-medium">{i + 1}</div>
                  <div className="flex-1">
                    <div className="text-sm font-medium">{t.name}</div>
                    <div className="text-xs text-muted-foreground">{t.designation}</div>
                  </div>
                  <span className={`text-sm font-medium ${scoreColor(t.score ?? 0)}`}>{t.score!.toFixed(2)}</span>
                </li>
              ))}
            </ol>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle>Pending this month</CardTitle></CardHeader>
        <CardContent>
          {pending.length === 0 ? <p className="text-sm text-muted-foreground">All caught up.</p> : (
            <ul className="divide-y">
              {pending.map((p: any) => (
                <li key={p.id} className="py-2 flex items-center justify-between">
                  <div>
                    <div className="font-medium text-sm">{p.full_name}</div>
                    <div className="text-xs text-muted-foreground">{p.designation}</div>
                  </div>
                  <Link to="/reviews"><Button size="sm" variant="outline">Review</Button></Link>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
