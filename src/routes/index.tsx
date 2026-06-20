import { createFileRoute, Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { useTheme } from "@/lib/theme";
import { BarChart3, Users, ShieldCheck } from "lucide-react";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Performance Management System" },
      { name: "description", content: "Enterprise PMS with weighted peer + management reviews, role dashboards, and exportable reports." },
    ],
  }),
  component: Landing,
});

function Landing() {
  const { theme } = useTheme();

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="size-8 grid place-items-center">
              <img
                src="/logo.svg"
                alt="Company logo"
                className="h-10 w-30"
              />
            </div>
            <span className="font-semibold tracking-tight">PMS</span>
          </div>
          <Link to="/auth"><Button>Sign in</Button></Link>
        </div>
      </header>
      <section className="max-w-6xl mx-auto px-6 py-20 md:py-28">
        <h1 className="text-4xl md:text-6xl font-semibold tracking-tight max-w-3xl">
          Performance reviews that actually reflect the team.
        </h1>
        <p className="mt-6 text-lg text-muted-foreground max-w-2xl">
          50% peer, 50% management — weighted automatically across ten standardized
          competencies. Role-aware dashboards from Employee to Managing Director.
        </p>
        <div className="mt-8 flex gap-3">
          <Link to="/auth"><Button size="lg">Get started</Button></Link>
        </div>
      </section>
      <section className="max-w-6xl mx-auto px-6 pb-20 grid md:grid-cols-3 gap-6">
        {[
          { icon: BarChart3, title: "Weighted scoring", body: "Per-question and overall scores blend peer and management input." },
          { icon: Users, title: "Five roles", body: "Employee, Manager, Coordinator, Director, MD — each with the right dashboard." },
          { icon: ShieldCheck, title: "Secure by default", body: "Row-level security, role checks, and audit logging on every submission." },
        ].map((f, i) => (
          <div key={i} className="rounded-lg border bg-card p-6">
            <f.icon className="size-5 text-primary" />
            <h3 className="mt-3 font-semibold">{f.title}</h3>
            <p className="mt-1 text-sm text-muted-foreground">{f.body}</p>
          </div>
        ))}
      </section>
    </div>
  );
}
