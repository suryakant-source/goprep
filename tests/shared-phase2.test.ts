import { describe, expect, it } from "vitest";
import {
  ConsentRequestSchema,
  CreatePathRequestSchema,
  DeleteAccountSchema,
  EventBatchSchema,
  PractiseResultsSchema,
  ProfilePatchSchema,
  RealtimeTokenRequestSchema,
} from "@/shared/schemas";

const uuid = "6f1f5b9e-6a1c-4f3e-9d1a-2b3c4d5e6f70";

describe("PATCH /api/profile", () => {
  it("accepts one field and rejects an unknown one", () => {
    expect(ProfilePatchSchema.safeParse({ displayName: "Kiran" }).success).toBe(true);
    expect(ProfilePatchSchema.safeParse({}).success).toBe(true);
    expect(ProfilePatchSchema.safeParse({ difficulty: 4 }).success).toBe(false);
  });

  it("keeps the lengths the database keeps", () => {
    expect(ProfilePatchSchema.safeParse({ displayName: "a".repeat(41) }).success).toBe(false);
    expect(ProfilePatchSchema.safeParse({ targetRole: "a".repeat(61) }).success).toBe(false);
  });
});

describe("POST /api/consent", () => {
  it("needs the version and a ticked age box", () => {
    expect(ConsentRequestSchema.safeParse({ version: "2027-01-paid-1", ageConfirmed: true }).success).toBe(true);
    expect(ConsentRequestSchema.safeParse({ version: "2027-01-paid-1" }).success).toBe(false);
    expect(ConsentRequestSchema.safeParse({ version: "2027-01-paid-1", ageConfirmed: false }).success).toBe(false);
  });
});

describe("POST /api/path", () => {
  it("takes the three modes and nothing else", () => {
    expect(CreatePathRequestSchema.safeParse({ mode: "first" }).success).toBe(true);
    expect(CreatePathRequestSchema.safeParse({ mode: "new_area", track: "office" }).success).toBe(true);
    expect(CreatePathRequestSchema.safeParse({ mode: "again" }).success).toBe(false);
  });
});

describe("POST /api/realtime/token", () => {
  it("defaults the kind to a free scene", () => {
    const parsed = RealtimeTokenRequestSchema.parse({ tutorStyle: "kind" });
    expect(parsed.kind).toBe("scene");
  });

  it("wants a uuid for a lesson and a scene id for a scene", () => {
    expect(RealtimeTokenRequestSchema.safeParse({ kind: "lesson", lessonId: uuid, tutorStyle: "kind" }).success).toBe(true);
    expect(RealtimeTokenRequestSchema.safeParse({ kind: "lesson", lessonId: "1", tutorStyle: "kind" }).success).toBe(false);
    expect(RealtimeTokenRequestSchema.safeParse({ kind: "scene", sceneId: "office_explain_delay", tutorStyle: "kind" }).success).toBe(true);
  });
});

describe("POST /api/practise/[set]", () => {
  it("takes at most twenty results", () => {
    const results = (n: number) => Array.from({ length: n }, () => ({ id: uuid, correct: true }));
    expect(PractiseResultsSchema.safeParse({ key: "warmup:2027-01-08", results: results(20) }).success).toBe(true);
    expect(PractiseResultsSchema.safeParse({ key: "warmup:2027-01-08", results: results(21) }).success).toBe(false);
  });
});

describe("POST /api/events", () => {
  it("takes names from the fixed list only", () => {
    expect(EventBatchSchema.safeParse({ events: [{ name: "call_started", props: { kind: "lesson" } }] }).success).toBe(true);
    expect(EventBatchSchema.safeParse({ events: [{ name: "transcript_dump", props: {} }] }).success).toBe(false);
  });
});

describe("DELETE /api/account", () => {
  it("needs the typed confirmation", () => {
    expect(DeleteAccountSchema.safeParse({ confirm: "delete" }).success).toBe(true);
    expect(DeleteAccountSchema.safeParse({ confirm: "yes" }).success).toBe(false);
  });
});
