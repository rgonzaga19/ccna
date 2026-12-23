# Prompt 11 audit record

Audit date: 2026-12-22

## Content findings

| ID | Issue | Severity | Fix/status |
| --- | --- | --- | --- |
| q-1.3-11 | The stem said a host could not ping its on-subnet gateway and also said it had no default gateway. Missing a default gateway does not prevent on-link communication to the gateway, so the stated symptom did not follow from the keyed fault. | Medium | Removed the unrelated failed ping from the stem. The question now asks only about the missing route to off-subnet internet destinations. |
| q-1.4-07 | Explanation suggested DHCPv6 as a way to learn the default gateway. Hosts learn IPv6 default routers from Router Advertisements; DHCPv6 does not provide the default router. | High | Corrected the explanation to identify Router Advertisements and remove the DHCPv6 claim. |

The question bank currently contains 285 questions across topics 1.1–3.4. There are no question files for domains 4 or 5, so a 60-question sample across all five domains cannot be drawn from this project. I did not invent a sample or report domain 4/5 answers as audited. The remaining question corpus still needs the requested independent 60-item review once all domains have questions.

## Blueprint comparison

Compared `src/data/blueprints/v2.0.json` to Cisco's [official 200-301 CCNA v2.0 exam topics PDF](https://learningcontent.cisco.com/documents/marketing/exam-topics/200-301_CCNA_v2.0_Exam_Topics_PDF.pdf), fetched again on the audit date. The file contains the same five domain names, weights (25/25/20/20/10), and all 29 numbered topics from 1.1 through 5.6, including the listed subtopics. No missing, renamed, or reweighted topics found.

## Verb and output fidelity

Available questions for troubleshooting, diagnosis, interpretation, and validation topics include output exhibits. Exhibit counts are 1.1: 3, 1.3: 3, 1.4: 3, 1.6: 3, 1.7: 3, 2.3: 4, 2.4: 6, 3.1: 3, 3.2: 3, and 3.4: 3. Topics 4.4 and 5.6 currently have zero practice questions, so their output-analysis coverage is absent. This is a presence check, not an independent correctness review of every exhibit.

## Engineering checks

- `npm run build`: passed. Vite generated a service worker, Workbox runtime, and manifest. Build reports a 1.45 MB minified JS chunk warning.
- `npm test -- --coverage`: passed, 13 files and 178 tests. Coverage: 82.91% statements, 69.48% branches, 83.77% functions, 87.84% lines.
- `npm run validate:content`: passed, 285 questions, 400 flashcards, 9 lessons, 12 labs, 26 AI items.
- Added an IndexedDB v1-to-v3 migration test. It confirms an existing progress row and session survive and that the new stores are present after upgrade.
- Changed the footer text from slate-500 to slate-400 to improve small-text contrast against the dark page background.
- A browser-based keyboard/screen-reader/contrast check and Lighthouse PWA/offline run were not available in this execution environment. The build proves service worker and manifest generation, not runtime offline behavior.

## Legal and ethics check

- App footer includes: “Not affiliated with or endorsed by Cisco Systems, Inc.”
- App uses Cisco and CCNA descriptively in the product name/context and identifies Cisco trademarks in the footer.
- The inspected content entries are marked `source: "original"`; no exam-dump or braindump labels were found. This cannot prove authorship provenance for every item.

