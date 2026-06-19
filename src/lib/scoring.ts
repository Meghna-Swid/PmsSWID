import { supabase } from "@/integrations/supabase/client";

export interface ReviewAnswerRow {
  rating: number;
  question_id: string;
  reviews: {
    reviewee_id: string;
    reviewer_id: string;
    reviewer_role: string;
    period_year: number;
    period_month: number;
    status: string;
  };
}

export type AnswerWithContext = {
  rating: number;
  question_id: string;
  reviewee_id: string;
  reviewer_role: string;
  reviewer_dept: string | null;
  reviewee_dept: string | null;
  period_year: number;
  period_month: number;
};

export async function fetchAllSubmittedAnswers(): Promise<AnswerWithContext[]> {
  const { data, error } = await supabase
    .from("review_answers")
    .select(`
      rating, question_id,
      reviews!inner (
        reviewee_id, reviewer_id, reviewer_role, period_year, period_month, status
      )
    `)
    .eq("reviews.status", "submitted");
  if (error) throw error;

  const reviewerIds = Array.from(new Set((data ?? []).map((a: any) => a.reviews.reviewer_id)));
  const revieweeIds = Array.from(new Set((data ?? []).map((a: any) => a.reviews.reviewee_id)));
  const ids = Array.from(new Set([...reviewerIds, ...revieweeIds]));
  if (ids.length === 0) return [];

  const { data: profs } = await supabase.from("profiles").select("id, department_id").in("id", ids);
  const dept: Record<string, string | null> = {};
  (profs ?? []).forEach((p: any) => { dept[p.id] = p.department_id; });

  return (data ?? []).map((a: any) => ({
    rating: a.rating,
    question_id: a.question_id,
    reviewee_id: a.reviews.reviewee_id,
    reviewer_role: a.reviews.reviewer_role,
    reviewer_dept: dept[a.reviews.reviewer_id] ?? null,
    reviewee_dept: dept[a.reviews.reviewee_id] ?? null,
    period_year: a.reviews.period_year,
    period_month: a.reviews.period_month,
  }));
}

// Weighted: 50% same-dept peer (employee) + 50% management. Fallback to whichever side exists.
export function weightedScore(answers: AnswerWithContext[]): number | null {
  if (answers.length === 0) return null;
  const peer = answers.filter(a => a.reviewer_role === "employee" && a.reviewer_dept && a.reviewer_dept === a.reviewee_dept);
  const mgmt = answers.filter(a => ["manager", "coordinator", "director", "md"].includes(a.reviewer_role));
  const avg = (arr: AnswerWithContext[]) => arr.length === 0 ? null : arr.reduce((s, a) => s + a.rating, 0) / arr.length;
  const p = avg(peer); const m = avg(mgmt);
  if (p === null && m === null) return null;
  if (p === null) return m;
  if (m === null) return p;
  return p * 0.5 + m * 0.5;
}

export function scoreToPercent(score: number | null): number {
  if (score === null) return 0;
  return Math.round((score / 10) * 1000) / 10; // one decimal
}

// Group helpers
export function byReviewee(answers: AnswerWithContext[]): Record<string, AnswerWithContext[]> {
  const out: Record<string, AnswerWithContext[]> = {};
  for (const a of answers) (out[a.reviewee_id] ??= []).push(a);
  return out;
}

export function byQuestion(answers: AnswerWithContext[]): Record<string, AnswerWithContext[]> {
  const out: Record<string, AnswerWithContext[]> = {};
  for (const a of answers) (out[a.question_id] ??= []).push(a);
  return out;
}

export function byMonth(answers: AnswerWithContext[]): Record<string, AnswerWithContext[]> {
  const out: Record<string, AnswerWithContext[]> = {};
  for (const a of answers) {
    const key = `${a.period_year}-${String(a.period_month).padStart(2, "0")}`;
    (out[key] ??= []).push(a);
  }
  return out;
}
