# PPTStudio — test report

Run on 2026-12-05 in a sandbox **without internet access to the AI APIs**, so the AI calls used the built-in offline mock provider (`AI_MOCK=true`). The fallback chain was tested separately against local stub servers.

## End-to-end browser test (`tests/e2e_test.py`)

```
PASS (a) outline has exactly 10 entries — 10
PASS (a) generated deck has exactly 10 slides — api=10, thumbnails=10
PASS (b) rule 'Never use the word leverage' followed (source contained it)
PASS (b) Ask my profile returns the fixed answer word for word — 'This presentation was made by Aarav Sharma.'
PASS (b) Ask my profile answers from profile data — 'Nimbus Auto Components Pvt. Ltd.'
PASS (b) every generation prompt carries the PERSONAL DATA PROFILE block with data — 4 prompts
PASS (c) 'My Brand' theme selected with brand colours — theme=my-brand
PASS (c) logo shown on title slide
PASS (c) closing slide is last and has name + contact
PASS (c) closing slide renders contact + logo in the editor
PASS (e) PPTX opens with 10 slides, file named after deck — 10 slides, Our Plant At Chakan Improved Its OEE….pptx
PASS (e) PPTX has real editable text + speaker notes — notes on 10 slides
PASS (e) PPTX has native tables/charts/images where used — tables=1 charts=0 pictures=2
PASS (e) PDF opens, one 16:9 page per slide — 10 pages 960.0x540.0
PASS (e) PNG current slide opens (2560x1440) — (2560, 1440)
PASS (e) PNG ZIP contains all 10 slides — 10 files
PASS (d) toggle OFF: prompts say profile is off and contain no profile data — 3 prompts checked
PASS (d) toggle OFF: no contact/brand/logo applied
PASS (d) toggle OFF: still exactly 10 slides
PASS per-slide AI action 'Turn into timeline' applied
PASS chat 'add a slide about pricing after slide 3' inserts slide 4
PASS chat answers questions about me from the profile
PASS autosave persisted chat edit (11 slides) — 11
PASS share link renders read-only deck and never exposes the profile
PASS present mode navigates with arrow keys
PASS no JavaScript errors in the browser console
26/26 checks passed.
```

Extra checks:
- PPTX of the seeded demo deck contains a **native, editable column chart** (April 4200 / September 2900).
- PPTX opened in LibreOffice renders all 10 slides with editable text, a native table, and timeline/card shapes.
- Hindi (Devanagari) + Hinglish render correctly in the editor and in PNG/PDF exports (Noto Sans Devanagari bundled).

## aiRouter fallback (stub providers)

| Step | Result |
|---|---|
| Groq returns HTTP 429 | retried once, then skipped |
| Gemini returns non-JSON text | one "repair your JSON" follow-up, still invalid → skipped |
| OpenRouter returns JSON inside ```json fences | parsed, validated with zod, answered; prompt contained the profile block |
| All providers unreachable | HTTP 503 with a plain-language message and the list of attempts |

## Unit checks
- Large profile (10.6k chars): core sections sent in full, only Hosur-related facts sent for Hosur content, unrelated filler dropped, "more data exists" note added.
- File parsing: DOCX, PDF, MD and PPTX all extracted correctly.
- Profile validator: reports the line and a plain-language reason for syntax errors (e.g. extra comma) and wrong types (e.g. `skills` as text instead of a list); warns on card / account / ID-like numbers.

## Bugs found and fixed during testing
- The Edit-with-AI chat panel crashed in current Chrome (a one-line React effect returned the Promise from `scrollIntoView`).
- Centred closing-slide lists showed bullet markers far from the text (web + PPTX).
- The Settings page scrolled sideways because the JSON editor stretched its column.
- Server production build used an unsupported tsup CLI flag (moved to `tsup.config.ts`).
- zod v3/v4 mismatch between workspaces (pinned to v3 everywhere).

## Not tested here (needs your keys / network)
- Real Groq / Gemini / OpenRouter output quality, Unsplash / Openverse image search, URL import of live pages, MongoDB Atlas, Render/Vercel deploys.
