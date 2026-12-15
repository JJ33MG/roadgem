// Writes the ten sample Onderweg-boekjes (PDF) and PNG previews of four of their pages to docs/onderweg-samples/.
// Run from backend/: npx ts-node --transpile-only src/scripts/kidsBookSamples.ts [langs, e.g. nl,en] [sample key] [--all-pages]
import fs from 'node:fs';
import path from 'node:path';
import { isLang, type Lang } from '../i18n/lang';
import { bookPdf, buildBook, pagePng } from '../kidsBook/render';
import { planPages } from '../kidsBook/model';
import { SAMPLE_BOOKS, sampleInput } from '../kidsBook/samples';

async function main() {
  const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  const all = process.argv.includes('--all-pages');
  const langs = (args[0] ?? 'nl,en').split(',').filter(isLang) as Lang[];
  const only = args[1];
  const out = path.join(__dirname, '..', '..', '..', 'docs', 'onderweg-samples');
  fs.mkdirSync(path.join(out, 'pages'), { recursive: true });
  for (const lang of langs) {
    for (const key of Object.keys(SAMPLE_BOOKS)) {
      if (only && only !== key) continue;
      const opts = { lang, names: [] as string[] };
      const input = sampleInput(key, lang);
      const pdf = await bookPdf(input, opts);
      fs.writeFileSync(path.join(out, `${key}-${lang}.pdf`), pdf);
      const pages = buildBook(input, opts);
      const plan = planPages(input);
      // The previews: the cover, the first bingo card, the first colouring page and the first "How far still?" page.
      const pick = all ? plan.map((_, i) => i) : ['cover', 'bingo', 'colour', 'progress'].map((k) => plan.findIndex((p) => p.kind === k));
      if (lang === langs[0] || all) {
        for (const i of pick) {
          fs.writeFileSync(path.join(out, 'pages', `${key}-${lang}-${String(i + 1).padStart(2, '0')}-${plan[i].kind}.png`), await pagePng(pages[i], 600));
        }
      }
      console.log(`${key} (${lang}): ${pages.length} pages, ${Math.round(pdf.length / 1024)} KB`);
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
