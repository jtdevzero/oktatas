#!/usr/bin/env node
// Dashboard-ellenőrzés asztali (1440×900) és mobil (390×844) nézetben, Playwrighttal.
// Használat: node check.js <url> [kimeneti_mappa]
//   pl. node check.js http://127.0.0.1:8765/cluade/ ./shots
// Kilépési kód: 0 = nincs hiba, 1 = hiba (konzolhiba, túlcsordulás, hiányzó a11y elem, betöltési hiba).
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const url = process.argv[2];
const out = process.argv[3] || './shots';
if (!url) { console.error('Használat: node check.js <url> [kimeneti_mappa]'); process.exit(2); }
fs.mkdirSync(out, { recursive: true });

const problems = [];
const note = (ok, msg) => { console.log((ok ? 'OK    ' : 'HIBA  ') + msg); if (!ok) problems.push(msg); };

(async () => {
  const browser = await chromium.launch();
  for (const [name, vp] of [['asztali', { width: 1440, height: 900 }], ['mobil', { width: 390, height: 844 }]]) {
    console.log(`\n== ${name} (${vp.width}×${vp.height}) ==`);
    const page = await browser.newPage({ viewport: vp, deviceScaleFactor: 1 });
    const errs = [], failed = [];
    page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
    page.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
    page.on('requestfailed', (r) => failed.push(`${r.url()} (${r.failure()?.errorText})`));
    page.on('response', (r) => { if (r.status() >= 400) failed.push(`${r.url()} HTTP ${r.status()}`); });
    const resp = await page.goto(url, { waitUntil: 'networkidle', timeout: 60000 }).catch((e) => { note(false, 'betöltés: ' + e.message); return null; });
    if (!resp) { await page.close(); continue; }
    note(resp.ok(), `HTTP ${resp.status()}`);
    await page.waitForTimeout(2500);
    await page.screenshot({ path: path.join(out, `${name}.png`), fullPage: true });

    // A „Failed to load resource” sorok hálózati hibák (lásd a kéréslistát); a JS-hibák az igazi hibák.
    const jsErrs = errs.filter((e) => !/^Failed to load resource/.test(e));
    note(jsErrs.length === 0, `JavaScript-hibák: ${jsErrs.length}${jsErrs.length ? ' – ' + jsErrs.slice(0, 3).join(' | ') : ''}`);
    if (failed.length) console.log('INFO  sikertelen kérések (külső forrásnál lehet várt):\n      ' + failed.slice(0, 8).join('\n      '));

    const sw = await page.evaluate(() => document.documentElement.scrollWidth);
    note(sw <= vp.width, `vízszintes túlcsordulás: ${sw > vp.width ? sw + ' px > ' + vp.width : 'nincs'}`);

    // Alap akadálymentesség
    const a11y = await page.evaluate(() => {
      const r = {};
      r.lang = document.documentElement.lang;
      r.title = document.title;
      r.h1 = document.querySelectorAll('h1').length;
      r.skip = !!document.querySelector('a[href^="#"]:first-of-type') && /tartalom|content/i.test(document.querySelector('a[href^="#"]')?.textContent || '');
      r.imgNoAlt = [...document.querySelectorAll('img')].filter((i) => !i.hasAttribute('alt')).length;
      r.btnNoName = [...document.querySelectorAll('button, [role=button]')].filter((b) => !(b.textContent.trim() || b.getAttribute('aria-label') || b.title)).length;
      r.chartsNoLabel = [...document.querySelectorAll('[role=img]')].filter((c) => !c.getAttribute('aria-label')).length;
      r.svgCharts = document.querySelectorAll('svg').length;
      r.tables = document.querySelectorAll('table').length;
      r.live = document.querySelectorAll('[aria-live]').length;
      r.ids = (() => { const seen = {}, dup = []; document.querySelectorAll('[id]').forEach((e) => { if (seen[e.id]) dup.push(e.id); seen[e.id] = 1; }); return dup; })();
      r.badLinks = [...document.querySelectorAll('a[href^="#"]')].map((a) => a.getAttribute('href')).filter((h) => h.length > 1 && !document.getElementById(h.slice(1)));
      return r;
    });
    note(!!a11y.lang, `html lang: ${a11y.lang || 'hiányzik'}`);
    note(!!a11y.title, `title: ${a11y.title || 'hiányzik'}`);
    note(a11y.h1 === 1, `h1 darabszám: ${a11y.h1}`);
    note(a11y.skip, 'ugrólink („Ugrás a tartalomra”) az első horgony');
    note(a11y.imgNoAlt === 0, `alt nélküli képek: ${a11y.imgNoAlt}`);
    note(a11y.btnNoName === 0, `név nélküli gombok: ${a11y.btnNoName}`);
    note(a11y.chartsNoLabel === 0, `aria-label nélküli role=img elemek: ${a11y.chartsNoLabel}`);
    note(a11y.ids.length === 0, `duplikált id-k: ${a11y.ids.join(', ') || 'nincs'}`);
    note(a11y.badLinks.length === 0, `céltalan belső linkek: ${a11y.badLinks.join(', ') || 'nincs'}`);
    console.log(`INFO  táblák: ${a11y.tables}, svg: ${a11y.svgCharts}, aria-live: ${a11y.live}`);

    // Billentyűzet: az első Tab a skip linkre kerül, és látható fókuszt kap
    await page.evaluate(() => { window.scrollTo(0, 0); document.activeElement?.blur(); });
    await page.keyboard.press('Tab');
    const focus = await page.evaluate(() => { const e = document.activeElement; const s = getComputedStyle(e); return { text: (e.textContent || '').trim().slice(0, 40), outline: s.outlineStyle !== 'none' && s.outlineWidth !== '0px', shadow: s.boxShadow !== 'none' }; });
    note(focus.outline || focus.shadow, `első Tab fókusz: „${focus.text}”, látható keret: ${focus.outline || focus.shadow}`);

    // Fülek (role=tab): kattintásra aria-selected vált
    const tabs = await page.$$('[role=tab]');
    for (const t of tabs.slice(0, 6)) {
      await t.click().catch(() => {});
      const sel = await t.getAttribute('aria-selected');
      note(sel === 'true', `fül „${(await t.textContent()).trim().slice(0, 30)}” kiválasztható`);
    }

    // Leaflet-térképek: jelölők és felugró nevek
    const maps = await page.$$eval('.leaflet-container', (m) => m.map((x) => x.id || '(névtelen)'));
    for (const id of maps) {
      const sel = id === '(névtelen)' ? '.leaflet-container' : '#' + id;
      const markers = await page.$$(`${sel} .leaflet-marker-icon`);
      const lines = await page.$$(`${sel} path.leaflet-interactive`);
      console.log(`INFO  térkép ${id}: ${markers.length} jelölő, ${lines.length} vonal/alakzat`);
      if (name === 'asztali') {
        for (const mk of markers.slice(0, 10)) {
          await mk.evaluate((el) => el.click()); // egymást takaró jelölőknél is működik
          await page.waitForTimeout(250);
          const txt = await page.textContent(`${sel} .leaflet-popup-content`).catch(() => null);
          note(!!(txt && txt.trim()), `  felugró: ${(txt || 'nincs').trim().slice(0, 60)}`);
        }
      }
    }

    // Navigáció: minden menülink célja létezik és odagörget
    if (name === 'asztali') {
      const navs = await page.$$eval('nav a[href^="#"]', (a) => a.map((x) => x.getAttribute('href')));
      for (const h of navs.slice(0, 12)) {
        await page.click(`nav a[href="${h}"]`).catch(() => {});
        await page.waitForTimeout(1200); // sima görgetés
        const vis = await page.evaluate((hh) => { const e = document.querySelector(hh); if (!e) return false; const r = e.getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0; }, h);
        note(vis, `menü ${h} → látható`);
      }
    }
    await page.close();
  }
  await browser.close();
  console.log(`\nKépernyőképek: ${path.resolve(out)}`);
  console.log(problems.length ? `\n${problems.length} HIBA:\n- ` + problems.join('\n- ') : '\nNincs talált hiba.');
  process.exit(problems.length ? 1 : 0);
})();
