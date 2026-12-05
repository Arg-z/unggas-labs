# Design system

## Principles

Quiet, technical, readable. The calculator is the interface; decoration never competes with the
formula, the inputs or the validation message. No stock photography, no glassmorphism, no gradient
text, no fake dashboard screenshots.

## Tokens

Defined once in `src/app/globals.css` and exposed to Tailwind through `@theme inline`.

| Token | Light | Dark | Use |
|-------|-------|------|-----|
| `--background` | `#f7faf8` | `#08110f` | page |
| `--surface` | `#ffffff` | `#0e1a17` | cards |
| `--surface-2` | `#eef4f1` | `#14231f` | secondary fill |
| `--foreground` | `#0d1f1b` | `#e8f1ed` | text |
| `--muted` | `#566a64` | `#9ab0a8` | secondary text |
| `--line` | `#dbe6e1` | `#22352f` | borders |
| `--accent` | `#0d5c50` | `#63d3b9` | actions |
| `--focus` | `#12796a` | `#63d3b9` | focus ring |

Accent is a deep poultry-green in light mode and a mint in dark mode, chosen for contrast on both
surfaces rather than for novelty.

## Type

System sans stack for UI (`ui-sans-serif`, Segoe UI on Windows). Monospace for numbers and slugs.
Scale: 12, 14, 16, 18, 24, 30, 36, 48 px. Headings use tight tracking; body uses relaxed leading.

## Components

`src/components/ui.tsx` holds `Button`, `Card`, `Badge`, `Field`, `Input`, `Select`, `PageHeader`.
Variants are explicit strings, not a runtime variant library. Every control has a visible focus
state and a label; results use `aria-live="polite"`.

## Layout

`max-w-6xl` for directory and calculator pages, `max-w-3xl/4xl` for prose. Calculator pages use a
two-column form/result layout above 1024px and stack below. No horizontal scroll at 320px.

## Motion

Color transitions only, 150ms. `prefers-reduced-motion` disables smooth scrolling. No entrance
animations, parallax or scroll effects.
