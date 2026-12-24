# Megawatt Queue

[Open the explorer](https://coolcode.ca/megawattqueue/) · [CoolCode](https://coolcode.ca/) · By Jeffrey Dyer

<!-- coolcode:guide -->
Compare Greenlight and Keephills in August and September 2026. Both 115 MW Keephills steps switch to dates under review. Check the separate Phase 1 allocation, then use Find cancellations to see which requests AESO explicitly closed.
<!-- /coolcode:guide -->

Choose an edition or click a chart bar to compare the two selected projects. [Start with August 2026](https://coolcode.ca/megawattqueue/#month=2026-08&a=P2936&b=P3083&unit=load). Each card shows the reported demand steps, planning inclusion, stage, source row and a history of changes. Search by number, area or a name from any edition. Archive results and the CSV use the latest matching observation per ID. Status filters therefore find past cancellations even after rows disappear from current reports.

## What the numbers mean

- [Alberta Electric System Operator monthly workbooks](https://www.aeso.ca/grid/transmission-projects/connection-project-reporting/) identify connection requests by project number. The first comparable Data Load edition found was November 2024. No December 2024 file was linked on the initial check. Missing editions are hatched. Records before an ID appears or after it disappears carry no assumed status.
- The chart includes open rows whose MW Type contains Data Load, including mixed projects. Each bar counts distinct IDs or sums numeric DTS contract changes across energization steps. The chart compares against the same month a year earlier when available, otherwise the preceding saved edition. STS generation, blank cells and text notes contribute no MW. One site may have several requests or alternatives. These figures cannot measure actual electricity use or predict when a centre will open.
- See the [column guide](https://www.aeso.ca/assets/AESO-Connection-Project-List-Guide-v2.pdf) for stages and inclusion. Recently Cancelled and Recently Energized remain searchable outside open totals. The [Phase 1 load allocation](https://www.aeso.ca/grid/connecting-to-the-grid/large-load-projects/) is checked separately. The latest allocation remains visible while browsing earlier editions.
- The [archive](https://coolcode.ca/megawattqueue/queue.json) stores derived factual observations, source rows, URLs, SHA-256 digests, capture dates and earlier versions when observed. It excludes original workbooks. Workbook month, requested in-service dates, date first seen here and latest successful source check are distinct. Original material © Alberta Electric System Operator. [AESO terms](https://www.aeso.ca/legal/). Independent analysis with no endorsement.
- Search text stays in memory. Copy comparison link includes the edition, two project IDs and chart measure in the fragment. The CoolCode visit counter receives the tool ID. External sources load when selected. The locally hosted font has its licence in web/body-OFL.txt.

## Expand or customize

1. Edit project_pairs in sources.json to add a pair of project numbers, for example `["P3151","P3152"]`. All parsed project IDs are automatically available regardless of presets. The same file controls the first comparable edition, URLs, minimum sheet size, backfill limit and number of recent files to recheck. Check the original before changing the Phase 1 reference MW or accepted schema.
2. Install refresh requirements and run the collector from the repository root. Weekly checks revisit recent files and any new or relinked editions. Add `--all` to revisit all linked comparable files. For an offline replay use `--offline PATH` with reporting.html, loads.html and the workbooks under their original filenames. Any failed validation leaves the last archive intact.
3. Review the archive diff, run the tests and preview the offline build. Chromium is needed only for browser checks.

```sh
python3 -m pip install -r requirements.txt
python3 scripts/refresh.py
node --test tests/*.test.mjs
python3 -m unittest discover -s tests -v
python3 scripts/build.py
python3 -m pip install -r tests/browser-requirements.txt
python3 -m playwright install chromium
python3 tests/browser_smoke.py
python3 -m http.server 8000 --directory dist
```

4. Commit source and web/queue.json, keeping dist/ untracked. For Jeffrey Dyer verify both author and committer emails are 911357+jsdyer@users.noreply.github.com. Push reviewed changes to main and verify the Pages deployment and public archive. Keep the weekly collector manually dispatchable and listed in the schedule guard and independent Linux watchdog. Check both the top-level checked date and latest edition.
5. Follow the [CoolCode lifecycle](https://github.com/jsdyer/jsdyer.github.io/blob/main/docs/tool-lifecycle.md). Sync tool.json into the hub catalogue and run `python3 scripts/sync_guides.py --tool megawattqueue` there before regenerating the README. Verify routing, sitemap and monitoring. Preserve the final navigation pass after HTML generation.
