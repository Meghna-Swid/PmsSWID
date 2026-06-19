import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Building2, Loader2 } from "lucide-react";

export const Route = createFileRoute("/auth")({
  ssr: false,
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [seeding, setSeeding] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) navigate({ to: "/dashboard" });
    });
  }, [navigate]);

  const signIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Welcome back");
    navigate({ to: "/dashboard" });
  };

  const seed = async () => {
    setSeeding(true);
    try {
      const { data, error } = await supabase.functions.invoke("seed-demo");
      if (error) throw error;
      if ((data as any)?.skipped) toast.info("Demo data already present");
      else toast.success("Demo data seeded. Try md@pms.demo / Password123!");
    } catch (e: any) {
      toast.error(e.message ?? "Failed to seed");
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-background">
      <div className="hidden lg:flex flex-col justify-between bg-sidebar text-sidebar-foreground p-10">
        <div className="flex items-center gap-3">
          <div className="size-10 rounded-md bg-sidebar-primary grid place-items-center">
            <Building2 className="size-5 text-sidebar-primary-foreground" />
          </div>
          <span className="font-semibold tracking-tight text-lg">Performance Management</span>
        </div>
        <div className="space-y-3 max-w-md">
          <h1 className="text-3xl font-semibold leading-tight">Measure performance with structure.</h1>
          <p className="text-sm opacity-80">
            Weighted peer and management reviews, dashboards for every role, and exportable reports — built for teams that take growth seriously.
          </p>
        </div>
        <div className="text-xs opacity-60">© Performance Management System</div>
      </div>

      <div className="grid place-items-center p-6">
        <Card className="w-full max-w-md">
          <CardHeader>
            <CardTitle className="text-2xl">Sign in</CardTitle>
            <p className="text-sm text-muted-foreground">Enter your work credentials to continue.</p>
          </CardHeader>
          <CardContent>
            <form onSubmit={signIn} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input id="email" type="email" required value={email} onChange={e => setEmail(e.target.value)} placeholder="you@company.com" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="password">Password</Label>
                <Input id="password" type="password" required value={password} onChange={e => setPassword(e.target.value)} />
              </div>
              <Button type="submit" disabled={busy} className="w-full">
                {busy && <Loader2 className="size-4 mr-2 animate-spin" />} Sign in
              </Button>
            </form>

            <div className="mt-6 pt-6 border-t space-y-3">
              <p className="text-xs text-muted-foreground">
                First time? Seed demo data and try the MD account:
              </p>
              <Button type="button" variant="outline" className="w-full" onClick={seed} disabled={seeding}>
                {seeding && <Loader2 className="size-4 mr-2 animate-spin" />} Seed demo data
              </Button>
              <div className="text-xs text-muted-foreground space-y-1">
                <div><b>MD:</b> md@pms.demo / Password123!</div>
                <div><b>Manager:</b> manager.eng@pms.demo / Password123!</div>
                <div><b>Employee:</b> alex@pms.demo / Password123!</div>
              </div>
            </div>
            <div className="mt-4 text-center">
              <Link to="/" className="text-xs text-muted-foreground hover:underline">← Back home</Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
