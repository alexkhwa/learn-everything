# Daily Learn lesson format

The contract between the daily writing task and the app. A lesson is one file, `lesson.json` (schema: `schemas/daily-learn.schema.json`), published in `lessons/<topic-id>/` of the content repository (images beside it, in `images/`). The manifest schedules a topic for each date; every user gets the same file. A `revision` number (starting at 1) goes up whenever the lesson is corrected, so apps replace their saved copy. `npm run validate` enforces everything marked **checked** below. The instructions the daily task will follow are the next thing to be written (`pipeline/DAILY_LEARN.md`).

## Time and length
- About **6-7 minutes of reading** (about 1,400 words at 215 words a minute) plus **2-3 minutes of questions and extras**: about 9 minutes in all.
- No page over about 250 words (**checked**: warning at 320, error at 400).
- Lesson total: warning outside 1,250-1,550 words, error outside 900-2,000 (**checked**).

## Pages, in order (11 pages)
| # | `type` (`section`) | Purpose | Notes |
|---|---|---|---|
| 1 | `intro` | Hook and promise | A surprising opening, why it matters, a "by the end you'll know…" callout |
| 2 | `lesson` (`scene`) | Setting the scene | Where, when, who, background |
| 3 | `lesson` (`story`) | The story, part 1 | One idea per page |
| 4 | `lesson` (`story`) | The story, part 2 | |
| 5 | `check` | **Check yourself** | One multiple-choice question; can't be failed; nothing saved |
| 6 | `lesson` (`twist`) | What people get wrong | Myth vs fact, an unexpected consequence |
| 7 | `lesson` (`wider`) | **The wider picture** | Implications and global significance (see below) |
| 8 | `connections` | **Connections** | Three links to other areas |
| 9 | `quiz` | **End quiz** | 3-5 questions, one at a time, scored |
| 10 | `summary` | Summary sheet | Key points and key terms |
| 11 | `sources` | Sources | The file's `sources`, plus image credits |

Checked: intro first; the last four pages are connections, quiz, summary, sources; at least four lesson pages; exactly one `check`, placed between lesson pages.

## The wider picture and connections (required)
Every lesson says why its subject matters beyond itself, in a way suited to the area:
- **History:** what changed afterwards, and who it affected.
- **Science and inventions:** what it led to and what depends on it today.
- **Philosophy:** how the idea shapes debates and decisions now.
- **Economics and business:** who gained, who lost, what was learned.
- **Law, politics, culture and the rest:** the lasting consequence, and why people still talk about it.

The `connections` page gives three cards, each in a *different* area from the lesson's own: an area, a title, and a one-line reason. If a card is a topic in the catalogue it carries its `topicId`, and the app turns it into a link once that lesson exists. The lesson's `related` field lists 2-4 catalogue topic ids (**checked**: they must exist).

## Questions
- **Check yourself:** `question` with 2-4 `options`, an `answerIndex`, and an `explanation` shown whatever the answer. Continue unlocks once answered. Not scored or saved.
- **End quiz:** 3-5 questions in the same shape; true/false is two options and "which came first" is a two-option choice. The score is shown at the end and can be retried. The app keeps only the latest score per lesson, on the device.
- Checked: `answerIndex` is one of the options; each question's `sourceIds` exist.
- Every answer must be checkable from the lesson itself.

## Content blocks
Paragraph, heading, callout, list, keyTerm and quote, plus:
- `bigNumber`: a striking figure with a one-line label
- `timeline`: 3-6 dated steps
- `mythFact`: a myth and the fact against it
- `comparison`: a small two-column table
- `image`: see below

Text may use `**bold**` and `*italic*` only. The app skips block types it doesn't recognise.

## Sources and citations
- **3-6 real sources** the writer actually opened (checked: fewer than 3 is an error; more than 6 a warning).
- **Every paragraph cites at least one source** by id (**checked**). Quotes are short and attributed. Disputed or legendary claims are labelled as such in the text, never stated as fact.

## Images (Wikimedia Commons, with credits)
- Allowed licences only: public domain, CC0, CC BY and CC BY-SA. No non-commercial, no-derivatives or "fair use" files (**checked** by the schema's licence pattern).
- Every image has alt text and a `credit`: file title, author, licence and its link, the Commons page, and the date retrieved (**checked**).
- Images are **stored with the lesson** in `images/` (never loaded from Wikimedia live), resized so each is at most **200 KB** (**checked**), so offline reading works.
- One hero image plus up to three more; none if nothing suitable turns up.
- The writer notes in `reviewNotes` why each image was chosen. The first weeks of lessons should be spot-checked by a person.

## The bite
`bite.text` is a trailer for the lesson: about 70 words that make someone want to read it, standing on their own. It feeds the home page carousel. `npm run update-library` collects every lesson's bite into the library index, `lessons/index.json`.

## Review notes
`reviewNotes` is for the person reviewing: anything disputed or legendary, why each image was chosen, and any claim the writer was less sure of.

## Topic fields
`topic.id`, `area` and `tags` are copied from the topic catalogue (**checked**: they must match). `estimatedMinutes` is about 9 (a warning if it's more than 2 minutes off the length).
