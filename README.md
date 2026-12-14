# RU Eats

Nutrition facts, allergens and ingredients for every meal at the Rutgers–New Brunswick dining halls (Busch,
Livingston, Neilson, The Atrium).

> Unofficial student project. Not affiliated with Rutgers Dining Services. Data from Rutgers Dining's public
> Nutrislice menus. Always confirm allergens with a chef or manager on duty.

## How it works

```
GitHub Actions (daily) ──> scripts/fetch-menus.ts ──> public/data/*.json ──> git push ──> Vercel redeploys
                                    │
                     rutgers.api.nutrislice.com (16–32 requests, 1.5 s apart)
```

The site never calls Nutrislice when someone visits. Pages load static JSON from `/data`.

### Data source

| Endpoint | What |
|---|---|
| `GET https://rutgers.api.nutrislice.com/menu/api/schools/?format=json` | locations + their menu types |
| `GET …/menu/api/weeks/school/{location}/menu-type/{menu}/{yyyy}/{mm}/{dd}/?format=json` | one Sun–Sat week of one meal |

Raw samples live in `samples/` locally (gitignored; the sample tests skip without them). Things to know about the data:

- Menu types: `breakfast` (weekdays only, except The Atrium), `lunch-test` (lunch, or brunch on weekends), `dinner`,
  and `knight-room-takeout` (Late Knight: Busch and The Atrium only).
- Stations (Soups, Entrees, Salad Bar…) are header rows inside each menu.
- Allergen tags: milk, egg, fish, shellfish, peanuts, tree nuts, wheat, soy, sesame. Diet tags: vegan, vegetarian.
  Vegan items are usually *not* also tagged vegetarian, so the vegetarian filter includes both.
- **There is no gluten-free tag.** The "Likely no gluten ingredients" filter hides items tagged wheat, items whose
  ingredients mention gluten sources (barley, rye, malt, soy sauce, …) or oats, and items with no ingredient list.
  It is not a guarantee.
- During breaks, a hall's rotating menu disappears but the "everyday" menu (salad bar, fruit, breads) keeps being
  posted. The fetcher marks those days as `limited` by learning each hall's rotating menu
  (saved in `data/menu-learning.json`).

### Output format (`lib/types.ts`)

- `public/data/index.json`: dates, locations, meals, status and item count of every menu, `lastUpdated`
- `public/data/menus/{date}/{location}/{meal}.json`: stations → items with full nutrition
- `public/data/search/{date}.json`: compact rows for cross-location search

## Design

- **Brand:** RU Eats. Rutgers scarlet `#CC0033` is the accent. The page is warm off-white `#FBF7F2`, with a warm dark mode that follows the system setting.
- **Type:** Bricolage Grotesque (display text, plus condensed calorie numerals) and Instrument Sans (body), self-hosted by `next/font`.
- **Macros:** protein (teal), carbs (amber) and fat (violet) appear as pills and rings. These are neutral colors, with no good/bad labels and no red on calories.
- **Art:** hand-drawn SVGs in `public/art/`: a logo, a hero scene, 16 station icons in one sprite (`stations.svg`) and an empty-state illustration. All the art together is about 20 KB. `lib/stations.ts` maps Rutgers' 68 station names to the 16 icons.
- **"Right now":** `lib/now.ts` uses each hall's published hours to pick the meal being served, and rolls over to tomorrow after closing. The user's last hall is saved in localStorage.
- **Motion:** cards rise in, numbers count up, buttons give tap feedback, and sheets slide up. All of it turns off under `prefers-reduced-motion`.
- **Performance:** only the first ~10 menu rows render up front; the rest render as they scroll into view.

## PWA

- `app/manifest.ts` holds the manifest. `public/icons/*` and `app/apple-icon.png` are generated from the logo with `node scripts/make-icons.mjs`.
- `public/sw.js` is the service worker, registered in production only. It caches the app shell and art first, and tries the network first for menus, falling back to the last copy seen. That means previously loaded menus work offline.
- First-time mobile visitors see a one-time "Add to Home Screen" hint (`components/A2HSHint.tsx`).

## Development

Requires Node 20.9+.

```bash
npm install
npm run fetch   # download today + 6 days (~30 s)
npm run dev     # http://localhost:3000
npm test        # unit tests for the normalizer
node scripts/screenshots.mjs screenshots/after http://localhost:3000   # phone + desktop screenshots (SCHEMES=light,dark)
```

## Deploying (free)

1. Create a GitHub repository and push this folder to it.
2. In the repo's **Settings → Actions → General**, set *Workflow permissions* to **Read and write** so the daily job
   can commit new data. Run **Actions → Update menus → Run workflow** once to check it works.
3. Import the repository in [Vercel](https://vercel.com/new) (framework: Next.js, no settings needed). Every data
   commit triggers a redeploy.

The workflow runs at 09:15 UTC each day. Edit the `cron` line in `.github/workflows/update-menus.yml` to change it.
