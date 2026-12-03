// Lines shown on the loading screen: quotes about learning and curiosity, and
// short lines about the app. One is picked at random at each launch.
//
// Quotes are only included when the source is well documented; popular
// "quotes" with disputed or unknown origins (many attributed to Einstein,
// Gandhi, Franklin, Aristotle...) are deliberately left out. Translations
// of ancient works vary between editions; the source says which work.

export const QUOTES = [
  { text: "The more that you read, the more things you will know. The more that you learn, the more places you'll go.", by: "Dr. Seuss", source: "I Can Read With My Eyes Shut! (1978)" },
  { text: "I have no special talents. I am only passionately curious.", by: "Albert Einstein", source: "Letter to Carl Seelig, 1952" },
  { text: "The important thing is not to stop questioning. Curiosity has its own reason for existing.", by: "Albert Einstein", source: "LIFE magazine, 2 May 1955" },
  { text: "Philosophy begins in wonder.", by: "Plato", source: "Theaetetus, 155d (as in Jowett's translation: \"wonder is the feeling of a philosopher\")" },
  { text: "All men by nature desire to know.", by: "Aristotle", source: "Metaphysics, book I, 980a" },
  { text: "When you know a thing, to hold that you know it; and when you do not know a thing, to allow that you do not know it: this is knowledge.", by: "Confucius", source: "Analects 2.17 (Legge's translation)" },
  { text: "Learning without thought is labour lost; thought without learning is perilous.", by: "Confucius", source: "Analects 2.15 (Legge's translation)" },
  { text: "Who is wise? The one who learns from everyone.", by: "Ben Zoma", source: "Pirkei Avot 4:1" },
  { text: "The universe is full of magical things patiently waiting for our wits to grow sharper.", by: "Eden Phillpotts", source: "A Shadow Passes (1918)" },
  { text: "A reader lives a thousand lives before he dies.", by: "George R. R. Martin", source: "A Dance with Dragons (2011)" },
  { text: "Knowledge is of two kinds. We know a subject ourselves, or we know where we can find information upon it.", by: "Samuel Johnson", source: "Recorded in Boswell's Life of Johnson (1775)" },
  { text: "He who knows only his own side of the case knows little of that.", by: "John Stuart Mill", source: "On Liberty (1859)" },
  { text: "The first principle is that you must not fool yourself, and you are the easiest person to fool.", by: "Richard Feynman", source: "Caltech commencement address, 1974" },
  { text: "In the beginner's mind there are many possibilities, but in the expert's there are few.", by: "Shunryu Suzuki", source: "Zen Mind, Beginner's Mind (1970)" },
  { text: "If I have seen further, it is by standing on the shoulders of giants.", by: "Isaac Newton", source: "Letter to Robert Hooke, 5 February 1676" },
  { text: "I am human, and nothing human is alien to me.", by: "Terence", source: "Heauton Timorumenos (163 BC)" },
  { text: "What do I know?", by: "Michel de Montaigne", source: "Essays, book II, chapter 12 (1580)" },
  { text: "We are a way for the cosmos to know itself.", by: "Carl Sagan", source: "Cosmos, episode 1 (1980)" },
  { text: "I neither know nor think that I know.", by: "Socrates", source: "Plato, Apology 21d (translations vary)" },
];

export const APP_LINES = [
  "One news briefing. One new read. Every day.",
  "Learn a little about everything.",
  "Curiosity is a habit. This is where it lives.",
  "Ten minutes a day, a few thousand topics.",
  "Today's world, and one thing you didn't know yesterday.",
  "Short enough for the bus. Deep enough to remember.",
  "Every read ends with a way to check yourself.",
  "Your ratings shape what you see next.",
  "No accounts, no ads, no scrolling forever.",
  "Everything you read stays on this device.",
  "Make room for something new.",
  "Warming up the world…",
  "Setting out today's reading…",
  "Sharpening the pencils…",
  "Finding something worth knowing…",
  "History, science, economics, art, ideas: all in one place.",
  "The best conversation starters are things you just learned.",
  "Know a bit more than you did this morning.",
  "Big events, explained properly.",
  "Why things happened, and why it still matters.",
  "Every topic connects to another one.",
  "Read it once, check yourself, keep it.",
  "A new topic is never more than a day away.",
  "Be the person who knows how it started.",
  "Fewer headlines, more understanding.",
  "Leave a little smarter than you arrived.",
  "Questions first. Answers right behind.",
  "Today's read is already on its way.",
  "Learning is better in small, regular doses.",
  "There is always something you haven't heard of yet.",
  "Think of a topic you know nothing about. That's tomorrow.",
  "Some days a read will change how you see the news.",
  "Nobody knows everything. We'll try anyway.",
  "Take a breath. Then learn something.",
  "Your daily dose of wow.",
  "Opening the library…",
  "Dusting off the globe…",
  "Gathering the facts…",
  "Reading the room, and the world.",
  "Start where you are. Learn from there.",
];

// Shown for a moment when a read is opened for the first time since the app
// was started (see settings-boot.js and splash.js).
export const READ_LINES = [
  "Gathering resources…",
  "Building a mind palace…",
  "Consulting the archives…",
  "Unrolling the maps…",
  "Sharpening the quills…",
  "Cross-checking the sources…",
  "Dusting off the encyclopaedia…",
  "Finding the good bits…",
  "Arranging the facts in a sensible order…",
  "Lighting the reading lamp…",
  "Warming up the neurons…",
  "Pulling on a thread…",
  "Clearing a space on the desk…",
  "Fetching the footnotes…",
  "Looking up the dates…",
  "Untangling cause and effect…",
  "Locating the plot twist…",
  "Borrowing the long view…",
  "Polishing the key points…",
  "Checking this is true before telling you…",
  "Setting out the chairs…",
  "Rehearsing the story…",
  "Turning to the right page…",
  "Putting the kettle on…",
];

/** One random line for opening a read. */
export const pickReadLine = (rng = Math.random) => ({ text: READ_LINES[Math.floor(rng() * READ_LINES.length)] });

/** One random line: { text, by?, source? }. */
export function pickLoadingLine(rng = Math.random) {
  const pool = rng() < 0.5 ? QUOTES : APP_LINES;
  const item = pool[Math.floor(rng() * pool.length)];
  return typeof item === "string" ? { text: item } : item;
}
