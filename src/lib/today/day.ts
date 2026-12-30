/**
 * The day's three steps (plan 5.1, 5.2 and 10.3).
 *
 * Today's card is three rows and one button. This decides which row is next, what
 * each row says, and whether the day counts, so the screen draws and does not
 * decide. The rules, in the plan's words:
 *
 * - The steps are "shown in this order but are not locked: a person with four
 *   minutes on a bus can do only the warm up."
 * - "'Fix it' appears after the first scored call of the day." If the call made no
 *   fixes, the step uses the report's phrases; if there are none either it is done
 *   with "Nothing to fix today."
 * - Light needs the call. Full needs the warm up, the call and Fix it.
 * - "A day counts after a scored call or a finished warm up. 'Fix it' alone does
 *   not count."
 */

export type Target = "light" | "full";
export type StepName = "warmup" | "call" | "fixes";
export type StepState = "done" | "open" | "waiting" | "locked";

export interface DayFacts {
  target: Target;
  warmupDone: boolean;
  callDone: boolean;
  fixesDone: boolean;
  /** A finished call today whose report is being written. */
  reportPending?: boolean;
  /** A finished call today whose report failed. */
  reportFailed?: boolean;
  /** How many cards Fix it would show; 0 means "Nothing to fix today." */
  fixesAvailable: number;
  /** The next room's title and its persona, for the Call row. */
  nextRoom?: { title: string; persona: string; minutes: number };
  /** True when the next floor is still being built, so the call row says so. */
  nextFloorBuilding?: boolean;
  /** True when there are no call minutes left in the plan. */
  noCallMinutes?: boolean;
  /** True when the plan has ended. */
  planEnded?: boolean;
  /** True when the person has not made the placement call yet. */
  notPlaced?: boolean;
}

export interface DayStep {
  name: StepName;
  label: string;
  detail: string;
  state: StepState;
}

export interface DayView {
  steps: DayStep[];
  /** How many of the target's steps are done, e.g. "1 of 3 done". */
  done: number;
  of: number;
  /** The one primary button: the next open step, or null when the target is met. */
  next: { name: StepName; label: string } | null;
  /** True when the day's target is met. */
  met: boolean;
  /** True when this day counts towards the streak. */
  counts: boolean;
}

const ORDER: StepName[] = ["warmup", "call", "fixes"];

/** Which steps the target asks for. */
export function stepsFor(target: Target): StepName[] {
  return target === "light" ? ["call"] : ORDER;
}

/** Whether the day's target is met. */
export function targetMet(facts: DayFacts): boolean {
  if (!facts.callDone) return false;
  if (facts.target === "light") return true;
  return facts.warmupDone && facts.fixesDone;
}

/** "A day counts after a scored call or a finished warm up." Fix it alone does not. */
export function dayCounts(facts: Pick<DayFacts, "warmupDone" | "callDone">): boolean {
  return facts.warmupDone || facts.callDone;
}

function fixesDetail(facts: DayFacts): string {
  if (facts.reportFailed) return "Your report didn't finish";
  if (facts.reportPending) return "We are writing your report";
  if (!facts.callDone) return "opens after your call";
  if (facts.fixesAvailable === 0) return "Nothing to fix today.";
  return `${facts.fixesAvailable} card${facts.fixesAvailable === 1 ? "" : "s"} from today's call`;
}

function callDetail(facts: DayFacts): string {
  if (facts.planEnded) return "Your plan ended";
  if (facts.noCallMinutes) return "Call minutes come with a CareerMonke plan";
  if (facts.nextFloorBuilding) return "Your next floor is being built. Try a free scene for now.";
  if (!facts.nextRoom) return "The next open room";
  return `${facts.nextRoom.title}, with ${facts.nextRoom.persona} · ${facts.nextRoom.minutes} min`;
}

/**
 * The three rows, in the plan's order, with the state each one is in. A step after
 * a locked one is locked too: the call needs its minutes and the Fix it step needs
 * the call's report.
 */
export function dayView(facts: DayFacts): DayView {
  const wants = new Set(stepsFor(facts.target));
  const steps: DayStep[] = [
    {
      name: "warmup",
      label: "Warm up",
      detail: "5 cards from your last calls · 2 min",
      state: facts.warmupDone ? "done" : "open",
    },
    {
      name: "call",
      label: "Call",
      detail: callDetail(facts),
      state: facts.callDone
        ? "done"
        : facts.planEnded || facts.noCallMinutes
          ? "locked"
          : "open",
    },
    {
      name: "fixes",
      label: "Fix it",
      detail: fixesDetail(facts),
      state: facts.fixesDone
        ? "done"
        : !facts.callDone
          ? "waiting"
          : facts.reportPending
            ? "waiting"
            : facts.reportFailed
              ? "open"
              : facts.fixesAvailable === 0
                ? "done"
                : "open",
    },
  ];

  const done = steps.filter((step) => wants.has(step.name) && step.state === "done").length;
  const met = targetMet(facts);

  const firstOpen = steps.find((step) => wants.has(step.name) && step.state === "open");
  const next = met || !firstOpen ? null : { name: firstOpen.name, label: nextLabel(firstOpen.name) };

  return { steps, done, of: wants.size, next, met, counts: dayCounts(facts) };
}

function nextLabel(name: StepName): string {
  if (name === "warmup") return "Start warm up";
  if (name === "call") return "Start call";
  return "Fix 3 things";
}

/** The button under the today card, from the day's own state. */
export function primaryAction(view: DayView, facts: DayFacts): string | null {
  if (facts.notPlaced) return "Start your first call";
  if (view.met) return null;
  return view.next?.label ?? null;
}
