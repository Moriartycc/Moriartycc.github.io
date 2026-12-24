# Chen Cheng — academic homepage

Personal academic website published with GitHub Pages and Jekyll.

## Active content

- Homepage: `_pages/about.md`
- Publications: `_data/publications.yml` and `_includes/publications-list.html`
- Teaching: `_pages/teaching.html`
- CV: `files/cv/cv.tex` and `files/cv/cv.pdf`
- Thoughts & Posts: `_pages/thoughts-on-ai.md`
- Cycling: `_pages/cycling.md`
- Research-theme map markup and data in `_includes/research-theme-map.html`
- Map rendering in `assets/js/research-theme-map.js`
- Shared diamond and starmap paper window in `assets/js/topic-papers.js`

## Research-theme data

The controlled concepts and paper sources are defined in
`scripts/research_theme_concepts.json`. To refresh the corpus-derived scores:

```powershell
python scripts/build_research_theme_scores.py
node scripts/validate_research_theme_map.js
```

The rebuild writes `_data/research_theme_scores.json`. Each mapped paper in
`_data/publications.yml` uses the matching `corpus_id` from the concept file.
Keep this ID stable when updating titles, venues or links. After a Jekyll build,
run `node scripts/validate_research_theme_map.js _site/index.html` to check
the rendered map data and paper cards against the corpus. Review the homepage
interactions before publishing changes to concepts, sources, or relevance
scores.

## Publication and CV updates

Keep the first-preprint chronology in `_data/publications.yml`. Mirror verified
bibliographic and status changes in `files/cv/cv.tex`, compile `files/cv/cv.pdf`,
and check that the embedded CV page still renders correctly.

The daily Codex maintenance review is preview-only: it proposes source-backed
updates for approval and does not modify or publish the site automatically.

## Local preview

```powershell
bundle install
bundle exec jekyll serve
```

To run the optional starmap browser checks, install Playwright and its Chromium,
Firefox and WebKit browsers in a development environment. Run
`node scripts/check_starmap.js http://127.0.0.1:4000/` or substitute the deployed
homepage URL. Set `CHROME_CHANNEL=chrome` to use installed Chrome for Chromium
checks. The site itself has no Playwright dependency.

Generated directories such as `_site`, `tmp`, `.sass-cache`, and `vendor` are ignored
and should not be committed.
