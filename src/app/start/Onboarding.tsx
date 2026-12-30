"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { ProgressBar } from "@/components/ui/ProgressBar";
import {
  AUDIO_CONSENT_CHECKBOX_LABEL,
  AUDIO_CONSENT_TEXT,
  AUDIO_CONSENT_VERSION,
} from "@/shared/consent";
import type { ProfilePatch } from "@/shared/schemas";

/**
 * Onboarding, as the eight screens the design shows (plan 10.2, DEVIATIONS 23):
 * goal, name, job, experience, comfort, daily target, reminder, the voice notice.
 *
 * Answers save at every step, so closing the tab loses nothing: each step PATCHes
 * /api/profile and the page resumes on the first unanswered one. Nothing is
 * pre-ticked, and the two boxes on the last screen are separate.
 */

type Step = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;

export interface OnboardingAnswers {
  track?: "interview" | "office" | "service";
  displayName?: string;
  targetRole?: string;
  experience?: "student" | "fresher" | "1_3" | "4_plus";
  comfort?: 1 | 2 | 3 | 4;
  dailyTarget?: "light" | "full";
  reminderHour?: number | null;
}

const TRACKS = [
  { value: "interview", title: "Interviews", line: "Get the job" },
  { value: "office", title: "Office talk", line: "Speak up at work" },
  { value: "service", title: "Customers", line: "Handle any call" },
] as const;

const EXPERIENCE = [
  { value: "student", label: "Student" },
  { value: "fresher", label: "Fresher" },
  { value: "1_3", label: "1 to 3 years" },
  { value: "4_plus", label: "4 years or more" },
] as const;

const COMFORT = [
  { value: 1, title: "I avoid it", line: "I know words but go quiet" },
  { value: 2, title: "I manage, slowly", line: "I stop to think a lot" },
  { value: 3, title: "Fine, with mistakes", line: "People understand me" },
  { value: 4, title: "Comfortable", line: "I want polish" },
] as const;

const REMINDERS = [
  { value: 9, label: "Morning, 9 AM" },
  { value: 13, label: "Lunch, 1 PM" },
  { value: 20, label: "Evening, 8 PM" },
  { value: null, label: "Don't remind me" },
] as const;

function Choice({
  title,
  line,
  selected,
  onSelect,
}: {
  title: string;
  line?: string;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={`w-full rounded-card border p-4 text-left transition-colors ${
        selected ? "border-blue bg-blue-soft" : "border-line bg-card hover:bg-ground"
      }`}
    >
      <span className="block font-semibold text-navy">{title}</span>
      {line ? <span className="mt-0.5 block text-sm text-muted">{line}</span> : null}
    </button>
  );
}

export function Onboarding({ initial }: { initial: OnboardingAnswers }) {
  const router = useRouter();
  const [answers, setAnswers] = useState<OnboardingAnswers>(initial);
  const [step, setStep] = useState<Step>(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [under18, setUnder18] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [ageOk, setAgeOk] = useState(false);

  async function save(patch: ProfilePatch): Promise<boolean> {
    setSaving(true);
    setError(null);
    try {
      const response = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (!response.ok) {
        setError("We couldn't save that. Try again.");
        return false;
      }
      return true;
    } catch {
      setError("We couldn't save that. Check your connection and try again.");
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function next(patch: ProfilePatch) {
    const saved = await save(patch);
    if (!saved) return;
    setAnswers((current) => ({ ...current, ...patch } as OnboardingAnswers));
    if (step < 7) setStep((step + 1) as Step);
  }

  async function finish(skipFirstCall: boolean) {
    const saved = await save({});
    if (!saved) return;
    const response = await fetch("/api/consent", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ version: AUDIO_CONSENT_VERSION, ageConfirmed: true }),
    });
    if (!response.ok) {
      setError("We couldn't save that. Try again.");
      return;
    }
    router.push(skipFirstCall ? "/today" : "/call/placement");
  }

  if (under18) {
    return (
      <main className="mx-auto max-w-md px-5 py-16 text-center">
        <h1 className="text-[28px] font-bold leading-8">Speak is for people 18 and over</h1>
        <p className="mt-3 text-muted">You can come back when you are 18. Nothing you entered has been kept.</p>
        <div className="mt-6">
          <Button variant="secondary" onClick={() => setUnder18(false)}>
            Close
          </Button>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-md px-5 pb-10">
      <div className="flex items-center gap-3 py-4">
        <Button variant="quiet" onClick={() => setStep((Math.max(0, step - 1) as Step))} aria-label="Back">
          Back
        </Button>
        <div className="flex-1">
          <ProgressBar value={step + 1} max={8} label={`Step ${step + 1} of 8`} />
        </div>
      </div>

      {step === 0 ? (
        <section>
          <h1 className="text-[28px] font-bold leading-8">What do you want to get better at?</h1>
          <div className="mt-6 space-y-3">
            {TRACKS.map((track) => (
              <Choice
                key={track.value}
                title={track.title}
                line={track.line}
                selected={answers.track === track.value}
                onSelect={() => void next({ track: track.value })}
              />
            ))}
          </div>
        </section>
      ) : null}

      {step === 1 ? (
        <section>
          <h1 className="text-[28px] font-bold leading-8">What should I call you?</h1>
          <label className="mt-6 block">
            <span className="sr-only">Name</span>
            <input
              value={answers.displayName ?? ""}
              maxLength={40}
              onChange={(event) => setAnswers({ ...answers, displayName: event.target.value })}
              className="w-full rounded-xl border border-line bg-card px-4 py-3 text-base"
              placeholder="Kiran"
            />
          </label>
          <p className="mt-2 text-sm text-muted">You can leave this empty.</p>
          <div className="mt-6">
            <Button busy={saving} onClick={() => void next({ displayName: answers.displayName ?? null })}>
              Continue
            </Button>
          </div>
        </section>
      ) : null}

      {step === 2 ? (
        <section>
          <h1 className="text-[28px] font-bold leading-8">What job do you have, or want?</h1>
          <label className="mt-6 block">
            <span className="sr-only">Job</span>
            <input
              value={answers.targetRole ?? ""}
              maxLength={60}
              onChange={(event) => setAnswers({ ...answers, targetRole: event.target.value })}
              className="w-full rounded-xl border border-line bg-card px-4 py-3 text-base"
              placeholder="Project coordinator"
            />
          </label>
          <p className="mt-2 text-sm text-muted">I use this to make your calls feel real. You can leave it empty.</p>
          <div className="mt-6">
            <Button busy={saving} onClick={() => void next({ targetRole: answers.targetRole ?? null })}>
              Continue
            </Button>
          </div>
        </section>
      ) : null}

      {step === 3 ? (
        <section>
          <h1 className="text-[28px] font-bold leading-8">How long have you worked?</h1>
          <div className="mt-6 space-y-3">
            {EXPERIENCE.map((option) => (
              <Choice
                key={option.value}
                title={option.label}
                selected={answers.experience === option.value}
                onSelect={() => void next({ experience: option.value })}
              />
            ))}
          </div>
        </section>
      ) : null}

      {step === 4 ? (
        <section>
          <h1 className="text-[28px] font-bold leading-8">How does speaking English feel today?</h1>
          <div className="mt-6 space-y-3">
            {COMFORT.map((option) => (
              <Choice
                key={option.value}
                title={option.title}
                line={option.line}
                selected={answers.comfort === option.value}
                onSelect={() => void next({ comfort: option.value as 1 | 2 | 3 | 4 })}
              />
            ))}
          </div>
        </section>
      ) : null}

      {step === 5 ? (
        <section>
          <h1 className="text-[28px] font-bold leading-8">How much can you do each day?</h1>
          <div className="mt-6 space-y-3">
            <Choice
              title="Light"
              line="One call, about 5 minutes"
              selected={answers.dailyTarget === "light"}
              onSelect={() => void next({ dailyTarget: "light" })}
            />
            <Choice
              title="Full"
              line="Warm up, call and fixes, about 10 minutes"
              selected={answers.dailyTarget === "full"}
              onSelect={() => void next({ dailyTarget: "full" })}
            />
          </div>
        </section>
      ) : null}

      {step === 6 ? (
        <section>
          <h1 className="text-[28px] font-bold leading-8">When should I remind you?</h1>
          <div className="mt-6 space-y-3">
            {REMINDERS.map((option) => (
              <Choice
                key={String(option.value)}
                title={option.label}
                selected={answers.reminderHour === option.value}
                onSelect={() => void next({ reminderHour: option.value })}
              />
            ))}
          </div>
        </section>
      ) : null}

      {step === 7 ? (
        <section>
          <h1 className="text-[28px] font-bold leading-8">One last thing before we talk</h1>
          <p className="mt-4 text-sm text-navy">{AUDIO_CONSENT_TEXT}</p>
          <label className="mt-4 flex items-start gap-3 text-sm">
            <input type="checkbox" checked={agreed} onChange={(event) => setAgreed(event.target.checked)} className="mt-1 size-5" />
            <span>{AUDIO_CONSENT_CHECKBOX_LABEL}</span>
          </label>
          <label className="mt-3 flex items-start gap-3 text-sm">
            <input type="checkbox" checked={ageOk} onChange={(event) => setAgeOk(event.target.checked)} className="mt-1 size-5" />
            <span>I am 18 or older</span>
          </label>
          <div className="mt-6">
            <Button busy={saving} disabled={!agreed || !ageOk} onClick={() => void finish(false)}>
              Call Kullu
            </Button>
          </div>
          <div className="mt-3 flex flex-col items-start gap-2">
            <Button variant="quiet" onClick={() => void finish(true)}>
              Skip the first call
            </Button>
            <Button variant="quiet" onClick={() => setUnder18(true)}>
              I&apos;m under 18
            </Button>
          </div>
        </section>
      ) : null}

      {error ? (
        <div className="mt-6">
          <Notice tone="error" title={error}>
            <Button variant="secondary" onClick={() => void save({})}>
              Try again
            </Button>
          </Notice>
        </div>
      ) : null}
    </main>
  );
}
