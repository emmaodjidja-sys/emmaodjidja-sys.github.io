// Chapters, their plates, and the pages they stand on. Recasting a chapter is one line here and a rebuild.
export const chapters = [
  { id: "top", page: "overview", no: "", short: "", title: "Terrorism Financing Tracker", sub: "", plate: "16", ground: null },
  { id: "edition", page: "overview", no: "", short: "Summary", title: "This edition", sub: "What the record holds, the largest figures in it, and the links a programme can reach.", plate: "20", ground: "paper" },
  { id: "sources", page: "sources", no: "01", short: "Sources", title: "Who earns from what", sub: "Seventeen groups, eleven ways of raising money, five ways of moving it.", plate: "09", ground: "ink", instrument: "columns" },
  { id: "places", page: "places", no: "02", short: "Places", title: "Where the money changes hands", sub: "Places the sources name, and the movements they record between them.", plate: "01", ground: "deep", instrument: "globe" },
  { id: "mechanisms", page: "mechanisms", no: "03", short: "Mechanisms", title: "Six mechanisms", sub: "Raise, use, move, store, manage, obscure. Where the record is full and where it is thin.", plate: "13", ground: "ink" },
  { id: "signals", page: "signals", no: "04", short: "Signals", title: "Gold and what moved", sub: "A price signal for mining sites, and the dated events behind this edition.", plate: "02", ground: "paper" },
  { id: "ledger", page: "ledger", no: "05", short: "Ledger", title: "The ledger", sub: "Every record, its source and its grade. Add your own.", plate: "08", ground: "paper" },
  { id: "limits", page: "limits", no: "06", short: "Limits", title: "Limits and method", sub: "What this edition cannot see, and how to read what it can.", plate: "04", ground: "deep" },
  { id: "neighbours", page: "elsewhere", no: "07", short: "Elsewhere", title: "What else exists", sub: "Five resources that cover neighbouring ground.", plate: "06", ground: "ink" },
  { id: "foot", page: null, no: "", short: "", title: "", sub: "", plate: "03", ground: null }
];
// One entry per page, in reading order. chapter names the chapter a section page is made of.
export const pages = [
  { id: "overview", chapter: "top", description: "How armed groups in Africa and Asia raise and move money, where a programme can reach it, and how good the evidence is." },
  { id: "sources", chapter: "sources", description: "Seventeen armed groups, eleven ways of raising money and five ways of moving it. Each dot opens the evidence for one group and one method." },
  { id: "places", chapter: "places", description: "The places the sources name, and the movements of money and goods they record between them, on a globe and a map." },
  { id: "mechanisms", chapter: "mechanisms", description: "The evidence filed under six mechanisms: raise, use, move, store, manage and obscure. Where the record is full and where it is thin." },
  { id: "signals", chapter: "signals", description: "A gold price signal for mining sites, and the dated events behind this edition of the tracker." },
  { id: "ledger", chapter: "ledger", description: "Every record in the tracker with its source and its grade. Filter it, download it, and add records of your own." },
  { id: "limits", chapter: "limits", description: "What this edition of the tracker cannot see, how to read what it can, how the wallet measures are proved, and how to cite it." },
  { id: "elsewhere", chapter: "neighbours", description: "Five resources that cover neighbouring ground, how each differs from this tracker, and whether its data can be downloaded." }
];
