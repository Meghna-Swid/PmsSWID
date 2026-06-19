import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/lib/auth-context";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/dashboard-bits";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";

export const Route = createFileRoute("/_authenticated/reviews/$revieweeId")({
  component: ReviewForm,
});

function ReviewForm() {
  const { revieweeId } = Route.useParams();
  const { profile, primaryRole } = useAuth();
  const navigate = useNavigate();
  const now = new Date();
  const period_month = now.getMonth() + 1;
  const period_year = now.getFullYear();

  const [ratings, setRatings] = useState<Record<string, number>>({});
  const [comments, setComments] = useState("");
  const [busy, setBusy] = useState(false);

  const { data: reviewee } = useQuery({
    queryKey: ["reviewee", revieweeId],
    queryFn: async () => (await supabase.from("profiles").select("*").eq("id", revieweeId).maybeSingle()).data,
  });
  const { data: questions = [] } = useQuery({
    queryKey: ["questions"],
    queryFn: async () => (await supabase.from("review_questions").select("*").eq("active", true).order("order_index")).data ?? [],
  });
  const { data: existing } = useQuery({
    queryKey: ["existing-review", profile?.id, revieweeId, period_month, period_year],
    enabled: !!profile,
    queryFn: async () => {
      const { data: r } = await supabase.from("reviews").select("*")
        .eq("reviewer_id", profile!.id).eq("reviewee_id", revieweeId)
        .eq("period_month", period_month).eq("period_year", period_year).maybeSingle();
      if (!r) return null;
      const { data: a } = await supabase.from("review_answers").select("*").eq("review_id", r.id);
      return { review: r, answers: a ?? [] };
    },
  });

  useEffect(() => {
    if (existing?.answers) {
      const map: Record<string, number> = {};
      existing.answers.forEach((a: any) => { map[a.question_id] = a.rating; });
      setRatings(map);
      setComments(existing.review.comments ?? "");
    }
  }, [existing]);

  const allRated = useMemo(() => questions.every((q: any) => ratings[q.id] >= 1), [questions, ratings]);
  const locked = existing?.review?.status === "submitted";

  const save = async (submit: boolean) => {
    if (!profile || !primaryRole) return;
    if (submit && !allRated) { toast.error("Please rate every question"); return; }
    setBusy(true);
    try {
      let reviewId = existing?.review?.id as string | undefined;
      if (!reviewId) {
        const { data, error } = await supabase.from("reviews").insert({
          reviewee_id: revieweeId, reviewer_id: profile.id, reviewer_role: primaryRole,
          period_month, period_year, status: submit ? "submitted" : "draft",
          submitted_at: submit ? new Date().toISOString() : null,
          comments,
        }).select("id").single();
        if (error) throw error;
        reviewId = data.id;
      } else {
        const { error } = await supabase.from("reviews").update({
          status: submit ? "submitted" : "draft",
          submitted_at: submit ? new Date().toISOString() : null,
          comments,
        }).eq("id", reviewId);
        if (error) throw error;
      }
      // upsert answers
      const rows = Object.entries(ratings).map(([question_id, rating]) => ({ review_id: reviewId!, question_id, rating }));
      if (rows.length) {
        const { error } = await supabase.from("review_answers").upsert(rows, { onConflict: "review_id,question_id" });
        if (error) throw error;
      }
      if (submit) {
        await supabase.from("audit_logs").insert({
          actor_id: profile.id, action: "review.submitted", target_table: "reviews", target_id: reviewId,
          metadata: { reviewee_id: revieweeId, period_month, period_year },
        });
      }
      toast.success(submit ? "Review submitted" : "Draft saved");
      if (submit) navigate({ to: "/reviews" });
    } catch (e: any) {
      toast.error(e.message ?? "Failed to save");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeader title={reviewee ? `Review · ${reviewee.full_name}` : "Review"}
        subtitle={reviewee ? `${reviewee.designation ?? ""} · Period ${period_year}-${String(period_month).padStart(2, "0")}` : ""} />

      <Card>
        <CardHeader><CardTitle>Rate each competency (1–10)</CardTitle></CardHeader>
        <CardContent className="space-y-5">
          {questions.map((q: any) => (
            <div key={q.id}>
              <div className="flex justify-between items-baseline mb-2">
                <label className="text-sm font-medium">{q.question_text}</label>
                <span className="text-sm tabular-nums">{ratings[q.id] ?? "—"}</span>
              </div>
              <div className="flex gap-1.5">
                {Array.from({ length: 10 }, (_, i) => i + 1).map(n => (
                  <button key={n} type="button" disabled={locked}
                    onClick={() => setRatings(r => ({ ...r, [q.id]: n }))}
                    className={`flex-1 h-9 rounded text-sm font-medium border transition-colors ${
                      ratings[q.id] === n ? "bg-primary text-primary-foreground border-primary"
                        : "bg-card hover:bg-muted border-border"
                    } ${locked ? "opacity-60 cursor-not-allowed" : ""}`}>
                    {n}
                  </button>
                ))}
              </div>
            </div>
          ))}

          <div className="pt-2">
            <label className="text-sm font-medium mb-2 block">Comments (optional)</label>
            <Textarea value={comments} onChange={e => setComments(e.target.value)} disabled={locked}
              rows={3} placeholder="Strengths, concerns, context…" />
          </div>

          {locked ? (
            <div className="p-3 rounded-md bg-muted text-sm text-muted-foreground">
              This review was submitted on {existing!.review.submitted_at ? new Date(existing!.review.submitted_at).toLocaleDateString() : "—"} and is locked.
            </div>
          ) : (
            <div className="flex gap-2 pt-2">
              <Button variant="outline" onClick={() => save(false)} disabled={busy}>
                {busy && <Loader2 className="size-4 mr-2 animate-spin" />} Save draft
              </Button>
              <Button onClick={() => save(true)} disabled={busy}>
                {busy && <Loader2 className="size-4 mr-2 animate-spin" />} Submit review
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
