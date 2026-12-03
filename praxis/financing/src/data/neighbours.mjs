// Five resources that cover neighbouring ground. Facts as read on the date below.
export const neighboursChecked = "2026-12-01";
export const frame = { t: "The six mechanisms follow Jessica Davis's framework, as used in Insight Threat Intelligence's dataset for 2020 to 2025. They overlap. One act can serve two of them, so a record may count under a second mechanism.",
  label: "Handbook chapter that defines the six", u: "https://icct.nl/sites/default/files/2023-01/Chapter-14-Handbook.pdf" };
export const mechanisms = [
  { id: "raise", n: "Raise", d: "How a group brings money or goods in: taxes, ransoms, theft, trade, donations, transfers from allies." },
  { id: "use", n: "Use", d: "What the money pays for: weapons, fighters, services, and support to other groups." },
  { id: "move", n: "Move", d: "How value travels from where it is raised to where it is needed: couriers, hawala, phones, banks, crypto." },
  { id: "store", n: "Store", d: "Where value waits between raising and spending: cash, accounts, goods, property." },
  { id: "manage", n: "Manage", d: "Who decides and keeps the books: a finance office, a committee, a single trusted member." },
  { id: "obscure", n: "Obscure", d: "How the source, the destination or the owner of money is hidden: fronts, nominees, borrowed identities, mixers." }
];
export const neighbours = [
  { id: "gitoc", org: "GI-TOC", name: "Illicit hub mapping",
    covers: "350 hubs of illicit trade in 18 West and Central African countries, each scored for its link to instability. 2025 edition.",
    differs: "Maps places and markets. This tracker follows groups and their money.",
    data: "View online. No download.", open: false,
    links: [{ t: "wea.globalinitiative.net", u: "https://wea.globalinitiative.net/illicit-hub-mapping/" }] },
  { id: "insight", org: "Insight Threat Intelligence", name: "Trends in Terrorist Financing 2020 to 2025",
    covers: "About 1,150 cases of terrorist financing worldwide, coded by the six mechanisms.",
    differs: "Counts cases across all ideologies. This tracker profiles 16 groups in depth.",
    data: "Subscribers only.", open: false,
    links: [{ t: "Public introduction", u: "https://newsletter.insightthreatintel.com/p/trends-in-terrorist-financing-2020" }] },
  { id: "winep", org: "The Washington Institute", name: "Interactive maps",
    covers: "Event maps for the Islamic State, Lebanese Hezbollah and Iranian external operations. The Hezbollah and Iran maps tag finance and logistics events.",
    differs: "Event by event, worldwide.",
    data: "View online.", open: false,
    links: [{ t: "Islamic State map", u: "https://www.washingtoninstitute.org/islamicstateinteractivemap/" },
            { t: "Hezbollah map", u: "https://www.washingtoninstitute.org/hezbollahinteractivemap/" },
            { t: "Iran operations map", u: "https://www.washingtoninstitute.org/iranexternalops/" }] },
  { id: "ipis", org: "IPIS", name: "Artisanal mining maps",
    covers: "More than 3,400 artisanal mine sites in eastern DR Congo, with visits since 2009 that record which armed actors interfere.",
    differs: "Mine by mine, one region.",
    data: "Open data, ODC-By 1.0.", open: true,
    links: [{ t: "ipisresearch.be", u: "https://ipisresearch.be/home/maps-data/" }] },
  { id: "rcd", org: "Walsh, Conrad, Whitaker and Hudak", name: "Rebel Contraband Dataset",
    covers: "Which rebel groups earned from which natural resources and crimes, by year, 1990 to 2015. Global.",
    differs: "Yearly codes for many groups. No money flows or places.",
    data: "Open data, CC0.", open: true,
    links: [{ t: "Data on Harvard Dataverse", u: "https://doi.org/10.7910/DVN/COQ65B" },
            { t: "Article in Journal of Peace Research", u: "https://doi.org/10.1177/0022343317740621" }] }
];
