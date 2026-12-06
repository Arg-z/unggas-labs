# C3 — DOI resolution run (Product 004, revision 29af60f)

Date: 2026-12-06 (UTC). Host: InstaBox muse-2 (network available). Machine-readable
companion: `doi-resolution.json` (same directory).

Method (as specified by the principal):

```
grep -oE "10\.[0-9]{4,9}/[A-Za-z0-9._()/:-]+" research/egg-quality/SCIENTIFIC_FORMULA_REGISTRY.md | sort -u
# 18 unique DOIs (section 3, references)
while read doi; do curl -sIL -o /dev/null -m 20 -w "%{http_code} %{url_effective}" "https://doi.org/$doi"; done
```

| DOI | HTTP | Resolved to |
|-----|------|-------------|
| 10.1002/vms3.71143 | 403 | onlinelibrary.wiley.com/doi/10.1002/vms3.71143 |
| 10.1016/j.jfoodeng.2007.08.022 | 200 | linkinghub.elsevier.com/retrieve/pii/S0260877407004633 |
| 10.1016/j.psj.2020.12.062 | 200 | linkinghub.elsevier.com/retrieve/pii/S0032579120310166 |
| 10.1016/j.psj.2026.107314 | 200 | linkinghub.elsevier.com/retrieve/pii/S003257912600934X |
| 10.1016/j.psj.2026.107356 | 200 | linkinghub.elsevier.com/retrieve/pii/S0032579126009879 |
| 10.1016/j.psj.2026.107688 | 200 | linkinghub.elsevier.com/retrieve/pii/S0032579126013222 |
| 10.1016/j.psj.2026.108013 | 200 | linkinghub.elsevier.com/retrieve/pii/S0032579126016470 |
| 10.1021/acsomega.6c10822 | 403 | pubs.acs.org/acsodf/article/11/43/67906/5454242/... |
| 10.1079/wps19970014 | 403 | tandfonline.com/doi/full/10.1079/WPS19970014 |
| 10.1080/00071667508416224 | 403 | tandfonline.com/doi/abs/10.1080/00071667508416224 |
| 10.1093/ps/84.3.482 | 200 | linkinghub.elsevier.com/retrieve/pii/S0032579119445537 |
| 10.3382/ps.0411461 | 200 | linkinghub.elsevier.com/retrieve/pii/S0032579119377077 |
| 10.3382/ps.0611599 | 200 | linkinghub.elsevier.com/retrieve/pii/S0032579119352770 |
| 10.3382/ps.0632471 | 200 | linkinghub.elsevier.com/retrieve/pii/S0032579119466674 |
| 10.3390/ani16182819 | 403 | mdpi.com/2076-2615/16/18/2819 |
| 10.3390/ani16203201 | 403 | mdpi.com/2076-2615/16/20/3201 |
| 10.3390/foods15162850 | 403 | mdpi.com/2304-8158/15/16/2850 |
| 10.3390/foods15213956 | 403 | mdpi.com/2304-8158/15/21/3956 |

## Verdict

**All 18 of 18 DOIs resolved** to a publisher target (`url_effective` shows the DOI
redirect succeeded). The 403 responses are publisher bot-protection against HEAD
requests from datacenter IPs (Wiley, ACS, Taylor & Francis, MDPI) — they occur after a
successful DOI resolution and are not broken references. No DOI returned 404/410 or
failed to redirect.

Caveat recorded honestly: this verifies that the identifier resolves, not that the
cited claim matches the paper's content (content review is C4 redistribution review
territory and was NOT REVIEWED by QA).
