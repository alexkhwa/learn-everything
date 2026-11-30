import { loadContent, formatDate, esc, renderBlocks, renderSourceItem, sampleBanner, showError, carryDate } from "./common.js";

carryDate();
const app = document.getElementById("app");

try {
  const { doc, base } = await loadContent("world-today");
  const byId = new Map(doc.sources.map((s) => [s.id, s]));
  document.getElementById("meta").textContent = `${doc.readingTimeMinutes ?? 5} min read`;

  const sections = doc.sections.map((sec, i) => {
    const anchor = (id) => `src-${sec.id}-${id}`;
    // Citations are numbered by their position in the section's own source list.
    const citeFor = (id) => {
      const n = sec.sourceIds.indexOf(id) + 1;
      const s = byId.get(id);
      return n && s ? { n, href: `#${anchor(id)}`, title: `${s.publisher}: ${s.title}` } : null;
    };
    const sources = sec.sourceIds.map((id) => byId.get(id)).filter(Boolean);
    const publishers = new Set(sources.map((s) => s.publisher)).size;
    return `
      <section class="wt-section${i === 0 ? " lead" : ""}" id="${esc(sec.id)}" aria-labelledby="h-${esc(sec.id)}">
        <div class="eyebrow">${esc(sec.title)}</div>
        <h2 class="wt-headline" id="h-${esc(sec.id)}">${esc(sec.headline)}</h2>
        <div class="blocks">${renderBlocks(sec.blocks, { citeFor, base })}</div>
        <details class="wt-sources">
          <summary>
            Read the originals
            <span style="font-weight:500;color:var(--ink-3)">· ${sources.length} articles, ${publishers} publishers</span>
            <svg class="chev" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>
          </summary>
          <ol>${sources.map((s) => renderSourceItem(s, { anchor: anchor(s.id) })).join("")}</ol>
        </details>
      </section>`;
  });

  app.innerHTML = `
    <div class="wrap">
      <header class="wt-header">
        <div class="eyebrow">${esc(formatDate(doc.date))}</div>
        <h1 class="display">The world today</h1>
        <p class="lede">${doc.sections.length} short summaries, written in our own words. Every one links to the articles it draws on.</p>
        ${sampleBanner(doc, "These stories and sources are invented to show the format. They are not real news.")}
        <nav class="wt-jump" aria-label="Sections">
          ${doc.sections.map((s) => `<a href="#${esc(s.id)}">${esc(s.title)}</a>`).join("")}
        </nav>
      </header>
      ${sections.join("")}
      <p class="wt-end">That's today's briefing. Ready for <a href="daily-learn.html" data-keep-date>today's lesson</a>?</p>
    </div>`;
  carryDate();

  // Clicking a citation opens the source list and highlights the article.
  app.addEventListener("click", (e) => {
    const a = e.target.closest(".cite a");
    if (!a) return;
    const target = document.querySelector(a.getAttribute("href"));
    target?.closest("details")?.setAttribute("open", "");
  });
} catch (err) {
  showError(app, err);
}
