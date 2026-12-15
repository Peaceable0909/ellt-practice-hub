# ELLTPulse — English exam practice (ELLT & IELTS)

Independent study tool. Not affiliated with, endorsed by, or sponsored by Oxford University Press, Cambridge, IELTS or any exam board.

Live at: https://ellt-practice-hub.vercel.app

Supabase project: elltpulse (eu-west-1, dedicated)
Last updated: 2026-05-24 09:24 UTC

## Duolingo English Test (DET) practice

`/det` has practice for every DET question type: Read and Complete, Read and Select, Fill in the Blanks, Listen and Type, Interactive Reading, Interactive Listening, Read Aloud, Write/Speak About the Photo, Interactive Writing, Read Then Speak, Listen Then Speak, Writing Sample and Speaking Sample, plus a Quick Check mix.

- The questions, audio and photos come from Duolingo's official "Sample Questions" booklet (March 2025), which Duolingo publishes for test preparation. Content (c) Duolingo, Inc. This site is independent and not affiliated with Duolingo.
- Code: `src/components/DET/` (screens and drills) and `src/lib/det/` (question types, scoring, speech, AI feedback). Data: `src/data/det/*.js`. Media: `public/audio/det/` and `public/img/det/photos/`.
- Reading and listening are scored in the browser. Writing and speaking go through `/api/feedback` (signed-in users only, see the env vars above). Speaking uses the browser's own speech recognition (Chrome, Edge, Safari); without it, students type their answer.
- Results are saved to `ellt_test_results` with `test_id = det:<question type>:<session>` and are kept out of the ELLT band statistics, because DET scores are practice estimates on a different scale.
