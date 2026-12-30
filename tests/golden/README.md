# The golden set (plan 6.4)

The plan asks for a check on whether the scoring is any good: the developer and the owner each score 20 real
transcripts by hand against the same rubric, and the report model must be within 1 point of the human average
on at least 85% of the 80 ratings and agree on "goal met" for at least 90% of the 60 goals. The same call's
score must not move by more than 8 points across two runs.

**This set cannot be built yet, and that is why it is empty.** It needs real transcripts from real calls, with
the speaker's permission, and until P0-1 and P0-2 are live and gate G0 has passed there are none. A made-up
transcript would test the prompt against my own writing, not against the speech-to-text this product runs on.

## What goes in a file here

One JSON file per call, named `call-<n>.json`, with names, employers and phone numbers removed:

```json
{
  "scene": "interview_recruiter_screening",
  "difficulty": 3,
  "transcript": [{ "speaker": "user", "text": "..." }, { "speaker": "ai", "text": "..." }],
  "userSpeakingMs": 96000,
  "consent": "what the person agreed to, in one line",
  "human": { "fluency": 3, "clarity": 3, "grammar": 2, "confidence": 3, "goals": [true, false, false] }
}
```

`human` holds two raters' scores until they agree, then their average. A test that reads this directory and
scores each file through `scoreCall` is the check in 6.4; it is not written yet because there is nothing to run
it on.

## The model switch depends on this

Plan 9.2 makes `gemini-3.5-flash-lite` the default and `gemini-3.8-flash` the fallback "if it passes 6.4". The
defaults are switched in `src/lib/report/provider.ts` with that condition recorded; the result of 6.4 is what
confirms or reverses it, and it is written down for the owner in the pull request that made the change.
