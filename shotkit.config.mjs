// Screenshot config for the planning-constraint visualiser.
//
// Notes for the next run:
//  * `npm run dev` inside `web/` boots Next on :3000. First compile is ~50s, so
//    readyTimeoutMs has to be generous.
//  * The basemap is Carto's dark-matter style. The style JSON comes from
//    `basemaps.cartocdn.com` but the tiles come from `tiles.basemaps.cartocdn.com`
//    — allow BOTH or the map renders as a black rectangle with the data on it.
//  * With NEXT_PUBLIC_PMTILES_URL unset the app falls back to the bundled
//    twenty-MSOA sample in `web/public/data/`, drawn as hexagons ~600 m across.
//    Those are invisible at the England-scale initial view, so every shot that
//    needs data on screen deep-links to an MSOA (`#msoa=…`), which flies the
//    map to zoom 12.
//  * The runner reuses one page, so a shot that differs from the last only by
//    URL hash does not re-navigate. Those shots reload in `prepare` — without
//    it the panel keeps the previous shot's selection and scroll position.
//    Reload on `load`, not `networkidle`: MapLibre keeps fetching tiles and the
//    idle state never arrives.
//  * No real client data is involved: the sample ships with the repo and the
//    prices in it are ONS medians for public MSOA codes.

export default {
  server: {
    command: "npm run dev",
    cwd: "web",
    readyPath: "http://localhost:3000/",
    readyTimeoutMs: 180_000,
  },
  baseUrl: "http://localhost:3000",
  viewport: { width: 1440, height: 900 },
  colorScheme: "dark",
  allowHosts: [
    "basemaps.cartocdn.com", "cartocdn.com", "tiles.basemaps.cartocdn.com",
    // Carto shards its tiles across a-d; allowing only the style host leaves a black map.
    "tiles-a.basemaps.cartocdn.com", "tiles-b.basemaps.cartocdn.com",
    "tiles-c.basemaps.cartocdn.com", "tiles-d.basemaps.cartocdn.com",
  ],

  shots: [
    {
      name: "01-england-layers",
      shows: "The England view with the twelve constraint layers and the price/PCI colour switch",
      path: "/",
      waitFor: ".panel",
      // MapLibre never goes network-idle; wait on `load` or every goto times out.
      waitUntil: "load",
      async prepare(page) {
        await page.waitForTimeout(4000);
      },
      settleMs: 1000,
    },
    {
      name: "02-inspector-pci",
      shows: "An MSOA inspected in PCI mode: constraint coverage and the per-layer contributions behind its score",
      path: "/#msoa=E02000337&mode=pci",
      waitFor: ".panel",
      // MapLibre never goes network-idle; wait on `load` or every goto times out.
      waitUntil: "load",
      async prepare(page) {
        await page.reload({ waitUntil: "load" });
        // The fly-to runs 1.4s once the sample loads; let it land.
        await page.waitForTimeout(4500);
      },
      settleMs: 1000,
    },
    {
      name: "03-what-if",
      shows: "The what-if calculator with two constraints switched off, showing the counterfactual price",
      path: "/#msoa=E02000337&mode=pci",
      waitFor: ".panel",
      // MapLibre never goes network-idle; wait on `load` or every goto times out.
      waitUntil: "load",
      async prepare(page) {
        await page.reload({ waitUntil: "load" });
        await page.waitForTimeout(4500);
        await page.getByText("What if constraints were removed?").click();
        await page.waitForTimeout(400);
        const box = page.locator(".panel");
        await box.evaluate((el) => el.scrollTo(0, el.scrollHeight));
        await page.waitForTimeout(300);
        for (const label of ["Conservation Areas", "Listed Buildings"]) {
          await page.locator("details label.layer-toggle", { hasText: label })
            .locator("input").first().uncheck();
        }
        await page.waitForTimeout(600);
        await box.evaluate((el) => el.scrollTo(0, el.scrollHeight));
        // Pan the map down ~120px: the neighbouring MSOA's marker sits half off
        // the top edge at the fly-to centre and reads as a rendering glitch.
        await page.mouse.move(520, 300);
        await page.mouse.down();
        await page.mouse.move(520, 420, { steps: 12 });
        await page.mouse.up();
        await page.waitForTimeout(1200);
      },
      settleMs: 1000,
    },
  ],
};
