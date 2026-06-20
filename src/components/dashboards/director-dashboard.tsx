import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { fetchAllSubmittedAnswers, weightedScore, byReviewee } from "@/lib/scoring";
import { StatCard, PageHeader, scoreColor } from "@/components/dashboard-bits";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Building2, Users, ClipboardCheck, Activity } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer, Tooltip, CartesianGrid } from "recharts";

export function DirectorDashboard() {
  const { data: departments = [] } = useQuery({
    queryKey: ["departments"],
    queryFn: async () => (await supabase.from("departments").select("*")).data ?? [],
  });
  const { data: profiles = [] } = useQuery({
    queryKey: ["profiles-all"],
    queryFn: async () => (await supabase.from("profiles").select("*")).data ?? [],
  });
  const { data: answers = [] } = useQuery({
    queryKey: ["answers-all"], queryFn: fetchAllSubmittedAnswers,
  });
  const { data: reviewsAll = [] } = useQuery({
    queryKey: ["reviews-all"],
    queryFn: async () => (await supabase.from("reviews").select("status, reviewee_id, reviewer_id, period_month, period_year")).data ?? [],
  });

  const perPerson = byReviewee(answers);
  const deptScores = departments.map((d: any) => {
    const people = profiles.filter((p: any) => p.department_id === d.id);
    const scores = people.map((p: any) => weightedScore(perPerson[p.id] ?? [])).filter((x): x is number => x !== null);
    const avg = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : null;
    return { name: d.name, count: people.length, avg };
  }).sort((a, b) => (b.avg ?? 0) - (a.avg ?? 0));

  const submitted = reviewsAll.filter((r: any) => r.status === "submitted").length;
  const drafts = reviewsAll.length - submitted;
  const completion = reviewsAll.length === 0 ? 0 : Math.round((submitted / reviewsAll.length) * 100);

  return (
    <div>
      <PageHeader title="Director Overview" subtitle="Department performance & review status" />

      <div className="grid gap-4 md:grid-cols-4 mb-6">
        <StatCard label="Departments" value={departments.length} icon={<Building2 className="size-4" />} />
        <StatCard label="Employees" value={profiles.length} icon={<Users className="size-4" />} />
        <StatCard label="Reviews submitted" value={submitted} sub={`${drafts} in draft`} icon={<ClipboardCheck className="size-4" />} />
        <StatCard label="Completion rate" value={`${completion}%`} icon={<Activity className="size-4" />} />
      </div>

      <Card className="mb-6">
        <CardHeader><CardTitle>Department comparison</CardTitle></CardHeader>
        <CardContent className="h-[340px]">
          <ResponsiveContainer>
            <BarChart data={deptScores.map(d => ({ name: d.name, score: Number((d.avg ?? 0).toFixed(2)) }))}>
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
        <CardHeader><CardTitle>Department Meghna</CardTitle></CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-xs text-muted-foreground border-b">
                <tr><th className="text-left py-2">#</th><th className="text-left">Department malay</th><th className="text-left">Employees</th><th className="text-right">Avg score</th></tr>
              </thead>
              <tbody>
                {deptScores.map((d, i) => (
                  <tr key={d.name} className="border-b last:border-0">
                    <td className="py-2">{i + 1}</td>
                    <td>{d.name}</td>
                    <td>{d.count}</td>
                    <td className={`text-right ${scoreColor(d.avg ?? 0)}`}>{d.avg ? d.avg.toFixed(2) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
