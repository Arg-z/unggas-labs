import { t, type Locale, type MessageKey } from "@/lib/i18n";
import {
  MEASUREMENT_FIELDS,
  type MeasurementFieldKey,
  type ObservationType,
  type SpeciesId,
} from "@/lib/egg-quality/schema";
import type { RegistryDerivationClass } from "@/lib/egg-quality/registry";
import { DENSITY_METHODS, STRENGTH_ORIENTATIONS } from "@/lib/egg-quality/schema";
import { EGG_UNITS, dimensionOf, type EggUnit } from "@/lib/egg-quality/units";

/**
 * Presentation helpers for the Egg Quality Laboratory workspace.
 *
 * Labels are message keys, never literals, so a new field cannot appear in one
 * locale only. Units and formula symbols are language neutral and are shown as
 * the data layer stores them; only typographic forms (cm3 to cm cubed) change.
 */

export function translate(locale: Locale) {
  return (key: MessageKey): string => t(locale, key);
}

const NUMBER_FORMAT = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
const PRECISE_FORMAT = new Intl.NumberFormat("en-US", { maximumFractionDigits: 4 });

/** Numbers keep en-US grouping across locales so a value is comparable between them. */
export function formatNumber(value: number | null | undefined, precise = false): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "";
  return (precise ? PRECISE_FORMAT : NUMBER_FORMAT).format(value);
}

const UNIT_DISPLAY: Readonly<Record<string, string>> = {
  cm3: "cm\u00B3",
  mm3: "mm\u00B3",
  cm2: "cm\u00B2",
  mm2: "mm\u00B2",
  "g/cm3": "g/cm\u00B3",
  degC: "\u00B0C",
};

export function formatUnit(unit: string | null | undefined): string {
  if (!unit) return "";
  return UNIT_DISPLAY[unit] ?? unit;
}

export function formatValueWithUnit(value: number | null, unit: string | null): string {
  if (value === null || !Number.isFinite(value)) return "";
  return unit ? `${formatNumber(value)} ${formatUnit(unit)}` : formatNumber(value);
}

/** ISO date without the time, for tables where the day is what identifies a record. */
export function formatDate(iso: string): string {
  return iso.slice(0, 10);
}

export function formatTimestamp(iso: string): string {
  return `${iso.slice(0, 10)} ${iso.slice(11, 16)}Z`;
}

export function newId(prefix: string): string {
  const unique =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : Math.random().toString(36).slice(2);
  return `${prefix}-${unique}`;
}

/** Injected clock for the views; the compute layer never reads a clock itself (A16). */
export function nowIso(): string {
  return new Date().toISOString();
}

const FIELD_LABEL_KEYS: Readonly<Record<MeasurementFieldKey, MessageKey>> = {
  eggWeight: "eqFieldEggWeight",
  eggLength: "eqFieldEggLength",
  eggWidth: "eqFieldEggWidth",
  eggVolume: "eqFieldEggVolume",
  albumenWeight: "eqFieldAlbumenWeight",
  albumenHeight: "eqFieldAlbumenHeight",
  albumenLength: "eqFieldAlbumenLength",
  albumenWidth: "eqFieldAlbumenWidth",
  yolkWeight: "eqFieldYolkWeight",
  yolkHeight: "eqFieldYolkHeight",
  yolkDiameter: "eqFieldYolkDiameter",
  shellWeight: "eqFieldShellWeight",
  shellThickness: "eqFieldShellThickness",
  breakingStrength: "eqFieldBreakingStrength",
  airCellDepth: "eqFieldAirCellDepth",
  submergedWeight: "eqFieldSubmergedWeight",
  waterTemperatureC: "eqFieldWaterTemperature",
};

export function fieldLabelKey(field: MeasurementFieldKey): MessageKey {
  return FIELD_LABEL_KEYS[field];
}

export function fieldLabel(locale: Locale, field: MeasurementFieldKey): string {
  return t(locale, FIELD_LABEL_KEYS[field]);
}

/** Units the schema accepts for a field: same dimension, never a silent conversion. */
export function unitsForField(field: MeasurementFieldKey): readonly EggUnit[] {
  const dimension = MEASUREMENT_FIELDS[field].dimension;
  return EGG_UNITS.filter((unit) => dimensionOf(unit) === dimension);
}

export function canonicalUnitOf(field: MeasurementFieldKey): string {
  return MEASUREMENT_FIELDS[field].canonicalUnit;
}

const SPECIES_LABEL_KEYS: Readonly<Record<SpeciesId, MessageKey>> = {
  chicken: "eqSpeciesChicken",
  quail: "eqSpeciesQuail",
  duck: "eqSpeciesDuck",
  goose: "eqSpeciesGoose",
  other: "eqSpeciesOther",
};

export function speciesLabel(locale: Locale, species: SpeciesId): string {
  return t(locale, SPECIES_LABEL_KEYS[species]);
}

const OBSERVATION_TYPE_KEYS: Readonly<Record<ObservationType, MessageKey>> = {
  individual: "eqIndividual",
  aggregate: "eqAggregate",
  synthetic: "eqSynthetic",
};

const OBSERVATION_HINT_KEYS: Readonly<Record<ObservationType, MessageKey>> = {
  individual: "eqIndividualHint",
  aggregate: "eqAggregateHint",
  synthetic: "eqSyntheticHint",
};

export function observationTypeLabel(locale: Locale, type: ObservationType): string {
  return t(locale, OBSERVATION_TYPE_KEYS[type]);
}

export function observationTypeHint(locale: Locale, type: ObservationType): string {
  return t(locale, OBSERVATION_HINT_KEYS[type]);
}

const DERIVATION_KEYS: Readonly<Record<RegistryDerivationClass, MessageKey>> = {
  measured: "eqDerivationMeasured",
  "deterministically-derived": "eqDerivationDerived",
  "empirical-estimate": "eqDerivationEmpirical",
  "species-dependent-interpretation": "eqDerivationInterpretation",
  "experimental-classification": "eqDerivationClassification",
};

export function derivationLabel(locale: Locale, derivationClass: RegistryDerivationClass): string {
  return t(locale, DERIVATION_KEYS[derivationClass]);
}

const EXPERIMENTAL_UNIT_KEYS = {
  bird: "eqUnitBird",
  cage: "eqUnitCage",
  flock: "eqUnitFlock",
  egg: "eqUnitEgg",
} as const satisfies Record<string, MessageKey>;

export function experimentalUnitLabel(locale: Locale, unit: string): string {
  const key = (EXPERIMENTAL_UNIT_KEYS as Record<string, MessageKey | undefined>)[unit];
  return key ? t(locale, key) : unit;
}

export function densityMethodLabel(locale: Locale, method: string): string {
  if (method === "displacement") return t(locale, "eqDensityDisplacement");
  if (method === "saline-flotation") return t(locale, "eqDensitySalineFlotation");
  if (method === "archimedes") return t(locale, "eqDensityArchimedes");
  return t(locale, "eqUnspecified");
}

export function strengthOrientationLabel(locale: Locale, orientation: string): string {
  if (orientation === "vertical-blunt-end-loaded") return t(locale, "eqOrientationVertical");
  if (orientation === "horizontal-equator") return t(locale, "eqOrientationEquator");
  if (orientation === "horizontal-platform") return t(locale, "eqOrientationPlatform");
  return t(locale, "eqUnspecified");
}

export const DENSITY_METHOD_ORDER = DENSITY_METHODS;
export const STRENGTH_ORIENTATION_ORDER = STRENGTH_ORIENTATIONS;
