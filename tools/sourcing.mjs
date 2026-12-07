// Source diversity: the rules a lesson's sources must meet, shared by the
// validator (tools/validate.mjs) and the lesson studio.
//
// A lesson should be a synthesis of several kinds of sources, not a retelling
// of one encyclopedia:
//   - 5 to 10 sources (5 to 8 is ideal)
//   - Wikipedia under a quarter of the sources
//   - at least 3 different publishers
//   - at least 2 expert or primary sources: original documents, scholarly work,
//     museums, archives, universities, government agencies, books
//   - no single source behind more than 40% of the citations
// and, as advice: each story page cites at least two sources.
//
// A source can say what kind it is with `type` (see SOURCE_TYPES); when it
// doesn't, guessType() makes an educated guess from its address and publisher.

export const SOURCE_TYPES = {
  primary: "Primary: an original document, record, transcript, letter, data or first-hand account",
  scholarly: "Scholarly: a journal article, university research, an academic encyclopedia",
  institution: "Institution: a museum, archive, library, university or government agency",
  journalism: "Journalism: a newspaper, magazine or broadcaster",
  reference: "Reference: an encyclopedia or dictionary (Wikipedia, Britannica)",
  book: "Book: a book by a historian, scientist or other expert",
};
export const EXPERT_TYPES = new Set(["primary", "scholarly", "institution", "book"]);

export const RULES = { min: 5, idealMax: 8, max: 10, wikipediaShare: 0.25, publishers: 3, expert: 2, topShare: 0.4 };

const host = (url) => { try { return new URL(url).hostname.replace(/^www\./, "").toLowerCase(); } catch { return ""; } };
const on = (h, ...domains) => domains.some((d) => h === d || h.endsWith(`.${d}`));

export const isWikipedia = (s) => on(host(s.url), "wikipedia.org") || /^wikipedia$/i.test(String(s.publisher || "").trim());

/** A guess at a source's type from its address and publisher, or null. */
export function guessType(s) {
  const h = host(s.url);
  const pub = String(s.publisher || "").toLowerCase();
  const path = (() => { try { return new URL(s.url).pathname.toLowerCase(); } catch { return ""; } })();
  // Original documents and records.
  if (on(h, "founders.archives.gov", "avalon.law.yale.edu", "oldbaileyonline.org", "hansard.parliament.uk", "gutenberg.org", "wikisource.org", "millercenter.org")
    || (on(h, "api.parliament.uk") && path.includes("historic-hansard"))
    || (on(h, "archive.org") && path.startsWith("/details/"))) return "primary";
  // Encyclopedias.
  if (on(h, "wikipedia.org", "britannica.com", "encyclopedia.com", "worldhistory.org", "newworldencyclopedia.org", "oxfordreference.com", "encyclopediaofalabama.org", "khanacademy.org")
    || /encyclop|dictionary/.test(pub)) return "reference";
  // Academic encyclopedias and journals.
  if (on(h, "plato.stanford.edu", "iep.utm.edu", "jstor.org", "doi.org", "nature.com", "science.org", "sciencedirect.com", "springer.com", "link.springer.com", "wiley.com", "tandfonline.com",
    "ncbi.nlm.nih.gov", "pubmed.ncbi.nlm.nih.gov", "arxiv.org", "cambridge.org", "academic.oup.com", "journals.sagepub.com", "pnas.org", "royalsocietypublishing.org", "biorxiv.org", "plos.org",
    "semanticscholar.org", "muse.jhu.edu", "annualreviews.org", "cell.com", "thelancet.com", "bmj.com", "nejm.org", "aps.org", "iop.org", "acs.org")
    || /journal|university press|review of/.test(pub)) return "scholarly";
  // Museums, archives, libraries and public bodies (before the university rule: many museums sit on .ac.uk).
  if (on(h, "britishmuseum.org", "si.edu", "metmuseum.org", "nhm.ac.uk", "vam.ac.uk", "sciencemuseum.org.uk", "iwm.org.uk", "rmg.co.uk", "nationalgallery.org.uk", "louvre.fr", "rijksmuseum.nl",
    "moma.org", "amnh.org", "europeana.eu", "unesco.org", "who.int", "un.org", "loc.gov", "archives.gov", "nationalarchives.gov.uk", "bl.uk", "nls.uk", "royalsociety.org", "nobelprize.org", "esa.int", "cern")
    || /\.(gov|mil|int)$/.test(h) || /\.gov\.[a-z]{2}$/.test(h) || /\.gouv\.[a-z]{2}$/.test(h)
    || /museum|archive|library|national trust|historic england|smithsonian institution|nasa|national park|ministry|department of/.test(pub)) return "institution";
  if (/\.edu$/.test(h) || /\.ac\.[a-z]{2}$/.test(h) || /\.edu\.[a-z]{2}$/.test(h) || /university|college|institute of technology/.test(pub)) return "institution";
  // Newspapers, magazines, broadcasters.
  if (on(h, "bbc.co.uk", "bbc.com", "nytimes.com", "theguardian.com", "economist.com", "aljazeera.com", "washingtonpost.com", "smithsonianmag.com", "atlasobscura.com", "newyorker.com",
    "theatlantic.com", "npr.org", "reuters.com", "apnews.com", "history.com", "nationalgeographic.com", "scientificamerican.com", "newscientist.com", "time.com", "wired.com", "vox.com", "ft.com",
    "latimes.com", "independent.co.uk", "telegraph.co.uk", "historyextra.com", "historytoday.com", "aeon.co", "quantamagazine.org", "pbs.org", "cbc.ca", "abc.net.au", "dw.com", "france24.com",
    "lemonde.fr", "spiegel.de", "nautil.us", "knowablemagazine.org", "theconversation.com", "livescience.com", "space.com", "popsci.com", "vice.com", "slate.com", "bloomberg.com", "wsj.com")
    || /times|guardian|magazine|news|broadcasting|radio|television/.test(pub)) return "journalism";
  if (on(h, "books.google.com", "books.google.co.uk", "openlibrary.org") || /\bpress\b|publishing|books/.test(pub)) return "book";
  return null;
}

/** Count citations per source id across a lesson's pages (blocks, questions). */
function citations(doc) {
  const per = new Map();
  const walk = (o) => {
    if (Array.isArray(o)) o.forEach(walk);
    else if (o && typeof o === "object") for (const [k, v] of Object.entries(o)) { if (k === "sourceIds" && Array.isArray(v)) v.forEach((id) => per.set(id, (per.get(id) || 0) + 1)); else walk(v); }
  };
  walk(doc.pages || []);
  return per;
}

/**
 * How a lesson's sources measure up. Returns
 *   { stats: {...}, problems: [{ rule, text }] }
 * where `rule` problems are the requirements (errors with --strict-sources)
 * and the others are advice.
 */
export function sourcingReport(doc) {
  const sources = doc.sources || [];
  const n = sources.length;
  const types = sources.map((s) => s.type || guessType(s));
  const wiki = sources.filter(isWikipedia).length;
  const publishers = new Set(sources.map((s) => String(s.publisher || "").trim().toLowerCase()).filter(Boolean));
  const expert = types.filter((t) => EXPERT_TYPES.has(t)).length;
  const untyped = sources.filter((s, i) => !types[i]).map((s) => s.id);
  const per = citations(doc);
  const total = [...per.values()].reduce((a, b) => a + b, 0);
  const [topId, topCount] = [...per.entries()].sort((a, b) => b[1] - a[1])[0] || [null, 0];
  const topShare = total ? topCount / total : 0;
  const singlePages = (doc.pages || []).filter((p) => p.type === "lesson" && Array.isArray(p.blocks)).filter((p) => {
    const ids = new Set(p.blocks.flatMap((b) => b.sourceIds || []));
    return p.blocks.filter((b) => b.sourceIds?.length).length >= 2 && ids.size < 2;
  }).map((p) => p.id);
  const maxWiki = Math.max(0, Math.ceil(n * RULES.wikipediaShare) - 1); // strictly under a quarter
  const byType = {};
  types.forEach((t) => { byType[t || "unknown"] = (byType[t || "unknown"] || 0) + 1; });

  const problems = [];
  const rule = (text) => problems.push({ rule: true, text });
  const advice = (text) => problems.push({ rule: false, text });
  if (n < RULES.min) rule(`has ${n} source${n === 1 ? "" : "s"}; at least ${RULES.min} are needed (${RULES.min} to ${RULES.idealMax} is ideal)`);
  else if (n > RULES.max) rule(`has ${n} sources; at most ${RULES.max}`);
  else if (n > RULES.idealMax) advice(`has ${n} sources; ${RULES.min} to ${RULES.idealMax} is ideal`);
  if (n && wiki > maxWiki) rule(`Wikipedia is ${wiki} of ${n} sources; it must be under a quarter (at most ${maxWiki} of ${n}${maxWiki === 0 ? ": add more sources or replace it" : ""})`);
  if (n && publishers.size < RULES.publishers) rule(`the sources come from ${publishers.size} publisher${publishers.size === 1 ? "" : "s"}; at least ${RULES.publishers} are needed`);
  if (n && expert < RULES.expert) rule(`has ${expert} expert or primary source${expert === 1 ? "" : "s"} (museum, archive, university, government, journal, original document, book); at least ${RULES.expert} are needed${untyped.length ? ` (set the type of ${untyped.length} source${untyped.length === 1 ? "" : "s"} the checker can't place)` : ""}`);
  if (total >= 10 && topShare > RULES.topShare) rule(`source "${topId}" is behind ${Math.round(topShare * 100)}% of the citations; no single source should carry more than ${Math.round(RULES.topShare * 100)}%`);
  for (const id of singlePages) advice(`page "${id}" cites only one source; draw on at least two`);
  return { stats: { sources: n, wikipedia: wiki, maxWikipedia: maxWiki, publishers: publishers.size, expert, byType, untyped, citations: total, topSource: topId, topShare, singleSourcePages: singlePages, types }, problems };
}
