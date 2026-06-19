// Seeds demo departments, users, roles, and a few sample reviews.
// Idempotent: skips if any profiles already exist.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const DEPARTMENTS = ["Engineering", "Design", "Sales", "Operations"];

type Seed = {
  email: string; password: string; full_name: string; employee_id: string;
  designation: string; department: string; role: "employee"|"manager"|"coordinator"|"director"|"md";
};

const USERS: Seed[] = [
  { email: "md@pms.demo", password: "Password123!", full_name: "Maya Rao", employee_id: "E001", designation: "Managing Director", department: "Operations", role: "md" },
  { email: "director@pms.demo", password: "Password123!", full_name: "David Chen", employee_id: "E002", designation: "Director of Engineering", department: "Engineering", role: "director" },
  { email: "coord@pms.demo", password: "Password123!", full_name: "Priya Shah", employee_id: "E003", designation: "Program Coordinator", department: "Operations", role: "coordinator" },
  { email: "manager.eng@pms.demo", password: "Password123!", full_name: "Liam Patel", employee_id: "E010", designation: "Engineering Manager", department: "Engineering", role: "manager" },
  { email: "manager.design@pms.demo", password: "Password123!", full_name: "Sofia Alvarez", employee_id: "E011", designation: "Design Manager", department: "Design", role: "manager" },
  { email: "manager.sales@pms.demo", password: "Password123!", full_name: "Noah Williams", employee_id: "E012", designation: "Sales Manager", department: "Sales", role: "manager" },
  // Engineering team
  { email: "alex@pms.demo", password: "Password123!", full_name: "Alex Kim", employee_id: "E100", designation: "Senior Engineer", department: "Engineering", role: "employee" },
  { email: "bea@pms.demo", password: "Password123!", full_name: "Bea Singh", employee_id: "E101", designation: "Engineer", department: "Engineering", role: "employee" },
  { email: "carl@pms.demo", password: "Password123!", full_name: "Carl Mendes", employee_id: "E102", designation: "Engineer", department: "Engineering", role: "employee" },
  // Design team
  { email: "dana@pms.demo", password: "Password123!", full_name: "Dana Lee", employee_id: "E200", designation: "Senior Designer", department: "Design", role: "employee" },
  { email: "eli@pms.demo", password: "Password123!", full_name: "Eli Brown", employee_id: "E201", designation: "Designer", department: "Design", role: "employee" },
  // Sales team
  { email: "fay@pms.demo", password: "Password123!", full_name: "Fay Johnson", employee_id: "E300", designation: "Account Executive", department: "Sales", role: "employee" },
  { email: "gus@pms.demo", password: "Password123!", full_name: "Gus Park", employee_id: "E301", designation: "Account Executive", department: "Sales", role: "employee" },
];

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });

  const url = Deno.env.get("SUPABASE_URL")!;
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const admin = createClient(url, service);

  // Idempotent guard
  const { count } = await admin.from("profiles").select("*", { count: "exact", head: true });
  if ((count ?? 0) > 0) {
    return json({ ok: true, skipped: true, message: "Data already present" });
  }

  // Departments
  const deptIds: Record<string, string> = {};
  for (const name of DEPARTMENTS) {
    const { data } = await admin.from("departments").insert({ name }).select("id").single();
    deptIds[name] = data!.id;
  }

  // Users
  const profilesByEmail: Record<string, string> = {};
  for (const u of USERS) {
    const { data: created, error } = await admin.auth.admin.createUser({
      email: u.email, password: u.password, email_confirm: true,
    });
    if (error) return json({ error: error.message }, 500);
    const uid = created.user!.id;
    profilesByEmail[u.email] = uid;
    await admin.from("profiles").insert({
      id: uid, email: u.email, full_name: u.full_name, employee_id: u.employee_id,
      designation: u.designation, department_id: deptIds[u.department], status: "active",
    });
    await admin.from("user_roles").insert({ user_id: uid, role: u.role });
  }

  // Assign reporting managers
  const mgrByDept: Record<string, string> = {
    Engineering: profilesByEmail["manager.eng@pms.demo"],
    Design: profilesByEmail["manager.design@pms.demo"],
    Sales: profilesByEmail["manager.sales@pms.demo"],
    Operations: profilesByEmail["md@pms.demo"],
  };
  for (const u of USERS) {
    if (u.role !== "md") {
      await admin.from("profiles").update({
        reporting_manager_id: mgrByDept[u.department],
      }).eq("id", profilesByEmail[u.email]);
    }
  }

  // Seed a few sample reviews for previous month
  const now = new Date();
  const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const py = prev.getFullYear(); const pm = prev.getMonth() + 1;

  const { data: questions } = await admin.from("review_questions").select("id").order("order_index");
  const qIds = (questions ?? []).map(q => q.id);

  const targets = USERS.filter(u => u.role === "employee");
  for (const target of targets) {
    const tId = profilesByEmail[target.email];
    // Peer reviewers (same dept, employees)
    const peers = USERS.filter(u => u.role === "employee" && u.department === target.department && u.email !== target.email);
    // Manager reviewer
    const mgrEmail = Object.entries(profilesByEmail).find(([e]) => USERS.find(u => u.email === e)?.role === "manager" && USERS.find(u => u.email === e)?.department === target.department)?.[0];
    const mgrId = mgrEmail ? profilesByEmail[mgrEmail] : undefined;

    const reviewers: Array<{id: string; role: Seed["role"]}> = [];
    for (const p of peers) reviewers.push({ id: profilesByEmail[p.email], role: "employee" });
    if (mgrId) reviewers.push({ id: mgrId, role: "manager" });

    for (const r of reviewers) {
      const { data: rev } = await admin.from("reviews").insert({
        reviewee_id: tId, reviewer_id: r.id, reviewer_role: r.role,
        period_month: pm, period_year: py, status: "submitted",
        submitted_at: new Date().toISOString(),
        comments: "Auto-generated demo review.",
      }).select("id").single();
      if (rev) {
        const answers = qIds.map(qid => ({
          review_id: rev.id, question_id: qid,
          rating: 5 + Math.floor(Math.random() * 5) + (r.role === "manager" ? 1 : 0),
        }));
        await admin.from("review_answers").insert(answers);
      }
    }
  }

  return json({ ok: true, users: USERS.length, departments: DEPARTMENTS.length });
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status, headers: { ...cors, "content-type": "application/json" },
  });
}
