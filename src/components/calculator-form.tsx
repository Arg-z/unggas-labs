"use client";

import { useEffect, useMemo, useState } from "react";
import { Copy, RotateCcw, Star } from "lucide-react";
import { CALCULATOR_BY_SLUG } from "@/lib/calculations";
import { evaluate, formatNumber } from "@/lib/calculations/engine";
import type { Locale } from "@/lib/i18n";
import { t } from "@/lib/i18n";
import { Badge, Button, Card, Field, Input, Select, buttonClass } from "@/components/ui";

const FAVORITES_KEY = "ul-favorites";
const HISTORY_KEY = "ul-history";

function readList(key: string): string[] {
  try {
    const raw = localStorage.getItem(key);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
}

export function CalculatorForm({ id, locale }: { id: string; locale: Locale }) {
  const calculator = CALCULATOR_BY_SLUG[id];
  const [values, setValues] = useState<Record<string, string>>({});
  const [units, setUnits] = useState<Record<string, string>>({});
  const [copied, setCopied] = useState(false);
  const [favorite, setFavorite] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- syncing from localStorage after mount
    setFavorite(readList(FAVORITES_KEY).includes(id));
  }, [id]);

  const outcome = useMemo(() => evaluate(calculator, values, units), [calculator, values, units]);
  const isBlank = Object.values(values).every((value) => value.trim() === "");

  useEffect(() => {
    if (!outcome.ok) return;
    const timer = window.setTimeout(() => {
      const next = [id, ...readList(HISTORY_KEY).filter((slug) => slug !== id)].slice(0, 8);
      try {
        localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
      } catch {
        /* storage may be blocked */
      }
    }, 900);
    return () => window.clearTimeout(timer);
  }, [id, outcome]);

  function errorFor(inputId: string): string | undefined {
    if (outcome.ok) return undefined;
    return outcome.errors.find((error) => error.inputId === inputId)?.message;
  }

  function loadExample() {
    const next: Record<string, string> = {};
    for (const [key, value] of Object.entries(calculator.example.inputs)) {
      next[key] = String(value);
    }
    setValues(next);
  }

  function toggleFavorite() {
    const current = readList(FAVORITES_KEY);
    const next = current.includes(id) ? current.filter((slug) => slug !== id) : [id, ...current];
    try {
      localStorage.setItem(FAVORITES_KEY, JSON.stringify(next));
      setFavorite(next.includes(id));
    } catch {
      /* storage may be blocked */
    }
  }

  async function copyResult() {
    if (!outcome.ok) return;
    const lines = calculator.outputs.map(
      (field) =>
        `${field.label[locale]}: ${formatNumber(outcome.values[field.id] ?? 0, field.precision)} ${field.unit}`,
    );
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1.15fr_0.85fr]">
      <Card className="p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">{t(locale, "inputs")}</h2>
          <Button variant="ghost" size="sm" onClick={loadExample}>
            {t(locale, "exampleValues")}
          </Button>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {calculator.inputs.map((input) => {
            const error = errorFor(input.id);
            return (
              <Field key={input.id} label={input.label[locale]} htmlFor={`input-${input.id}`} hint={error}>
                <div className="flex gap-2">
                  <Input
                    id={`input-${input.id}`}
                    inputMode="decimal"
                    value={values[input.id] ?? ""}
                    onChange={(event) =>
                      setValues((current) => ({ ...current, [input.id]: event.target.value }))
                    }
                    aria-invalid={Boolean(error)}
                    aria-describedby={error ? `error-${input.id}` : undefined}
                  />
                  {input.units.length > 1 ? (
                    <Select
                      aria-label={`${input.label[locale]} unit`}
                      value={units[input.id] ?? input.defaultUnit}
                      onChange={(event) =>
                        setUnits((current) => ({ ...current, [input.id]: event.target.value }))
                      }
                      className="w-20 shrink-0"
                    >
                      {input.units.map((unit) => (
                        <option key={unit} value={unit}>
                          {unit}
                        </option>
                      ))}
                    </Select>
                  ) : (
                    <span className="grid w-14 shrink-0 place-items-center rounded-md border border-line bg-surface-2 text-xs text-muted">
                      {input.units[0]}
                    </span>
                  )}
                </div>
                {error ? (
                  <p id={`error-${input.id}`} className="text-xs text-red-600 dark:text-red-400">
                    {error}
                  </p>
                ) : null}
              </Field>
            );
          })}
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-line pt-4">
          <Button variant="outline" size="sm" onClick={() => setValues({})}>
            <RotateCcw className="h-3.5 w-3.5" aria-hidden /> {t(locale, "reset")}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={toggleFavorite}
            aria-pressed={favorite}
            className={favorite ? "text-accent" : undefined}
          >
            <Star className={favorite ? "h-3.5 w-3.5 fill-current" : "h-3.5 w-3.5"} aria-hidden />
            {favorite ? t(locale, "unfavorite") : t(locale, "favorite")}
          </Button>
        </div>
      </Card>

      <div className="space-y-4">
        <Card className="p-5" aria-live="polite">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">{t(locale, "results")}</h2>
            <Button variant="outline" size="sm" onClick={copyResult} disabled={!outcome.ok}>
              <Copy className="h-3.5 w-3.5" aria-hidden /> {copied ? t(locale, "copied") : t(locale, "copy")}
            </Button>
          </div>

          {isBlank ? (
            <p className="mt-4 text-sm text-muted">{t(locale, "emptyResult")}</p>
          ) : outcome.ok ? (
            <dl className="mt-4 space-y-4">
              {calculator.outputs.map((field) => (
                <div key={field.id}>
                  <dt className="text-xs text-muted">{field.label[locale]}</dt>
                  <dd className="mt-1 font-mono text-2xl font-semibold tracking-tight text-foreground">
                    {formatNumber(outcome.values[field.id] ?? 0, field.precision)}{" "}
                    <span className="text-sm font-normal text-muted">{field.unit}</span>
                  </dd>
                </div>
              ))}
            </dl>
          ) : (
            <ul className="mt-4 space-y-1.5 text-sm text-red-600 dark:text-red-400">
              {outcome.errors.map((error) => (
                <li key={`${error.code}-${error.inputId ?? error.message}`}>{error.message}</li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="p-5">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">
            {t(locale, "calculationTrace")}
          </h2>
          <dl className="mt-3 space-y-2 text-sm">
            {calculator.inputs.map((input) => (
              <div key={input.id} className="flex items-baseline justify-between gap-3">
                <dt className="text-muted">{input.label[locale]}</dt>
                <dd className="font-mono text-foreground">
                  {values[input.id]?.trim() ? values[input.id] : "—"}{" "}
                  <span className="text-xs text-muted">{units[input.id] ?? input.defaultUnit}</span>
                </dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 border-t border-line pt-3 text-xs text-muted">
            <Badge tone="neutral">{calculator.methodVersion}</Badge>{" "}
            <span className={buttonClass("ghost", "sm", "pointer-events-none px-0")}>
              {calculator.formulaClass}
            </span>
          </p>
        </Card>
      </div>
    </div>
  );
}
