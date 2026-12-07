// Ezt a függvényt a popup injektálja az aktív LinkedIn fülbe, amikor a felhasználó megnyitja a bővítményt.
// Csak az éppen megnyitott oldalt olvassa, nem navigál és nem tölt le más oldalakat.
// Önállónak kell lennie (nem hivatkozhat külső változóra).
export function extractPage() {
  const txt = el => (el?.textContent || "").replace(/\s+/g, " ").trim();
  const url = location.href.split("?")[0];

  if (/linkedin\.com\/in\//.test(url)) {
    const main = document.querySelector("main") || document;
    const name = txt(main.querySelector("h1"));
    const headline = txt(main.querySelector(".text-body-medium")) || txt(main.querySelector("h1")?.parentElement?.parentElement?.querySelector("div.text-body-medium"));
    let company = "";

    const btn = main.querySelector('button[aria-label^="Current company"], button[aria-label^="Jelenlegi cég"], button[aria-label^="Jelenlegi munkahely"]');
    if (btn) company = btn.getAttribute("aria-label").replace(/^[^:]*:\s*/, "").replace(/\.\s*(Click|Kattint).*$/i, "").trim();

    if (!company) {
      const exp = document.getElementById("experience")?.closest("section");
      const li = exp?.querySelector("li");
      if (li) {
        const spans = [...li.querySelectorAll('span[aria-hidden="true"]')].map(s => txt(s)).filter(Boolean);
        if (spans[1]) company = spans[1].split("·")[0].trim();
      }
    }
    if (!company && headline) {
      const m = headline.match(/(?:\bat\b|@|\bnél\b|\bnál\b|\|)\s*([^|,]+)$/i);
      if (m) company = m[1].trim();
    }
    return { type: "profile", name, headline, company, url };
  }

  if (/linkedin\.com\/company\//.test(url)) {
    const main = document.querySelector("main") || document;
    const company = txt(main.querySelector("h1"));
    const link = [...main.querySelectorAll('a[href^="http"]')]
      .map(a => a.href).find(h => !/linkedin\.com|lnkd\.in|bing\.com|google\./.test(h)) || "";
    return { type: "company", company, website: link, url };
  }
  return { type: "other", url };
}
