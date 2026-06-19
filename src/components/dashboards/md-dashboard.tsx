import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { fetchAllSubmittedAnswers, weightedScore, byReviewee, byQuestion } from "@/lib/scoring";
import { StatCard, PageHeader, scoreColor, heatColor } from "@/components/dashboard-bits";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Building2, Users, ClipboardCheck, Activity, FileDown, FileSpreadsheet } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer, Tooltip, CartesianGrid } from "recharts";
import { exportToExcel, exportToPDF } from "@/lib/exports";

export function MDDashboard() {
  const { data: departments = [] } = useQuery({
    queryKey: ["departments"], queryFn: async () => (await supabase.from("departments").select("*")).data ?? [],
  });
  const { data: profiles = [] } = useQuery({
    queryKey: ["profiles-all"], queryFn: async () => (await supabase.from("profiles").select("*")).data ?? [],
  });
  const { data: questions = [] } = useQuery({
    queryKey: ["questions"], queryFn: async () => (await supabase.from("review_questions").select("*").order("order_index")).data ?? [],
  });
  const { data: answers = [] } = useQuery({
    queryKey: ["answers-all"], queryFn: fetchAllSubmittedAnswers,
  });
  const { data: reviewsAll = [] } = useQuery({
    queryKey: ["reviews-all"],
    queryFn: async () => (await supabase.from("reviews").select("status")).data ?? [],
  });

  const perPerson = byReviewee(answers);
  const companyScores = profiles.map((p: any) => ({
    id: p.id, name: p.full_name, dept: departments.find((d: any) => d.id === p.department_id)?.name ?? "—",
    designation: p.designation, score: weightedScore(perPerson[p.id] ?? []),
  })).filter(s => s.score !== null) as Array<{id: string; name: string; dept: string; designation: string; score: number}>;
  const companyAvg = companyScores.length === 0 ? 0 : companyScores.reduce((a, b) => a + b.score, 0) / companyScores.length;

  const deptScores = departments.map((d: any) => {
    const ppl = profiles.filter((p: any) => p.department_id === d.id);
    const scores = ppl.map((p: any) => weightedScore(perPerson[p.id] ?? [])).filter((x): x is number => x !== null);
    return { name: d.name, count: ppl.length, avg: scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : null };
  }).sort((a, b) => (b.avg ?? 0) - (a.avg ?? 0));

  const empRank = [...companyScores].sort((a, b) => b.score - a.score);

  const submitted = reviewsAll.filter((r: any) => r.status === "submitted").length;
  const pending = reviewsAll.length - submitted;

  // Heatmap: rows = top employees, cols = questions
  const heatRows = empRank.slice(0, 12).map(p => {
    const perQ = byQuestion(perPerson[p.id] ?? []);
    return {
      name: p.name, dept: p.dept,
      cells: questions.map((q: any) => weightedScore(perQ[q.id] ?? [])),
    };
  });

  const exportExcel = () => {
    exportToExcel("pms-report", [
      { name: "Employees", rows: empRank.map((e, i) => ({ Rank: i + 1, Name: e.name, Department: e.dept, Designation: e.designation, Score: Number(e.score.toFixed(2)) })) },
      { name: "Departments", rows: deptScores.map((d, i) => ({ Rank: i + 1, Department: d.name, Employees: d.count, AvgScore: d.avg ? Number(d.avg.toFixed(2)) : null })) },
    ]);
  };
  const exportPdf = () => {
    exportToPDF({
      filename: "pms-report",
      title: "Performance Management Report",
      subtitle: `Company average: ${companyAvg.toFixed(2)} / 10  •  ${profiles.length} employees  •  ${departments.length} departments`,
      tables: [
        { heading: "Department ranking",
          columns: ["#", "Department", "Employees", "Avg score"],
          rows: deptScores.map((d, i) => [i + 1, d.name, d.count, d.avg ? d.avg.toFixed(2) : "—"]) },
        { heading: "Employee ranking",
          columns: ["#", "Name", "Department", "Designation", "Score"],
          rows: empRank.map((e, i) => [i + 1, e.name, e.dept, e.designation, e.score.toFixed(2)]) },
      ],
    });
  };

  return (
    <div>
      <PageHeader title="Executive Overview" subtitle="Company-wide performance"
        actions={
          <>
            <Button variant="outline" size="sm" onClick={exportExcel}><FileSpreadsheet className="size-4 mr-2" />Excel</Button>
            <Button variant="outline" size="sm" onClick={exportPdf}><FileDown className="size-4 mr-2" />PDF</Button>
          </>
        }
      />

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-5 mb-6">
        <StatCard label="Employees" value={profiles.length} icon={<Users className="size-4" />} />
        <StatCard label="Departments" value={departments.length} icon={<Building2 className="size-4" />} />
        <StatCard label="Reviews completed" value={submitted} icon={<ClipboardCheck className="size-4" />} />
        <StatCard label="Pending" value={pending} icon={<Activity className="size-4" />} />
        <StatCard label="Company avg" value={<span className={scoreColor(companyAvg)}>{companyAvg.toFixed(2)}</span>} sub={`${Math.round(companyAvg * 10)}%`} icon={<Activity className="size-4" />} />
      </div>

      <Card className="mb-6">
        <CardHeader><CardTitle>Department ranking</CardTitle></CardHeader>
        <CardContent className="h-[320px]">
          <ResponsiveContainer>
            <BarChart data={deptScores.map(d => ({ name: d.name, score: Number((d.avg ?? 0).toFixed(2)) }))}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
              <XAxis dataKey="name" /><YAxis domain={[0, 10]} /><Tooltip />
              <Bar dataKey="score" fill="var(--color-primary)" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2 mb-6">
        <Card>
          <CardHeader><CardTitle>Department ranking</CardTitle></CardHeader>
          <CardContent>
            <table className="w-full text-sm">
              <thead className="text-xs text-muted-foreground border-b">
                <tr><th className="text-left py-2">#</th><th className="text-left">Department</th><th className="text-left">Employees</th><th className="text-right">Avg</th></tr>
              </thead>
              <tbody>
                {deptScores.map((d, i) => (
                  <tr key={d.name} className="border-b last:border-0">
                    <td className="py-2">{i + 1}</td><td>{d.name}</td><td>{d.count}</td>
                    <td className={`text-right ${scoreColor(d.avg ?? 0)}`}>{d.avg ? d.avg.toFixed(2) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Top employees</CardTitle></CardHeader>
          <CardContent>
            <table className="w-full text-sm">
              <thead className="text-xs text-muted-foreground border-b">
                <tr><th className="text-left py-2">#</th><th className="text-left">Name</th><th className="text-left">Dept</th><th className="text-right">Score</th></tr>
              </thead>
              <tbody>
                {empRank.slice(0, 10).map((e, i) => (
                  <tr key={e.id} className="border-b last:border-0">
                    <td className="py-2">{i + 1}</td><td>{e.name}</td><td>{e.dept}</td>
                    <td className={`text-right ${scoreColor(e.score)}`}>{e.score.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle>Question-wise heatmap (top 12)</CardTitle></CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="text-xs border-separate border-spacing-1 min-w-full">
              <thead>
                <tr>
                  <th className="text-left font-medium px-2 py-1">Employee</th>
                  {questions.map((q: any) => (
                    <th key={q.id} className="px-2 py-1 font-medium text-muted-foreground" title={q.question_text}>
                      {q.question_text.split(" ").map((w: string) => w[0]).join("")}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {heatRows.map(r => (
                  <tr key={r.name}>
                    <td className="px-2 py-1 whitespace-nowrap">{r.name} <span className="text-muted-foreground">({r.dept})</span></td>
                    {r.cells.map((c, i) => (
                      <td key={i} className={`px-2 py-1 text-center rounded ${heatColor(c)}`} title={c?.toFixed(2) ?? "—"}>
                        {c === null ? "—" : c.toFixed(1)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="text-xs text-muted-foreground mt-3">Initials map to question names; hover for full label.</p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
