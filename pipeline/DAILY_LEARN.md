# Daily Read: instructions for the daily writing task

These are the instructions a scheduled Claude session follows to write one Daily Read lesson a day. It is the solution for now: it runs on the owner's Claude account. A later version should not need that account (see `docs/on-device-ai.md`, "Writing lessons on a local model").

Suggested schedule: every day at **00:02 Paris time** (Europe/Paris), writing the lesson for **the day after tomorrow**, so a failed run can be retried and the owner has a day to review.

---

## The task (paste this as the scheduled prompt)

You are writing tomorrow-but-one's Daily Read lesson for the Learn Everything app. Work in two repositories: `alexkhwa/learn-everything` (the app: tools, schemas, the lesson format) and `alexkhwa/learn-everything-content-public` (the content). Clone both side by side and run `npm ci` in the app repository. Follow every step; stop and report if one fails.

### 1. Choose the topic
- Read `topics.json` in the content repository. Choose one topic with `"used": false`.
- Choose **at random**, but avoid an area used in the last 7 scheduled days (see `manifest.json` `days`) and prefer `known` or `mid` levels about four days in five, `niche` one day in five.
- The date is today + 2 days (YYYY-MM-DD, Paris time). If `manifest.json` already has that date, stop: nothing to do.

### 2. Research
- Open and read **5 to 8 real sources** (never more than 10) about the topic, of several kinds. Only cite sources you actually opened and read. The validator's `--strict-sources` rules (see "Sources and citations" in `docs/lesson-format.md`) must pass:
  - Wikipedia under a quarter of the sources (at most 1 of 5 to 8). Start from it if you like, then follow its references to better ones.
  - At least 3 publishers, and at least 2 expert or primary sources: the museum or archive that holds the object or papers, a university or government page, a journal article, an original document or first-hand account, a book by an expert.
  - Also look for: Britannica or another edited encyclopedia, long-form journalism (Smithsonian Magazine, BBC, The Guardian, The New York Times, History Today), and for science a journal or the agency that did the work (NASA, a national geological survey).
  - Set each source's `type`.
- Find **at least one direct quote** from someone who was there, and **at least one point where sources disagree** or a myth is corrected. These are what make a lesson more than an encyclopedia summary.
- Write down the facts you will use, each with the source it came from. Where sources disagree, or a story is a legend, say so in the lesson; never state it as fact.

### 3. Write the lesson
Follow `docs/lesson-format.md` in the app repository exactly. In short:
- File `lessons/<topic-id>/lesson.json`, schema `schemas/daily-learn.schema.json`, `revision: 1`, `sample: false`, `generator.reviewed: false`, `generator.method: "ai-assisted"`.
- The arc: intro, setting the scene, the story (two pages), a check-yourself question between story pages, an extra page if it helps, the twist (often a myth and the fact), the wider picture, connections (three cards in other areas, with catalogue `topicId`s where they exist), a quiz (3-5 questions), the summary sheet, sources.
- About **1,400 words of reading** (the validator warns outside 1,250-1,550); no page over about 250 words; plain, vivid English for a curious adult; every paragraph cites at least one source by id.
- **Bold** the few words a reader should take away; tag one or two with colour: `**the mistake**{red}` for myths, dangers and losses, `**the result**{green}` for outcomes and breakthroughs (blue is the default). See "Bold and colour" in the lesson format.
- The `bite`: about 70 words that make someone want to read it, ending on a question.
- `related`: 2-4 catalogue topic ids. `reviewNotes`: what you checked, what a person should double-check, and why each picture was chosen.

### 4. Pictures (optional, links only)
- Aim for 3-5 pictures from **Wikimedia Commons** (public domain, CC0, CC BY or CC BY-SA only): one on the intro page, others beside the paragraph they illustrate.
- Do **not** download them. For each, run `node tools/commons-image.mjs link "File:Name.jpg" --width 800` in the app repository and use the `url`, `width`, `height` and `credit` it prints. The app loads the picture when the page is shown.
- If nothing clearly fits, use fewer pictures or none. Never generate images.

### 5. Schedule it and check it
- Add the day to `manifest.json` `days`: `{ "date": "<date>", "dailyLearn": "lessons/<topic-id>/lesson.json", "topicId": "<topic-id>" }`, keep `days` sorted, set `latest` to the newest date.
- In `topics.json`, set that topic's `"used"` to `true` (edit only that line).
- From the app repository run `node tools/update-library.mjs ../learn-everything-content-public` and then `node tools/validate.mjs ../learn-everything-content-public`, and check the new lesson with `node tools/validate.mjs --strict-sources ../learn-everything-content-public/lessons/<topic-id>/lesson.json`. Fix every error; fix warnings where you can (word counts especially).

### 6. Publish for review
- From the app repository run `npm run publish -- -m "Daily Read for <date>: <title>"`. This scans for private information and pushes to the content repository's **`review`** branch, never `main`. The owner merges `review` into `main` on GitHub.

### 7. Report
Reply with: the date and topic, the area, word count, sources used, pictures used (or why none), anything the validator warned about, and anything a person should check.

### Never
- Never push to `main`, never merge, never change other lessons, the app, or anything outside the files named above.
- Never put personal information, keys or passwords in any file.
- Never invent facts, quotes, sources or images.

---

## Setting it up
In Claude Code on the web: create a scheduled task (daily, 00:02, Europe/Paris) on a cloud environment with both repositories, and paste "The task" section above as its prompt. It needs network access to Wikipedia, Wikimedia Commons and the sites it researches, and push access to the content repository.

The first two weeks of lessons should be read by a person before merging, to check the facts and the tone.
