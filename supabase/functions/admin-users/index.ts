// Admin: create / update / delete users with roles. MD or Director only.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });

  const url = Deno.env.get("SUPABASE_URL")!;
  const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

  const authHeader = req.headers.get("Authorization") ?? "";
  const caller = createClient(url, anon, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: userRes } = await caller.auth.getUser();
  if (!userRes?.user) return json({ error: "unauthorized" }, 401);

  const admin = createClient(url, service);
  const { data: roleRows } = await admin
    .from("user_roles").select("role").eq("user_id", userRes.user.id);
  const roles = (roleRows ?? []).map(r => r.role);
  const isAdmin = roles.includes("md") || roles.includes("director");
  if (!isAdmin) return json({ error: "forbidden" }, 403);

  const body = await req.json().catch(() => ({}));
  const action = body.action as string;

  try {
    if (action === "create_user") {
      const { email, password, full_name, employee_id, department_id, designation, reporting_manager_id, role } = body;
      const { data: created, error: cErr } = await admin.auth.admin.createUser({
        email, password, email_confirm: true,
      });
      if (cErr) throw cErr;
      const uid = created.user!.id;
      const { error: pErr } = await admin.from("profiles").insert({
        id: uid, email, full_name, employee_id, department_id, designation,
        reporting_manager_id, status: "active",
      });
      if (pErr) throw pErr;
      const { error: rErr } = await admin.from("user_roles").insert({ user_id: uid, role });
      if (rErr) throw rErr;
      return json({ ok: true, user_id: uid });
    }
    if (action === "update_role") {
      const { user_id, role } = body;
      if (!roles.includes("md")) return json({ error: "md only" }, 403);
      await admin.from("user_roles").delete().eq("user_id", user_id);
      const { error } = await admin.from("user_roles").insert({ user_id, role });
      if (error) throw error;
      return json({ ok: true });
    }
    if (action === "delete_user") {
      const { user_id } = body;
      if (!roles.includes("md")) return json({ error: "md only" }, 403);
      const { error } = await admin.auth.admin.deleteUser(user_id);
      if (error) throw error;
      return json({ ok: true });
    }
    return json({ error: "unknown action" }, 400);
  } catch (e) {
    return json({ error: (e as Error).message }, 500);
  }
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status, headers: { ...cors, "content-type": "application/json" },
  });
}
