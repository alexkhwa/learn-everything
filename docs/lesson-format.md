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

### Bold and colour
Bold marks the words a reader should take away, and the app shows them in colour. A colour tag straight after the closing `**` picks the colour; without one, bold is blue.

| Write | Shows as | Use it for |
|---|---|---|
| `**plate tectonics**` | bold, **blue** | key terms, names and ideas (the default) |
| `**the handle was removed**{red}` | bold, **red** | myths, mistakes, dangers, losses, the thing that went wrong |
| `**not guilty**{green}` | bold, **green** | outcomes, breakthroughs, solutions, the thing that worked |

- Only `{blue}`, `{red}` and `{green}`, and only right after a bold phrase (**checked**: anything else, a stray tag or an unclosed `**` is an error).
- Use colour sparingly: a few bold phrases per page, and one or two red or green per lesson, so the colours keep their meaning.
- Works the same in the summary sheet, callouts and every other text field.

### Animation (nothing to write)
The app fades each block in (opacity only) as it scrolls into view. Lesson files need nothing for this: keep blocks short and in reading order, and the animation follows.

## Sources and citations
- **5 to 10 real sources, 5 to 8 ideally,** that the writer actually opened. A lesson is a synthesis of several kinds of sources, not a retelling of one encyclopedia. The rules (in `tools/sourcing.mjs`; warnings by default, errors with `validate.mjs --strict-sources`, which the studio requires before a lesson can be approved):
  - **Wikipedia under a quarter of the sources** (at most 1 of 5 to 8, 2 of 9 or 10). Use it to find better sources, not to carry the lesson.
  - **At least 3 different publishers.**
  - **At least 2 expert or primary sources**: original documents and first-hand accounts, scholarly work, museums, archives, libraries, universities, government agencies, books by experts.
  - **No single source behind more than 40% of the citations**, and each story page should draw on at least two sources.
  - Each source may say what kind it is: `"type": "primary" | "scholarly" | "institution" | "journalism" | "reference" | "book"`. Without it, the checker guesses from the address.
- **Something an encyclopedia summary wouldn't give**: at least one direct quote from someone who was there (a letter, a diary, a transcript, an interview), and at least one point where sources disagree, or a common myth corrected, with who says what.
- **Every paragraph cites at least one source** by id (**checked**). Quotes are short and attributed. Disputed or legendary claims are labelled as such in the text, never stated as fact.

## Images (Wikimedia Commons, with credits)
- Allowed licences only: public domain, CC0, CC BY and CC BY-SA. No non-commercial, no-derivatives or "fair use" files (**checked** by the schema's licence pattern).
- Every image has alt text and a `credit`: file title, author, licence and its link, the Commons page, and the date retrieved (**checked**).
- **Link, don't download (preferred):** run `node tools/commons-image.mjs link "File:Name.jpg" --width 800` and use the `url` (Wikimedia Commons' own scaled copy, on upload.wikimedia.org or thumb.wikimedia.org), `width`, `height` and `credit` it prints. The app loads the picture when the page is shown, so nothing is added to the repository; without a connection the picture is simply left out (**checked**: only those two hosts, no extra parameters).
- Or store the image with the lesson in `images/`, resized so it is at most **200 KB** (**checked**), for a picture that must work offline.
- **Aim for 3-5 pictures:** one on the intro page (the first thing a reader sees), then one on most story pages, each next to the paragraph it illustrates and with a caption saying what it shows and why it matters. Pictures make a lesson far more engaging.
- Only real, freely licensed images: if nothing suitable turns up on the Commons, fewer pictures, or none, is fine. Never invent or generate images to fill the gap; at most one simple diagram may be drawn when the idea really needs one (for example a probability puzzle).
- The writer notes in `reviewNotes` why each image was chosen. The first weeks of lessons should be spot-checked by a person.

## The bite
`bite.text` is a trailer for the lesson: about 70 words that make someone want to read it, standing on their own. It feeds the home page carousel. `npm run update-library` collects every lesson's bite into the library index, `lessons/index.json`.

## Review notes
`reviewNotes` is for the person reviewing: anything disputed or legendary, why each image was chosen, and any claim the writer was less sure of.

## Topic fields
`topic.id`, `area` and `tags` are copied from the topic catalogue (**checked**: they must match). `estimatedMinutes` is about 9 (a warning if it's more than 2 minutes off the length).
