# Openly licensed practice material

Everything in this folder was downloaded on 2026-12-16 from sources that allow reuse, **including commercial use**, as long as the credit and licence rules below are followed. It is raw material for building practice content. The website does not serve it (it is not under `public/` or `src/`), and none of it is copied from an official Oxford ELLT, IELTS or Duolingo English Test paper.

These files keep the licences they came with. They are **not** covered by this project's own licence. `SOURCES.json` lists every file with its source, licence and checksum, and `tests/content-sources.test.mjs` fails if the two drift apart.

## What is here

| Folder | What | Licence | Credit needed |
|---|---|---|---|
| `voa-learning-english/` | 65 articles (50,190 words) and 14 audio readings (26.1 MB) from VOA Learning English | Public domain | Yes, asked for: "VOA Learning English" |
| `onestopenglish/` | 189 articles, each at 3 reading levels (Elementary, Intermediate, Advanced) | CC BY-SA 4.0 | Yes, and cite the paper |
| `wordlists/ngsl-nawl/` | New General Service List 1.2 (2,809 words) and New Academic Word List 1.2 (957 words) | CC BY-SA 4.0 | Yes |
| `wordlists/cefr-j/` | CEFR-J Wordlist 1.6: 7,801 entries labelled A1 to B2 | Free with acknowledgement | Yes, exact citation in `CREDITS.md` |
| `tatoeba/` | 305 recorded sentences (10.0 MB) and 6,000 CC0 sentences | Sentences CC BY 2.0 FR (some CC0); recordings CC BY 4.0 | Credit "Tatoeba contributors", link to tatoeba.org |

Ready-to-paste credit lines are in `CREDITS.md`.

## Rules before you use any of it

1. **Credit.** Show the lines from `CREDITS.md` on a credits page in the app, or beside the exercise that uses the material.
2. **Share-alike** (OneStopEnglish, NGSL and NAWL). If you publish an adapted version of the texts or lists, release that adapted version under CC BY-SA 4.0 and say what you changed. Questions, answer keys and explanations you write yourself are your own.
3. **VOA.** The "Voice of America" and "VOA" names and logos are not ours to use. Credit the articles, but do not suggest VOA backs this site. Articles that include Associated Press, Reuters or AFP material were left out because that material is copyrighted.
4. **Tatoeba.** Sentences are written and recorded by volunteers and have not been reviewed. Read each one before it reaches a learner. Recordings that Tatoeba lists as non-commercial, no-derivatives, share-alike or unspecified were left out.
5. **Re-checking.** Terms can change. Before shipping something built from a source, open its terms page (links in `SOURCES.json`) and confirm they still say the same.

## How each source was prepared

- **VOA Learning English.** Collected from the front pages of 10 sections (119 articles). 42 with Associated Press, Reuters or AFP material and 12 "News Words" pages with no article text were dropped, leaving the 65 here, from 8 of the sections (Words & Their Stories: 12, Everyday Grammar: 12, Science & Technology: 3, Arts & Culture: 1, Education Tips: 9, Ask a Teacher: 12, American Stories: 12, As It Is: 4). Kept the headline, byline, date, text and the glossary headwords. Dropped the glossary definitions, photos and video. The 14 audio files are the MP3s published on the pages (64 kbps), checksummed; the other articles keep their audio link in `articles.json`.
- **OneStopEnglish.** Source commit `37f8db3`. Elementary and Advanced come from the one-text-per-file folder. The Intermediate files had lost every curly quote, apostrophe and dash, so those were restored by lining the words up against the CSV edition; the CSV edition itself has pasted-in text in places, so it was used for punctuation only. Then repaired character damage: Mac-encoded quotes, euro signs and accented letters in the Intermediate level, control codes standing in for accents, and broken ligatures ("signi cant" to "significant", several hundred fixes). Wording is otherwise unchanged. A few typos from the source remain (for example "ona live map" in ose-089, advanced). `LICENSE-CC-BY-SA-4.0.md` is the licence text that shipped with the corpus.
- **NGSL and NAWL.** Unchanged copies of the "stats" and "lemmatized for teaching" files, plus the 52 supplementary words. `NAWL_12_lemmatized_for_teaching.csv` is Latin-1 with Windows line endings; the others are UTF-8 or ASCII.
- **CEFR-J.** The original workbook, plus the `ALL` sheet as CSV and the workbook's README sheet as text.
- **Tatoeba.** From the English sentence export and the audio index (both dated 2026-12-12). Kept sentences of 6 to 18 words that start with a capital letter and end with a full stop, question mark or exclamation mark, contain no digits or symbols, and do not match a blocklist of sensitive topics (violence, sex, drugs, religion, politics, crime and similar). Recordings are limited to those Tatoeba lists as CC BY 4.0, picked at random from speakers Them (150), rul (150), JK_Summerlin (3), NurseMeeks (2); each is under 15 seconds (average 2.6 s). The CC0 file is a random sample of 6,000 sentences from the CC0 export, filtered the same way.

## What was deliberately not downloaded

- **Official free tests**: Oxford ELLT sample tests, IELTS sample questions and the British Council practice tests, the Duolingo English Test practice test. They are free to take but all rights are reserved, so the site should link to them instead.
- **Common Voice** speech data: labelled CC0, but the current download terms could not be confirmed and the files are several gigabytes.
- **Non-commercial or unclear licences**: Cambridge research datasets, UniversalCEFR, OpenStax books that are CC BY-NC-SA, British Council LearnEnglish, Test-English, 7ESL, EF SET. The app can charge for units and show a sponsor, so non-commercial licences are unusable.
- **CEFR-J Grammar Profile and Text Profile**: no licence statement on the download page. **NGSL "definitions in easy English" sheets**: left out because it is not stated whether the definitions come from a third-party dictionary.
- **VOA photos, video and agency stories** (Associated Press, Reuters, AFP).

## Fetching it again

Sources and terms pages are in `SOURCES.json`. Tatoeba clips come from `https://audio.tatoeba.org/sentences/eng/<sentence id>.mp3` (fetch one at a time, a second apart). VOA pages are listed per article in `articles.json`.
