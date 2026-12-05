export interface Reference {
  id: string;
  authors: string;
  year: number;
  title: string;
  source: string;
  type: "organisation" | "journal" | "book" | "standard" | "extension";
  url?: string;
  note?: string;
}

export const REFERENCES: Reference[] = [
  {
    id: "fao-2013",
    authors: "Food and Agriculture Organization of the United Nations",
    year: 2013,
    title: "Poultry Development Review",
    source: "FAO Animal Production and Health, Rome",
    type: "organisation",
    url: "https://www.fao.org/3/i3531e/i3531e.pdf",
  },
  {
    id: "nrc-1994",
    authors: "National Research Council",
    year: 1994,
    title: "Nutrient Requirements of Poultry",
    source: "9th revised edition. National Academy Press, Washington DC",
    type: "book",
  },
  {
    id: "ross-308-2022",
    authors: "Aviagen",
    year: 2022,
    title: "Ross 308 Broiler: Performance Objectives",
    source: "Aviagen Group technical publication",
    type: "standard",
    url: "https://en.aviagen.com/brands/ross/products/ross-308",
  },
  {
    id: "cobb-500-2022",
    authors: "Cobb-Vantress",
    year: 2022,
    title: "Cobb500 Broiler Performance and Nutrition Supplement",
    source: "Cobb-Vantress technical publication",
    type: "standard",
    url: "https://www.cobbgenetics.com/products/cobb500",
  },
  {
    id: "hy-line-brown-2023",
    authors: "Hy-Line International",
    year: 2023,
    title: "Hy-Line Brown Commercial Management Guide",
    source: "Hy-Line International technical publication",
    type: "standard",
    url: "https://www.hyline.com",
  },
  {
    id: "lohmann-brown-2021",
    authors: "Lohmann Tierzucht",
    year: 2021,
    title: "Lohmann Brown-Classic Management Guide",
    source: "Lohmann Tierzucht GmbH technical publication",
    type: "standard",
    url: "https://www.lohmann-tierzucht.com",
  },
  {
    id: "aviagen-broiler-handbook-2018",
    authors: "Aviagen",
    year: 2018,
    title: "Broiler Management Handbook",
    source: "Aviagen Group technical publication",
    type: "standard",
  },
  {
    id: "ec-2007-43",
    authors: "Council of the European Union",
    year: 2007,
    title: "Council Directive 2007/43/EC laying down minimum rules for the protection of chickens kept for meat production",
    source: "Official Journal of the European Union L 182",
    type: "standard",
    url: "https://eur-lex.europa.eu/eli/dir/2007/43/oj",
  },
  {
    id: "leeson-summers-2005",
    authors: "Leeson, S. and Summers, J.D.",
    year: 2005,
    title: "Commercial Poultry Nutrition",
    source: "3rd edition. Nottingham University Press",
    type: "book",
  },
  {
    id: "north-bell-1990",
    authors: "North, M.O. and Bell, D.D.",
    year: 1990,
    title: "Commercial Chicken Production Manual",
    source: "4th edition. Van Nostrand Reinhold, New York",
    type: "book",
  },
  {
    id: "butcher-miles-2012",
    authors: "Butcher, G.D. and Miles, R.D.",
    year: 2012,
    title: "Concepts of Eggshell Quality",
    source: "University of Florida IFAS Extension, VM-013",
    type: "extension",
  },
  {
    id: "wilson-1991",
    authors: "Wilson, H.R.",
    year: 1991,
    title: "Interrelationships of egg size, chick size, posthatching growth and hatchability",
    source: "World's Poultry Science Journal 47(1):5-20",
    type: "journal",
    url: "https://doi.org/10.1079/WPS19910002",
  },
  {
    id: "kingori-2011",
    authors: "Kingori, A.M.",
    year: 2011,
    title: "Review of the factors that influence egg fertility and hatchability in poultry",
    source: "International Journal of Poultry Science 10(6):483-492",
    type: "journal",
    url: "https://doi.org/10.3923/ijps.2011.483.492",
  },
  {
    id: "tona-2001",
    authors: "Tona, K., Bamelis, F., Coucke, P., Bruggeman, V. and Decuypere, E.",
    year: 2001,
    title: "Effects of egg storage time on spread of hatch, chick quality, and chick juvenile growth",
    source: "Poultry Science 80(6):736-741",
    type: "journal",
    url: "https://doi.org/10.1093/ps/80.6.736",
  },
  {
    id: "cigr-2002",
    authors: "CIGR Working Group on Climatization of Animal Houses",
    year: 2002,
    title: "Climatization of Animal Houses: 4th Report",
    source: "International Commission of Agricultural and Biosystems Engineering",
    type: "standard",
  },
];

export const REFERENCE_BY_ID: Record<string, Reference> = Object.fromEntries(
  REFERENCES.map((reference) => [reference.id, reference]),
);
