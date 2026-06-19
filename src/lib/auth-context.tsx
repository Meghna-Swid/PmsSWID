import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";

export type AppRole = "employee" | "manager" | "coordinator" | "director" | "md";

export interface Profile {
  id: string;
  employee_id: string;
  full_name: string;
  email: string;
  department_id: string | null;
  designation: string | null;
  reporting_manager_id: string | null;
  status: "active" | "inactive";
}

interface AuthState {
  loading: boolean;
  userId: string | null;
  profile: Profile | null;
  roles: AppRole[];
  primaryRole: AppRole | null;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
}

const ROLE_PRIORITY: AppRole[] = ["md", "director", "coordinator", "manager", "employee"];

const Ctx = createContext<AuthState | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [userId, setUserId] = useState<string | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [roles, setRoles] = useState<AppRole[]>([]);

  const load = async (uid: string | null) => {
    if (!uid) { setProfile(null); setRoles([]); return; }
    const [{ data: p }, { data: r }] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", uid).maybeSingle(),
      supabase.from("user_roles").select("role").eq("user_id", uid),
    ]);
    setProfile((p as Profile) ?? null);
    setRoles(((r ?? []) as { role: AppRole }[]).map(x => x.role));
  };

  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      const uid = session?.user?.id ?? null;
      setUserId(uid);
      // Defer DB calls to avoid deadlocks
      setTimeout(() => { load(uid).finally(() => setLoading(false)); }, 0);
    });
    supabase.auth.getSession().then(({ data }) => {
      const uid = data.session?.user?.id ?? null;
      setUserId(uid);
      load(uid).finally(() => setLoading(false));
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  const primaryRole = ROLE_PRIORITY.find(r => roles.includes(r)) ?? null;

  return (
    <Ctx.Provider value={{
      loading, userId, profile, roles, primaryRole,
      signOut: async () => { await supabase.auth.signOut(); },
      refresh: async () => { await load(userId); },
    }}>
      {children}
    </Ctx.Provider>
  );
}

export function useAuth() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAuth must be used inside AuthProvider");
  return v;
}

export const ROLE_LABEL: Record<AppRole, string> = {
  md: "Managing Director",
  director: "Director",
  coordinator: "Coordinator",
  manager: "Manager",
  employee: "Employee",
};
