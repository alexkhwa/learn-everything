// The news feeds World Today reads, and the sections they fill.
//
// Headlines and summaries can come from any feed here (all are established news
// organisations). "Read more" links only ever point to READ_MORE outlets.
// The desktop and mobile apps may only fetch these hosts: src-tauri/capabilities
// lists the same hosts (tools/validate.mjs checks they match).

export const READ_MORE = ["bbc", "nyt", "economist", "aljazeera"];

export const OUTLETS = {
  bbc: { name: "BBC News" },
  nyt: { name: "The New York Times" },
  economist: { name: "The Economist" },
  aljazeera: { name: "Al Jazeera" },
  dw: { name: "DW" },
  france24: { name: "France 24" },
  cbc: { name: "CBC News" },
  wapo: { name: "The Washington Post" },
};

export const SECTIONS = [
  { id: "world", title: "The World Today" },
  { id: "us", title: "United States" },
  { id: "europe", title: "Europe" },
  { id: "asia", title: "Asia" },
  { id: "middle-east", title: "Middle East" },
  { id: "africa", title: "Africa" },
  { id: "economics", title: "Economics" },
  { id: "finance", title: "Finance" },
  { id: "technology", title: "Technology" },
  { id: "science", title: "Science" },
  { id: "environment", title: "Environment" },
];

const bbc = (path) => `https://feeds.bbci.co.uk/news/${path}/rss.xml`;
const nyt = (name) => `https://rss.nytimes.com/services/xml/rss/nyt/${name}.xml`;
const eco = (name) => `https://www.economist.com/${name}/rss.xml`;

// `sections`: where its stories go. A feed covering everything ("sort") has each
// story placed by the places and subjects it mentions (see news.js).
export const FEEDS = [
  { outlet: "bbc", url: bbc("world"), sections: ["world"] },
  { outlet: "bbc", url: bbc("world/us_and_canada"), sections: ["us"] },
  { outlet: "bbc", url: bbc("world/europe"), sections: ["europe"] },
  { outlet: "bbc", url: bbc("world/asia"), sections: ["asia"] },
  { outlet: "bbc", url: bbc("world/middle_east"), sections: ["middle-east"] },
  { outlet: "bbc", url: bbc("world/africa"), sections: ["africa"] },
  { outlet: "bbc", url: bbc("business"), sections: ["economics", "finance"], sort: true },
  { outlet: "bbc", url: bbc("technology"), sections: ["technology"] },
  { outlet: "bbc", url: bbc("science_and_environment"), sections: ["science", "environment"], sort: true },
  { outlet: "nyt", url: nyt("World"), sections: ["world"] },
  { outlet: "nyt", url: nyt("US"), sections: ["us"] },
  { outlet: "nyt", url: nyt("Europe"), sections: ["europe"] },
  { outlet: "nyt", url: nyt("AsiaPacific"), sections: ["asia"] },
  { outlet: "nyt", url: nyt("MiddleEast"), sections: ["middle-east"] },
  { outlet: "nyt", url: nyt("Africa"), sections: ["africa"] },
  { outlet: "nyt", url: nyt("Economy"), sections: ["economics"] },
  { outlet: "nyt", url: nyt("Business"), sections: ["finance"] },
  { outlet: "nyt", url: nyt("Technology"), sections: ["technology"] },
  { outlet: "nyt", url: nyt("Science"), sections: ["science"] },
  { outlet: "nyt", url: nyt("Climate"), sections: ["environment"] },
  { outlet: "economist", url: eco("international"), sections: ["world"] },
  { outlet: "economist", url: eco("united-states"), sections: ["us"] },
  { outlet: "economist", url: eco("europe"), sections: ["europe"] },
  { outlet: "economist", url: eco("asia"), sections: ["asia"] },
  { outlet: "economist", url: eco("china"), sections: ["asia"] },
  { outlet: "economist", url: eco("middle-east-and-africa"), sections: ["middle-east", "africa"], sort: true },
  { outlet: "economist", url: eco("finance-and-economics"), sections: ["economics", "finance"], sort: true },
  { outlet: "economist", url: eco("business"), sections: ["finance"] },
  { outlet: "economist", url: eco("science-and-technology"), sections: ["science", "technology"], sort: true },
  { outlet: "aljazeera", url: "https://www.aljazeera.com/xml/rss/all.xml", sections: ["world"], sort: true },
  { outlet: "dw", url: "https://rss.dw.com/rdf/rss-en-world", sections: ["world"], sort: true },
  { outlet: "france24", url: "https://www.france24.com/en/rss", sections: ["world"], sort: true },
  { outlet: "cbc", url: "https://www.cbc.ca/webfeed/rss/rss-world", sections: ["world"], sort: true },
  { outlet: "wapo", url: "https://feeds.washingtonpost.com/rss/world", sections: ["world"], sort: true },
];

/** The hosts the app may fetch news from. */
export const FEED_HOSTS = [...new Set(FEEDS.map((f) => new URL(f.url).host))];
