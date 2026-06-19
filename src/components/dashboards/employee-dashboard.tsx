import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/lib/auth-context";
import { supabase } from "@/integrations/supabase/client";
import { fetchAllSubmittedAnswers, weightedScore, byQuestion, byMonth, scoreToPercent } from "@/lib/scoring";
import { StatCard, PageHeader, scoreColor } from "@/components/dashboard-bits";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Award, TrendingUp, Sparkles, AlertTriangle } from "lucide-react";
import { RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar, ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";

export function EmployeeDashboard() {
  const { profile } = useAuth();

  const { data: questions = [] } = useQuery({
    queryKey: ["questions"],
    queryFn: async () => (await supabase.from("review_questions").select("*").order("order_index")).data ?? [],
  });

  const { data: answers = [] } = useQuery({
    queryKey: ["answers-all"],
    queryFn: fetchAllSubmittedAnswers,
  });

  const mine = answers.filter(a => a.reviewee_id === profile?.id);
  const overall = weightedScore(mine);
  const overallPct = scoreToPercent(overall);

  const perQ = byQuestion(mine);
  const radarData = questions.map((q: any) => ({
    name: q.question_text,
    score: Number((weightedScore(perQ[q.id] ?? []) ?? 0).toFixed(2)),
  }));

  const trendBuckets = byMonth(mine);
  const trendData = Object.keys(trendBuckets).sort().map(k => ({
    month: k,
    score: Number((weightedScore(trendBuckets[k]) ?? 0).toFixed(2)),
  }));

  const ranked = [...radarData].sort((a, b) => b.score - a.score);
  const strengths = ranked.slice(0, 3).filter(x => x.score > 0);
  const weaknesses = [...ranked].reverse().slice(0, 3).filter(x => x.score > 0);

  const { data: history = [] } = useQuery({
    queryKey: ["my-history", profile?.id],
    enabled: !!profile,
    queryFn: async () => {
      const { data } = await supabase
        .from("reviews")
        .select("id, period_month, period_year, reviewer_role, status, submitted_at")
        .eq("reviewee_id", profile!.id)
        .order("period_year", { ascending: false })
        .order("period_month", { ascending: false });
      return data ?? [];
    },
  });

  return (
    <div>
      <PageHeader title={`Hi, ${profile?.full_name ?? ""}`} subtitle="Your performance overview" />

      <div className="grid gap-4 md:grid-cols-4 mb-6">
        <StatCard label="Overall Score" value={<span className={scoreColor(overall ?? 0)}>{overall?.toFixed(2) ?? "—"}</span>} sub={`${overallPct}% performance`} icon={<Award className="size-4" />} />
        <StatCard label="Reviews Received" value={new Set(mine.map(a => `${a.period_year}-${a.period_month}-${a.reviewer_role}`)).size} icon={<TrendingUp className="size-4" />} />
        <StatCard label="Top Strength" value={<span className="text-base">{strengths[0]?.name ?? "—"}</span>} sub={strengths[0] ? `${strengths[0].score.toFixed(2)} / 10` : ""} icon={<Sparkles className="size-4" />} />
        <StatCard label="Focus Area" value={<span className="text-base">{weaknesses[0]?.name ?? "—"}</span>} sub={weaknesses[0] ? `${weaknesses[0].score.toFixed(2)} / 10` : ""} icon={<AlertTriangle className="size-4" />} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2 mb-6">
        <Card>
          <CardHeader><CardTitle>Competency Radar</CardTitle></CardHeader>
          <CardContent className="h-[340px]">
            <ResponsiveContainer>
              <RadarChart data={radarData}>
                <PolarGrid />
                <PolarAngleAxis dataKey="name" tick={{ fontSize: 10 }} />
                <PolarRadiusAxis angle={30} domain={[0, 10]} />
                <Radar name="Score" dataKey="score" stroke="var(--color-primary)" fill="var(--color-primary)" fillOpacity={0.35} />
                <Tooltip />
              </RadarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Monthly Trend</CardTitle></CardHeader>
          <CardContent className="h-[340px]">
            <ResponsiveContainer>
              <LineChart data={trendData}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                <XAxis dataKey="month" />
                <YAxis domain={[0, 10]} />
                <Tooltip />
                <Line type="monotone" dataKey="score" stroke="var(--color-primary)" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3 mb-6">
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle>Question-wise breakdown</CardTitle></CardHeader>
          <CardContent>
            <div className="space-y-3">
              {radarData.map(r => (
                <div key={r.name}>
                  <div className="flex justify-between text-sm mb-1">
                    <span>{r.name}</span>
                    <span className={scoreColor(r.score)}>{r.score.toFixed(2)} ({Math.round(r.score * 10)}%)</span>
                  </div>
                  <div className="h-2 bg-muted rounded overflow-hidden">
                    <div className="h-full bg-primary" style={{ width: `${r.score * 10}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle className="text-base">Strengths</CardTitle></CardHeader>
            <CardContent>
              <ul className="space-y-2 text-sm">
                {strengths.length === 0 && <li className="text-muted-foreground">No data yet</li>}
                {strengths.map(s => <li key={s.name} className="flex justify-between"><span>{s.name}</span><span className="text-emerald-600">{s.score.toFixed(1)}</span></li>)}
              </ul>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle className="text-base">Areas to improve</CardTitle></CardHeader>
            <CardContent>
              <ul className="space-y-2 text-sm">
                {weaknesses.length === 0 && <li className="text-muted-foreground">No data yet</li>}
                {weaknesses.map(s => <li key={s.name} className="flex justify-between"><span>{s.name}</span><span className="text-amber-600">{s.score.toFixed(1)}</span></li>)}
              </ul>
            </CardContent>
          </Card>
        </div>
      </div>

      <Card>
        <CardHeader><CardTitle>Review history</CardTitle></CardHeader>
        <CardContent>
          {history.length === 0 ? <p className="text-sm text-muted-foreground">No reviews submitted for you yet.</p> : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-xs text-muted-foreground border-b">
                  <tr><th className="text-left py-2">Period</th><th className="text-left">Reviewer role</th><th className="text-left">Status</th><th className="text-left">Submitted</th></tr>
                </thead>
                <tbody>
                  {history.map((h: any) => (
                    <tr key={h.id} className="border-b last:border-0">
                      <td className="py-2">{h.period_year}-{String(h.period_month).padStart(2, "0")}</td>
                      <td className="capitalize">{h.reviewer_role}</td>
                      <td className="capitalize">{h.status}</td>
                      <td>{h.submitted_at ? new Date(h.submitted_at).toLocaleDateString() : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
