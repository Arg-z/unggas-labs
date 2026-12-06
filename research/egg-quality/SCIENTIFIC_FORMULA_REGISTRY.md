# Product 004 — Scientific Formula Registry (Egg Quality Laboratory)

**Status:** Checkpoint A foundation — for principal review
**Registry version:** 1.0.0 (2026-12-06)
**Branch:** `mission-004-egg-quality-laboratory` (HEAD `579d857`)
**Author:** Scientific Engineer, UnggasLabs

This is the core scientific deliverable of Product 004. It defines every candidate parameter,
the exact equation, its provenance, its units, its domain constraints, its species scope and its
limitations, and classifies each as APPROVED FOR IMPLEMENTATION, RESTRICTED or DEFERRED.

**How this registry was verified.** Every equation below was located in a source that was actually
read (open-access full text, extension page, or US Government standard text fetched in full
during this review), or in a reference list of a read source, with the bibliographic record
independently confirmed against the Crossref API. No reference, DOI, coefficient, threshold or
validation result in this file is invented or guessed. Where a source could not be read (paywall),
it is marked `bibliographic verification only` and its equations are NOT approved from it.
Numerical verification evidence (independent re-derivation of the implementation) **does not yet
exist**; it is a mandatory acceptance criterion and runs on InstaBox. `Evidence exists? = No`
on every entry means exactly that: the formula is verified against literature, the implementation
is not yet verified.

## 1. Derivation classes (how a number comes to exist)

| Class | Meaning | Trust |
|---|---|---|
| **measured** | Read off an instrument (balance, caliper, micrometer, gauge, cylinder). | As good as the instrument and the protocol |
| **deterministically derived** | Fixed arithmetic on measured values (percentages, ratios, means, ρ = m/V). | Exact, given inputs |
| **empirical estimate** | Fitted equation published from real eggs (surface area from weight, etc.). | Approximation; validity bounded by fitted sample |
| **species-dependent interpretation** | A threshold/grade derived for one species applied to an observation. | Only within the species and standard it came from |
| **experimental classification** | Conventional labels without a verifiable universal benchmark. | Comparison only, never biology |

## 2. Status definitions

| Status | Meaning |
|---|---|
| **APPROVED FOR IMPLEMENTATION** | Equation verified from sources read at the level used; implementable under the stated domain constraints and species scope. |
| **RESTRICTED** | Implementable only under hard constraints (species gate, prerequisite, display restriction, or estimate-class labelling). |
| **DEFERRED** | Not implementable now. Exact constants/equation could not be verified, or prerequisites cannot be met. Revisit only with a readable source. |

## 3. Reference table (sources actually used)

| Ref ID | Source | What it supports here | Read level | Licence/notes |
|---|---|---|---|---|
| `usda-ams-56` | USDA AMS, *United States Standards, Grades, and Weight Classes for Shell Eggs*, AMS 56, effective July 20, 2000. https://www.ams.usda.gov/sites/default/files/media/Shell_Egg_Standard%5B1%5D.pdf | HU grade thresholds (AA ≥ 72, A 60–<72, B < 60 at 45–60 °F), consumer weight classes, **chicken-only applicability** (§56.200(a)) | Full PDF text read | US Government work; public domain (17 U.S.C. §105) |
| `usda-ah75` | USDA AMS, *Egg-Grading Manual*, Agricultural Handbook No. 75. https://www.ams.usda.gov/sites/default/files/media/Egg%20Grading%20Manual.pdf | Breakout protocol; albumen-height measurement point convention; micrometer zeroing; HU origin (Raymond Haugh, 1937); candling practice | Full PDF text read | US Government work; public domain |
| `butcher-miles-2012` | Butcher, G.D. & Miles, R.D., *Concepts of Eggshell Quality*, UF/IFAS (VM69/VM013). https://edis.ifas.ufl.edu/publication/VM013 | Shell-quality context: thickness ≠ strength; multiple causation. Already in `src/data/references.ts` | Full page read | Extension publication; cited, not redistributed |
| `samli-2026` | Şamlı, M.Ş. & Kırıkçı, K. (2026), *Animals* 16(18):2819. DOI 10.3390/ani16182819 | Exact method statements: HU (7.57/1.7), albumen index, yolk index, albumen/yolk/shell ratios, measurement instruments (chukar partridge eggs) | Full text read (EPMC) | CC BY 4.0 |
| `wang-2021` | Wang, L.C. et al. (2021), *Poultry Science* 100(3):100965. DOI 10.1016/j.psj.2020.12.062 | SI, Dg, S = πDg², sphericity, V = (π/6)LW² applied to chicken, duck, goose; shell protocols (membrane vs calcified shell; 30-piece thickness; strength gauge orientation) | Full text read (EPMC) | CC BY-NC-ND 4.0 |
| `boenkum-2026` | Boonkum, W., Authaida, S., Chankitisakul, V. et al. (2026), *Animals* 16(20):3201. DOI 10.3390/ani16203201 | SI = (width/length)×100; ESA = 3.9782·W^0.7056 attributed to Hughes (1984) | Full text read (EPMC) | CC BY 4.0 |
| `konca-2026` | Konca, Y. et al. (2026), *Poultry Science*, 108013. DOI 10.1016/j.psj.2026.108013 | Same ESA equation attributed to Carter (1975); shell weight per unit surface area (mg/cm²); 3-region thickness (sharp/blunt/equator, 0.01 mm micrometer); Instron breaking strength (N) | Full text read (EPMC) | CC BY-NC-ND 4.0 |
| `zhang-2026` | Zhang, Y. et al. (2026), *Poultry Science* 105(12):107688. DOI 10.1016/j.psj.2026.107688 | HU formula applied to ducks and chickens; 3-point albumen height; yolk height/diameter; shell ratio; species-specific reference ranges | Full text read (EPMC) | CC BY-NC-ND 4.0 |
| `pashaei-2026` | Pashaei Jalal, M. et al. (2026), *Veterinary Medicine and Science*. DOI 10.1002/vms3.71143 | Japanese quail: HU per Haugh (1937); tripod micrometer; ellipsoid geometry citing Altuntaş & Şekeroğlu (2008), Narushin (2005) | Full text read (EPMC) | CC BY-NC-ND 4.0 |
| `calil-2026` | Calil Thomas, A.C. et al. (2026), *Poultry Science* 105(10):107356. DOI 10.1016/j.psj.2026.107356 | Archimedes specific-density protocol and formula; 0.998 correction at 20 °C; flotation-vs-Archimedes bias evidence | Full text read (EPMC) | CC BY 4.0 |
| `bermudez-2026` | Bermudez-Aguirre, D., Carter, J. & Juneja, V.K. (2026), *Foods* 15(16):2850. DOI 10.3390/foods15162850 | HU and YI decay with storage time/temperature (10/21/35 °C); YI ≈ 0.45 fresh (chicken); instrument (DET 6500) | Full text read (EPMC) | CC BY 4.0 |
| `wangy-2026` | Wang, Y., Zhang, Z. & Shi, X. (2026), *Poultry Science* 105:107314. DOI 10.1016/j.psj.2026.107314 | Cross-species review: external/internal quality indicators; species-specific management for duck, goose, quail | Full text read (EPMC) | CC BY 4.0 |
| `hacisalihoglu-2026` | Hacısalioğlu, S. et al. (2026), *ACS Omega*. DOI 10.1021/acsomega.6c10822 | Albumen weight by difference protocol (chicken hens) | Full text read (EPMC) | CC BY 4.0 |
| `smartegg-2026` | *Smart Egg Processing in the Digital Food Era, Part I* (2026), *Foods* 15(21):3956. DOI 10.3390/foods15213956 | HU as industry standard ≈90 years; yolk index = yolk height/yolk diameter; destructive-sampling limitation | Full text read (EPMC) | CC BY 4.0 |
| `eisen-1962` | Eisen, E.J., Bohren, B.B. & McKean, H.E. (1962), *Poultry Science* 41(5):1461–1468. DOI 10.3382/ps.0411461 | Standard methodological reference for the Haugh unit | Bibliographic verification only (Crossref; paywalled). Content not read |
| `carter-1975` | Carter, T.C. (1975), *British Poultry Science* 16(5):541–543. DOI 10.1080/00071667508416224 | Original of the weight-based surface-area equation (per `konca-2026`) | Bibliographic verification only (Crossref; paywalled). Content not read |
| `hughes-1984` | Hughes, R.J. (1984), *Poultry Science* 63(12):2471–2474. DOI 10.3382/ps.0632471 | Same equation attributed by `boenkum-2026` | Bibliographic verification only (Crossref; paywalled) |
| `thompson-hamilton-1982` | Thompson, B.K. & Hamilton, R.M.G. (1982), *Poultry Science* 61:1599–1605. DOI 10.3382/ps.0611599 | Flotation vs Archimedes precision/accuracy comparison (chicken) | Bibliographic verification only (Crossref; paywalled) |
| `altuntas-2008` | Altuntaş, E. & Şekeroğlu, A. (2008), *Journal of Food Engineering* 85(4):606–612. DOI 10.1016/j.jfoodeng.2007.08.022 | Shape-index/mechanical-properties origin (chicken), cited via `pashaei-2026` | Bibliographic verification only (Crossref; paywalled) |
| `narushin-2005` | Narushin, V.G. (2005), *Poultry Science* 84(3):482–484. DOI 10.1093/ps/84.3.482 | Egg geometry from length/breadth, cited via `pashaei-2026` | Bibliographic verification only (Crossref; paywalled). Equations NOT read → not approved from it |
| `narushin-1997` | Narushin, V.G. (1997), *World's Poultry Science Journal* 53(2):141–153. DOI 10.1079/wps19970014 | Non-destructive egg measurements review | Bibliographic verification only (Crossref; paywalled) |
| `haugh-1937` | Haugh, R.R. (1937), "The Haugh Unit for Measuring Egg Quality", *U.S. Egg & Poultry Magazine* 43:552–573 | Origin of the Haugh unit; author/year corroborated by `usda-ah75`; full entry as printed in `pashaei-2026` reference list | Bibliographic verification only (1937 trade magazine; not directly readable) |

**Attribution honesty note.** The weight-based surface-area equation `ESA = 3.9782·W^0.7056` is
attributed to Carter (1975) by `konca-2026` and to Hughes (1984) by `boenkum-2026`. Both
attributions were read; the conflict is recorded, not resolved. The equation itself is verified
(both sources state identical coefficients); its origin is ambiguous in the open literature.

## 4. Registry conventions

- **Canonical storage units:** mass g; length mm; volume cm³; area cm²; density g/cm³ (specific
  density may be displayed g/L); strength N (kgf recorded as measured with explicit unit field).
- **Logs are base 10** unless stated. `log10` entries require a strictly positive argument.
- **No silent conversion.** g vs kg, mm vs cm, N vs kgf conversions happen only at the input layer
  with a recorded unit; outputs state their unit.
- **Missing input → missing output.** A derived value is computed only when all its inputs are
  non-missing; otherwise it is stored as missing and never as zero or an imputed value.
- **Formula stamp.** Every derived value records `formulaId` and `formulaVersion` from this
  registry. Changing a constant is a version bump, not a refactor.
- **Worked examples** are hand-checkable arithmetic illustrations (computed with Python's standard
  library during this review to avoid arithmetic slips); they are NOT validation evidence.

---

## A. External parameters

### A0. Measured observation fields

These are capture fields, not formulas. They are APPROVED for implementation as measured inputs
with the prerequisites listed; instruments and protocols live in `MEASUREMENT_PROTOCOLS.md`.

| ID | Field | Canonical unit | Instrument & precision floor | Status |
|---|---|---|---|---|
| `EQ-M-001` | egg weight | g | balance, ≤0.1 g (0.01 g preferred) | APPROVED (measured) |
| `EQ-M-002` | egg length (longest axis) | mm | caliper, 0.01–0.1 mm | APPROVED (measured) |
| `EQ-M-003` | egg width (maximum equatorial) | mm | caliper, 0.01–0.1 mm | APPROVED (measured) |
| `EQ-M-004` | direct volume (displacement) | cm³ | graduated cylinder / displacement, 0.1 cm³ | APPROVED (measured) |
| `EQ-M-005` | albumen weight | g | balance, 0.01 g | APPROVED (measured) |
| `EQ-M-006` | albumen height | mm | tripod micrometer / digital gauge, 0.01–0.1 mm | APPROVED (measured) |
| `EQ-M-007` | albumen length & width | mm | caliper/rule on flat surface | APPROVED (measured) |
| `EQ-M-008` | yolk weight | g | balance, 0.01 g | APPROVED (measured) |
| `EQ-M-009` | yolk height | mm | tripod micrometer/gauge | APPROVED (measured) |
| `EQ-M-010` | yolk diameter | mm | caliper | APPROVED (measured) |
| `EQ-M-011` | shell weight (dried, membrane state recorded) | g | balance, 0.01–0.1 g | APPROVED (measured) |
| `EQ-M-012` | shell thickness at N locations | mm | micrometer with ball anvil, 0.001–0.01 mm | APPROVED (measured) |
| `EQ-M-013` | breaking strength | N or kgf (unit recorded) | compression tester / eggshell strength gauge | APPROVED (measured) |
| `EQ-M-014` | candling observations (air cell depth, spots, cracks) | qualitative / mm | candling lamp | APPROVED (measured, qualitative) |

All measured fields: value must be `> 0` where physically mandatory (weights, dimensions), finite,
and within instrument bounds; blanks stay missing. Evidence exists? No (implementation not yet
verified numerically).

### EQ-F-001 — Shape index (SI)

- **Version:** 1.0.0
- **Class:** deterministically derived (conventional index)
- **Status:** APPROVED FOR IMPLEMENTATION
- **Inputs:** egg width W [mm], egg length L [mm] (measured, EQ-M-003/002)
- **Output:** SI [%], dimensionless ratio scaled by 100
- **Formula:** `SI = (W / L) × 100`
- **Attribution:** definition stated and applied in `wang-2021` (which cites Sarica & Erensayin
  2004 for it), `boenkum-2026`, `pashaei-2026` (quail), `zhang-2026` (duck/chicken).
- **Prerequisites:** L and W measured along the longest axis and the maximum equatorial diameter
  respectively, same egg.
- **Domain:** L > 0, W > 0; physically W ≤ L (W > L is a data error — flag as impossible, not as
  a shape).
- **Species/validated scope:** applied to chicken (`wang-2021`, `boenkum-2026`), duck and goose
  (`wang-2021`), Japanese quail (`pashaei-2026`), chukar partridge (`samli-2026` context).
- **Limitations:** a geometric descriptor, **not a quality grade**; no universal SI threshold
  exists across species/strains; normal ranges are species- and strain-specific.
- **Worked example:** L = 57 mm, W = 45 mm → SI = 78.95 %.
- **Numerical verification evidence exists?** No.

### EQ-F-002 — Geometric mean diameter (Dg)

- **Version:** 1.0.0
- **Class:** deterministically derived (geometry)
- **Status:** APPROVED FOR IMPLEMENTATION
- **Inputs:** L [mm], W [mm]
- **Output:** Dg [mm]
- **Formula:** `Dg = (L × W²)^(1/3)`
- **Attribution:** stated in `wang-2021` (citing Mohsenin 1970); applied there to chicken, duck,
  goose.
- **Domain:** L > 0, W > 0; cube root of a positive number is always defined; overflow-safe
  implementation required for large products (use logs or cbrt).
- **Species scope:** as `wang-2021` (chicken, duck, goose).
- **Limitations:** descriptive geometric summary; assumes an egg of revolution with circular
  cross-section.
- **Worked example:** L = 57, W = 45 → Dg = 48.69 mm.
- **Numerical verification evidence exists?** No.

### EQ-F-003 — Estimated surface area from geometry (S = π·Dg²)

- **Version:** 1.0.0
- **Class:** empirical estimate (geometric approximation)
- **Status:** APPROVED FOR IMPLEMENTATION (estimate-labelled)
- **Inputs:** Dg [mm] from EQ-F-002
- **Output:** S [cm²]
- **Formula:** `S = π × Dg²`
- **Attribution:** stated in `wang-2021` (citing Mohsenin 1970; Baryeh & Mangope 2003), applied to
  chicken, duck, goose eggs.
- **Prerequisites:** valid L, W.
- **Domain:** Dg > 0.
- **Limitations:** treats the egg as a sphere of diameter Dg — a deliberate engineering
  approximation, systematically biased relative to true ovoid surface; display must carry the
  `estimate` label. Cross-check against EQ-F-008 is a useful sanity warning, not a correctness
  test.
- **Worked example:** Dg = 48.69 mm → S = 74.48 cm².
- **Numerical verification evidence exists?** No.

### EQ-F-004 — Estimated volume from geometry (V = (π/6)·L·W²)

- **Version:** 1.0.0
- **Class:** empirical estimate (prolate-spheroid-type geometric approximation)
- **Status:** APPROVED FOR IMPLEMENTATION (estimate-labelled)
- **Inputs:** L [mm], W [mm]
- **Output:** V [cm³]
- **Formula:** `V = (π/6) × L × W²`
- **Attribution:** stated in `wang-2021` (citing Severa et al. 2013; Kumbar et al. 2016), applied
  to chicken, duck, goose; ellipsoid-geometry equations applied to quail in `pashaei-2026`
  (citing Altuntaş & Şekeroğlu 2008; Narushin 2005).
- **Domain:** L > 0, W > 0. Result in mm³ must be converted mm³ → cm³ (÷1000) explicitly.
- **Limitations:** assumes an ovoid with circular cross-section and no taper; a real egg's
  pointed end makes this an approximation. Compare with the measured displacement volume
  (EQ-M-004): a large divergence signals measurement error or unusual shape.
- **Worked example:** L = 57 mm, W = 45 mm → V = 60.44 cm³.
- **Numerical verification evidence exists?** No.

### EQ-F-005 — Sphericity (Φ)

- **Version:** 1.0.0
- **Class:** deterministically derived (geometry)
- **Status:** APPROVED FOR IMPLEMENTATION
- **Inputs:** Dg [mm] (EQ-F-002), L [mm]
- **Output:** Φ [%] (ratio × 100)
- **Formula:** `Φ = (Dg / L) × 100`
- **Attribution:** stated in `wang-2021` (citing Severa et al. 2013; Kumbar et al. 2016).
- **Domain:** L > 0; Dg ≤ L physically (Φ > 100 means W > L — data error).
- **Species scope:** as `wang-2021` (chicken, duck, goose).
- **Limitations:** shape descriptor only; monotone transform of shape index, adds no independent
  information beyond SI/Dg.
- **Worked example:** Dg = 48.69 mm, L = 57 mm → Φ = 85.42 %.
- **Numerical verification evidence exists?** No.

### EQ-F-006 — Egg density from measured displacement volume

- **Version:** 1.0.0
- **Class:** deterministically derived (definition of density)
- **Status:** APPROVED FOR IMPLEMENTATION
- **Inputs:** egg weight m [g] (EQ-M-001), direct volume V [cm³] (EQ-M-004)
- **Output:** ρ [g/cm³]
- **Formula:** `ρ = m / V`
- **Attribution:** definition of density; measurement context in `calil-2026` (egg SD as an
  indirect shell-quality indicator, `wangy-2026`).
- **Domain:** V > 0. Whole-egg density of a fresh chicken egg is near 1.07–1.10 g/cm³; values far
  outside the species-plausible band are flagged **unusual** (warning), not rejected — a desiccated
  or porous-shelled egg can legitimately drift.
- **Limitations:** the measured V includes shell; temperature of the displacement medium affects
  volume negligibly for reporting but should be recorded.
- **Worked example:** m = 60.0 g, V = 56.0 cm³ → ρ = 1.071 g/cm³.
- **Numerical verification evidence exists?** No.

### EQ-F-007 — Specific density by Archimedes (underwater weighing)

- **Version:** 1.0.0
- **Class:** deterministically derived from two measured weights (physically grounded in
  Archimedes' principle)
- **Status:** APPROVED FOR IMPLEMENTATION
- **Inputs:** egg weight in air m_air [g], egg weight submerged in fresh water m_sub [g], water
  temperature T [°C]
- **Output:** specific density ρ [g/L] (equivalently g/cm³ × 1000)
- **Formula:** `ρ = (m_air / m_sub) × ρ_water(T)`, with ρ_water(20 °C) ≈ 0.998 g/cm³ (the
  0.998 factor used by `calil-2026`); the app stores ρ_water(T) as a recorded parameter, not a
  hidden constant.
- **Attribution:** protocol and formula stated in `calil-2026` (citing Hamilton 1982 and Hempe et
  al. 1988 for the method; Kell 1975 for the water-density correction), chicken breeder eggs;
  `thompson-hamilton-1982` is the classical precision/accuracy comparison (bibliographic
  verification only).
- **Prerequisites:** intact shell; submerged weighing with the suspension tare removed (the
  `calil-2026` apparatus); water temperature recorded.
- **Domain:** m_sub > 0; a sinking egg's m_sub is positive. If the egg floats (m_sub ≤ 0) the
  density computation is undefined — report as invalid measurement, not as zero.
- **Limitations:** method comparability is a real problem — `calil-2026` found a systematic
  Archimedes-vs-saline-flotation bias (Bland–Altman −5.07 units, r = 0.466), so series measured
  by different methods must not be pooled silently. Protocol field records the method used.
- **Worked example:** m_air = 60.0 g, m_sub = 55.0 g, T = 20 °C →
  ρ = (60.0/55.0) × 998 g/L = 1089 g/L.
- **Numerical verification evidence exists?** No.

### EQ-F-008 — Estimated shell surface area from egg weight (Carter/Hughes equation)

- **Version:** 1.0.0
- **Class:** empirical estimate (weight-fitted regression)
- **Status:** **RESTRICTED** — approved for computation **only for chicken eggs**; estimate-labelled;
  species gate enforced in code and UI.
- **Inputs:** egg weight W [g] (EQ-M-001)
- **Output:** ESA [cm²]
- **Formula:** `ESA = 3.9782 × W^0.7056`
- **Attribution:** coefficients stated identically by `konca-2026` (attributing Carter 1975) and
  `boenkum-2026` (attributing Hughes 1984); origin conflict recorded (see §3 note). Both citing
  papers applied it to chicken eggs.
- **Domain:** W > 0; the equation was fitted on hen eggs and is not validated outside the chicken
  weight range sampled; extrapolation far beyond fitted range must be flagged.
- **Limitations:** a one-parameter regression — it carries no shape information at all; two eggs
  of equal weight but different shape get equal ESA by construction. Cross-species use (quail,
  duck, goose) is **not approved**: surface-to-mass scaling is size- and shape-dependent, and no
  cross-species validation was found in sources read. If applied anyway (user override), it is
  displayed as `estimate — species outside validated scope`.
- **Worked example:** W = 60 g → ESA = 71.51 cm².
- **Numerical verification evidence exists?** No.

### EQ-F-009 — Improved Narushin-type geometric models (1997; 2005; later)

- **Version:** —
- **Class:** empirical estimate
- **Status:** **DEFERRED.** The Narushin geometry papers (e.g. `narushin-2005`, `narushin-1997`)
  are real and widely cited (e.g. by `pashaei-2026`, by the shape-model literature), but their
  **equations could not be read** in this review (paywalled). No coefficient may be transcribed
  from memory or from citing papers' descriptions. Revisit only when a readable primary source is
  obtained; then enter as a new registry version.

---

## B. Internal parameters

### EQ-F-010 — Haugh Unit (HU), corrected/standard parameterization

- **Version:** 1.0.0
- **Class:** deterministically derived index over measured inputs; empirical origin (fitted to
  chicken eggs)
- **Status:** APPROVED FOR IMPLEMENTATION; **grade interpretation is separate and RESTRICTED**
  (EQ-X-001).
- **Inputs:** albumen height H [mm] (EQ-M-006), egg weight W [g] (EQ-M-001)
- **Output:** HU [dimensionless Haugh units]
- **Formula:** `HU = 100 × log10(H + 7.57 − 1.7 × W^0.37)`
- **Attribution:** the Haugh unit originates with `haugh-1937` (method, per `usda-ah75`;
  bibliographic entry as printed in `pashaei-2026`); this parameterization (constants 7.57 and
  1.7, exponent 0.37) is stated identically in `samli-2026`, `zhang-2026` (ducks and chickens),
  and in the `eisen-1962`-anchored lineage of the index; `smartegg-2026` records HU as the
  industry-standard freshness index ~90 years after introduction. Wikipedia (read as a secondary
  check) prints the same expression with 7.6 as a rounded constant and quotes the USDA grade
  descriptions; the unrounded 7.57 form from the peer-reviewed methods is implemented.
- **Prerequisites:** albumen height measured at the conventional point (see
  `MEASUREMENT_PROTOCOLS.md` §I: USDA breakout convention; 3-point averaging variant recorded),
  within minutes of breakout; egg internal temperature 45–60 °F (7.2–15.6 °C) per `usda-ams-56` /
  `usda-ah75`.
- **Domain constraints:** H > 0, W > 0, and `H + 7.57 − 1.7 × W^0.37 > 0` (log10 domain). For very
  large W with very small H the argument goes non-positive → the result is **undefined** (an
  explicit controlled error, never NaN, never a clamped value).
- **Species/validated scope:** constants derived from chicken eggs. The formula has been applied
  in peer-reviewed studies to duck (`zhang-2026`, with species-specific reference ranges),
  Japanese quail (`pashaei-2026`, citing Haugh 1937) and chukar partridge (`samli-2026`).
  Cross-species computation is therefore possible and published, but **no cross-species
  equivalence of HU values or thresholds is claimed**; USDA thresholds are chicken-only (EQ-X-001).
- **Limitations:** HU falls with storage time and rises with refrigeration — at 10 °C HU stayed
  ~80 (24 d) and ~74 (15 wk) while at 25–35 °C it fell to ~55 in a 1500-egg chicken study
  (`bermudez-2026`); it is a freshness/albumen-structure index, not a safety or nutritional
  measure; it is destructive; instrument and operator variation materially affect comparability
  (`smartegg-2026` on destructive sampling; `usda-ah75` on protocol sensitivity).
- **Worked examples:** H = 8 mm, W = 60 g → HU = 89.4. H = 4 mm, W = 60 g → HU = 58.4.
  H = 10 mm, W = 60 g → HU = 99.3.
- **Numerical verification evidence exists?** No.

### EQ-F-011 — Haugh Unit, original 1937 parameterization

- **Version:** —
- **Class:** empirical estimate (historical)
- **Status:** **DEFERRED.** Multiple parameterizations of the Haugh unit circulate in the
  literature. A commonly reproduced "original Haugh 1937" form with different constants was
  **not verifiable against any readable source** in this review (the 1937 magazine is not
  readable; no open full text stating those constants was found; Europe PMC full-text search
  returned zero open papers containing the commonly quoted 1937 constants). Transcribing
  unverified constants would violate the no-fabrication rule. The verified 7.57/1.7 form
  (EQ-F-010) is implemented instead. Revisit only with a readable primary or authoritative
  secondary source.

### EQ-F-012 — Albumen index (AI)

- **Version:** 1.0.0
- **Class:** deterministically derived index (conventional)
- **Status:** APPROVED FOR IMPLEMENTATION
- **Inputs:** albumen height H_alb [mm] (EQ-M-006), albumen length L_alb [mm] and albumen width
  W_alb [mm] (EQ-M-007)
- **Output:** AI [%]
- **Formula:** `AI = H_alb / ((L_alb + W_alb)/2) × 100`
- **Attribution:** exact statement in `samli-2026` (chukar partridge eggs; digital caliper
  measurement); the same expression is standard practice across the egg-quality literature
  (`smartegg-2026` lists albumen indices among the standard destructive measures).
- **Prerequisites:** albumen poured on a flat level surface, outer thick-albumen boundary
  measured as length (longest) and width (widest perpendicular).
- **Domain:** H_alb > 0, L_alb > 0, W_alb > 0.
- **Limitations:** sensitive to the breakout technique and surface; a flat-vs-rounded albumen
  boundary changes L/W; protocol must be recorded per observation for comparability.
- **Worked example:** H_alb = 8 mm, L_alb = 120 mm, W_alb = 95 mm → AI = 7.44 %.
- **Numerical verification evidence exists?** No.

### EQ-F-013 — Yolk index (YI)

- **Version:** 1.0.0
- **Class:** deterministically derived index (conventional)
- **Status:** APPROVED FOR IMPLEMENTATION
- **Inputs:** yolk height H_yolk [mm] (EQ-M-009), yolk diameter D_yolk [mm] (EQ-M-010)
- **Output:** YI as a dimensionless ratio (primary); percent form = ratio × 100 (display variant
  recorded with the value)
- **Formula:** `YI = H_yolk / D_yolk` (percent convention: `× 100`, as stated in `samli-2026`)
- **Attribution:** stated in `samli-2026` (×100 form); `smartegg-2026` (ratio form, "yolk height
  divided by yolk diameter"); `zhang-2026` uses it for ducks/chickens; `bermudez-2026` reports
  fresh-chicken YI ≈ 0.45 declining in storage.
- **Prerequisites:** yolk unruptured; height at the highest point (`zhang-2026` protocol);
  diameter as the widest spread on the flat surface.
- **Domain:** H_yolk > 0, D_yolk > 0; H_yolk ≤ D_yolk physically (a "taller than wide" yolk is a
  data error — flag).
- **Limitations:** declines as the vitelline membrane weakens and water moves from albumen to
  yolk during storage (`samli-2026`, `bermudez-2026`); both conventions (ratio and %) exist in
  the literature — the convention used is stamped on every value and never silently converted.
- **Worked example:** H_yolk = 17 mm, D_yolk = 42 mm → YI = 0.4048 (= 40.48 %).
- **Numerical verification evidence exists?** No.

### EQ-F-014 — Albumen percentage

- **Version:** 1.0.0
- **Class:** deterministically derived (definitional ratio)
- **Status:** APPROVED FOR IMPLEMENTATION
- **Inputs:** albumen weight [g] (EQ-M-005 or EQ-F-017 by difference), egg weight [g] (EQ-M-001)
- **Output:** [%]
- **Formula:** `albumen % = (albumen weight / egg weight) × 100`
- **Attribution:** stated in `samli-2026`; `hacisalihoglu-2026` (albumen by difference then
  percentages); `zhang-2026` (albumen weight and ratio for ducks/chickens).
- **Domain:** egg weight > 0; sum of component percentages must not exceed 100 (checked in the
  validation layer as a consistency rule with a tolerance for measurement error).
- **Limitations:** ratio moves with both numerator and denominator; a hen-age/strain context is
  needed for interpretation; no universal threshold.
- **Worked example:** albumen 36.0 g, egg 60.0 g → 60.0 %.
- **Numerical verification evidence exists?** No.

### EQ-F-015 — Yolk percentage

- **Version:** 1.0.0
- **Class:** deterministically derived (definitional ratio)
- **Status:** APPROVED FOR IMPLEMENTATION
- **Inputs:** yolk weight [g] (EQ-M-008), egg weight [g]
- **Output:** [%]
- **Formula:** `yolk % = (yolk weight / egg weight) × 100`
- **Attribution:** stated in `samli-2026`, `zhang-2026`, `hacisalihoglu-2026`.
- **Domain:** egg weight > 0.
- **Limitations:** as EQ-F-014.
- **Worked example:** yolk 18.0 g, egg 60.0 g → 30.0 %.
- **Numerical verification evidence exists?** No.

### EQ-F-016 — Yolk-to-albumen ratio

- **Version:** 1.0.0
- **Class:** deterministically derived (definitional ratio)
- **Status:** APPROVED FOR IMPLEMENTATION
- **Inputs:** yolk weight [g], albumen weight [g]
- **Output:** dimensionless ratio (percent convention = ×100, stamped)
- **Formula:** `Y:A = yolk weight / albumen weight`
- **Attribution:** stated (×100 form) in `samli-2026`; used as a hatchability-relevant internal
  attribute in `wangy-2026`.
- **Domain:** albumen weight > 0.
- **Limitations:** both conventions exist; convention stamped per value; no universal threshold.
- **Worked example:** yolk 18.0 g, albumen 36.0 g → 0.500 (= 50.0 %).
- **Numerical verification evidence exists?** No.

### EQ-F-017 — Albumen weight by difference

- **Version:** 1.0.0
- **Class:** deterministically derived (mass balance)
- **Status:** APPROVED FOR IMPLEMENTATION (derived input, always labelled "by difference")
- **Inputs:** egg weight [g], yolk weight [g], shell weight [g] (EQ-M-011, membrane state
  recorded)
- **Output:** albumen weight [g]
- **Formula:** `albumen = egg − yolk − shell` (losses remainder included)
- **Attribution:** protocol stated in `hacisalihoglu-2026` (chicken; albumen obtained by
  subtraction of yolk and shell weights from egg weight).
- **Domain:** egg > yolk + shell (else impossible — reject); negative result rejected.
- **Limitations:** accumulates the measurement errors of three weighings, and absorbs any
  spilled albumen and membrane-mass ambiguity into "albumen". Always labelled `by difference`
  in exports/reports so direct-weighed and by-difference series are never silently pooled.
- **Worked example:** egg 60.0, yolk 18.0, shell 6.0 → albumen 36.0 g.
- **Numerical verification evidence exists?** No.

---

## C. Shell parameters

### EQ-F-020 — Mean shell thickness

- **Version:** 1.0.0
- **Class:** deterministically derived (arithmetic mean of measured values)
- **Status:** APPROVED FOR IMPLEMENTATION
- **Inputs:** shell thickness measured at N ≥ 2 defined locations [mm] (EQ-M-012; standard set:
  blunt end, equator, sharp end — see `MEASUREMENT_PROTOCOLS.md` §S)
- **Output:** mean thickness [mm]
- **Formula:** `t̄ = (Σ t_i) / N`
- **Attribution:** 3-region protocol (sharp, blunt, middle/equatorial) with 0.01 mm digital
  micrometer in `konca-2026`; blunt/equator/sharp avoiding the air-cell area in `zhang-2026`
  (ducks/chickens); air cell, equator and sharp end in `pashaei-2026` (quail); a 5-zone ×
  6-piece (30-measurement) variant in `wang-2021`.
- **Domain:** each t_i > 0; N ≥ 2 recorded; membrane-inclusive vs membrane-free thickness is a
  **protocol choice recorded on the observation** (see limitations).
- **Limitations:** thickness is not strength (`butcher-miles-2012`: "shell thickness is the main
  factor but not the only factor that determines strength; a thick shell is not necessarily a
  strong one"); point sampling misses local variation (hence the `wang-2021` uniformity metric,
  1/CV — optional future derived field); membrane inclusion changes the value materially.
- **Worked example:** 0.32, 0.36, 0.34 mm → t̄ = 0.34 mm.
- **Numerical verification evidence exists?** No.

### EQ-F-021 — Shell percentage

- **Version:** 1.0.0
- **Class:** deterministically derived (definitional ratio)
- **Status:** APPROVED FOR IMPLEMENTATION
- **Inputs:** shell weight [g] (EQ-M-011), egg weight [g]
- **Output:** [%]
- **Formula:** `shell % = (shell weight / egg weight) × 100`
- **Attribution:** stated in `samli-2026`, `konca-2026` ("eggshell ratio"), `zhang-2026`
  (ducks/chickens).
- **Domain:** egg weight > 0; shell ≤ egg (else impossible).
- **Limitations:** depends on the shell-drying and membrane protocol (fresh-rinsed vs dried vs
  membrane-removed give different values — `wang-2021` separates shell membrane weight from
  calcified shell weight); protocol field is mandatory.
- **Worked example:** shell 6.0 g, egg 60.0 g → 10.0 %.
- **Numerical verification evidence exists?** No.

### EQ-F-022 — Shell weight per unit surface area (SWUSA)

- **Version:** 1.0.0
- **Class:** deterministically derived over an empirical estimate (chicken-restricted input)
- **Status:** **RESTRICTED** — computation approved only with an estimate-class surface area; the
  chicken-fitted ESA equation (EQ-F-008) limits cross-species use accordingly.
- **Inputs:** shell weight [g], surface area [cm²] (EQ-F-008 for chicken; EQ-F-003 if the user
  elects the geometric estimate with its own label)
- **Output:** SWUSA [mg/cm²]
- **Formula:** `SWUSA = shell weight [mg] / surface area [cm²]`
- **Attribution:** stated in `konca-2026` (chicken, using the Carter/Hughes ESA); the concept is
  the standard "shell weight per unit area" shell-quality measure.
- **Domain:** surface area > 0.
- **Limitations:** inherits every limitation of the surface-area estimate it divides by — the
  value's class is that of its SA input and is stamped as such; units are commonly mg/cm² and
  must not be confused with mg/mm² (100× error).
- **Worked example:** shell 6000 mg, ESA 71.51 cm² → 83.9 mg/cm².
- **Numerical verification evidence exists?** No.

### EQ-F-023 — Shell (material) density

- **Version:** —
- **Class:** deterministically derived if inputs existed
- **Status:** **DEFERRED.** No published computation formula for shell material density was
  verifiable in the sources read, and its honest inputs (true shell volume excluding membranes,
  cuticle and pores) are not measurable with the product's instruments. A thickness×area
  pseudo-volume is dimensionally an approximation with systematic bias (point-sampled thickness,
  curved-surface area) and would masquerade as material density. `butcher-miles-2012` and
  `wangy-2026` discuss shell density only qualitatively (specific gravity as an *indirect*
  indicator). Revisit only with a verified published method and instrument prerequisites.

### EQ-M-013 note — Breaking strength (measured, no derived formula)

Breaking strength is stored as measured (EQ-M-013) with the unit, instrument, loading
orientation and speed recorded; no derived index is approved. Instrument/protocol variation is
large (Instron quasi-static compression at the equator in N — `konca-2026`; eggshell strength
gauge with blunt-end loading for chicken/duck and horizontal maximum-width loading for goose —
`wang-2021`; DET 6500 low-speed pressing in kgf — `bermudez-2026`); values from different
protocols are not comparable and the protocol field is mandatory. `butcher-miles-2012`: many
factors besides thickness govern strength.

---

## D. Interpretation and classification (species-dependent)

### EQ-X-001 — USDA Haugh-unit grade interpretation

- **Version:** 1.0.0
- **Class:** species-dependent interpretation (regulatory standard)
- **Status:** **RESTRICTED to chicken.**
- **Content:** per `usda-ams-56` (§56.210, "Terms descriptive of the white", read directly): a broken-out egg measured at
  45–60 °F has "firm (AA)" white at HU ≥ 72, "reasonably firm (A)" at HU 60 up to but not
  including 72, and "weak and watery (B)" below 60. §56.200(a): the standards "are applicable
  only to eggs that are the product of the domesticated chicken hen".
- **Rule:** the product computes HU for any species but applies this interpretation **only when
  species = chicken**, as a reference display quoting the standard — never as a certification,
  grade stamp or quality verdict. Circulating subdivisions below B (a "C" band) were **not**
  found in the AMS 56 text read and are not implemented.
- **Limitations:** grade also depends on candled shell/air-cell/yolk factors (§56.201–56.203);
  HU thresholds alone do not determine a grade.
- **Numerical verification evidence exists?** No (threshold logic will be unit-tested).

### EQ-X-002 — USDA consumer weight classes (chicken)

- **Version:** 1.0.0
- **Class:** species-dependent interpretation (regulatory standard)
- **Status:** **RESTRICTED to chicken.**
- **Content:** per `usda-ams-56` §56.218 Table I (read directly): minimum net weight per dozen —
  Jumbo 30 oz, Extra Large 27 oz, Large 24 oz, Medium 21 oz, Small 18 oz, Peewee 15 oz; with
  per-egg minimums (29/26/23/20/17 oz at a per-dozen rate, none for Peewee) and a 3.3 % lot
  tolerance rule.
- **Rule:** displayed as reference for chicken observations only; a per-egg oz/dozen equivalent
  (egg weight [g] × 12 / 28.3495) may be shown with its derivation; the class label is
  explicitly "USDA reference", not a certification, and lot-level rules do not apply to single
  eggs.
- **Numerical verification evidence exists?** No.

---

## 5. Status summary

| Group | APPROVED | RESTRICTED | DEFERRED |
|---|---|---|---|
| External derived (A) | EQ-F-001, 002, 003, 004, 005, 006, 007 | EQ-F-008 (chicken-only ESA) | EQ-F-009 (Narushin models, unread) |
| Internal derived (B) | EQ-F-010, 012, 013, 014, 015, 016, 017 | — | EQ-F-011 (HU 1937 variant, unverified constants) |
| Shell derived (C) | EQ-F-020, 021 | EQ-F-022 (inherits SA restrictions) | EQ-F-023 (shell density, no verified method) |
| Interpretation (D) | — | EQ-X-001, EQ-X-002 (chicken-only USDA) | — |
| Measured fields (A0 + C) | EQ-M-001 … EQ-M-014 (capture approved) | — | — |

**Counts:** formulas — 16 APPROVED, 2 RESTRICTED (EQ-F-008, EQ-F-022), 3 DEFERRED; measured observation fields — 14
APPROVED; interpretation entries — 2 RESTRICTED. No formula in this registry is claimed
scientifically validated for real flocks; numerical verification evidence does not yet exist.
