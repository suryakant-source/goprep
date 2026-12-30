import { notFound } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Chip } from "@/components/ui/Chip";
import { EmptyState } from "@/components/ui/EmptyState";
import { Notice } from "@/components/ui/Notice";
import { PageHeader } from "@/components/ui/PageHeader";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { ScoreDial } from "@/components/ui/ScoreDial";
import { Skeleton } from "@/components/ui/Skeleton";
import { Window } from "@/components/ui/Window";
import { readPhase2Users } from "@/lib/flags";

/**
 * Every component in every state (plan task A1), so a screen is assembled from
 * parts that were looked at rather than parts that were assumed.
 *
 * Development only: a 404 in production unless PHASE2_USERS names someone, which is
 * how the team looks at it on the deployed site while the screens are built.
 */
export const dynamic = "force-dynamic";

export default function KitPage() {
  const dev = process.env.NODE_ENV !== "production";
  if (!dev && readPhase2Users().mode === "off") notFound();

  return (
    <main className="mx-auto max-w-2xl px-5 pb-24">
      <PageHeader title="Kit" subtitle="Every component, every state. Not a product screen." />

      <section className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">Buttons</h2>
        <div className="flex flex-wrap gap-3">
          <Button>Start call</Button>
          <Button variant="secondary">See my path</Button>
          <Button variant="quiet">Skip for now</Button>
          <Button busy>Writing the report</Button>
          <Button disabled>Disabled</Button>
        </div>
      </section>

      <section className="mt-8 space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">Cards and chips</h2>
        <Card>
          <p className="font-semibold text-navy">Warm up</p>
          <p className="text-sm text-muted">5 cards from your last calls, 2 min</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Chip>Goal 1</Chip>
            <Chip tone="open">Open</Chip>
            <Chip tone="done">Done</Chip>
          </div>
        </Card>
      </section>

      <section className="mt-8 space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">Windows</h2>
        <div className="grid grid-cols-4 gap-2">
          <Window state="lit" label="Done" />
          <Window state="open" label="Open" />
          <Window state="dark" label="Locked" />
          <Window state="rest" label="Rest" />
        </div>
        <div className="grid grid-cols-7 gap-1">
          {["M", "T", "W", "T", "F", "S", "S"].map((day, index) => (
            <Window key={day + index} state={index < 4 ? "lit" : index === 4 ? "today" : "dark"} label={day} />
          ))}
        </div>
      </section>

      <section className="mt-8 space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">Progress and score</h2>
        <ProgressBar value={3} max={5} label="Cards answered" />
        <div className="flex items-center gap-6">
          <ScoreDial score={32} size={96} />
          <ScoreDial score={65} size={96} />
          <ScoreDial score={91} size={96} />
        </div>
      </section>

      <section className="mt-8 space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">Notices</h2>
        <Notice tone="info">Your progress is safe.</Notice>
        <Notice tone="warn" title="Your report didn't finish">
          Your call is saved.
          <div className="mt-3">
            <Button variant="secondary">Try again</Button>
          </div>
        </Notice>
        <Notice tone="error" title="We couldn't write this report">
          Your call is saved.
        </Notice>
      </section>

      <section className="mt-8 space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">Loading</h2>
        <Card>
          <Skeleton className="h-4 w-1/3" />
          <Skeleton className="mt-2 h-4 w-2/3" />
          <Skeleton className="mt-2 h-4 w-1/2" />
        </Card>
      </section>

      <section className="mt-8">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">Empty</h2>
        <Card>
          <EmptyState title="No cards yet" action={<Button variant="secondary">Make a call</Button>}>
            Make your first call and we will build cards from what you say.
          </EmptyState>
        </Card>
      </section>
    </main>
  );
}
