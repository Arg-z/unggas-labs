# Mobile-First Implementation Report — Product 002

## Implemented source changes

### Form controls and touch targets (`src/components/ui.tsx`)
- Inputs and selects use `text-base` below `sm` (16px, prevents iOS focus zoom) and `text-sm` from `sm` upward.
- Number inputs default to `inputMode="decimal"`.
- Default buttons use `min-h-11` (44px); small buttons `min-h-9`.
- Selects use `h-11` on small screens.

### Formulation workspace (`src/features/feed-formulation/workspace.tsx`)
- Action row now wraps; the primary run button is full-width below `sm`.
- Ingredient and constraint checkboxes are 20px controls inside 44×44px labels.
- Scientific tables keep local horizontal scrolling; the identifying first column is sticky (`left-0`, surface background).
- Header cells use `scope="col"`.
- Scientific-validation warning uses dark-mode variants (`dark:bg-amber-500/10`, `dark:text-amber-300`).
- In-flight optimization is cancelled when the input changes.

### Ingredient directory
- Filter/search controls use a responsive two/four-column grid; no fixed-width select.
- Profile definition select is `w-full sm:w-72` instead of a fixed 288px.
- Tables retain local scrolling; actions wrap.

## Responsive coverage by construction
Fluid layouts target 320/360/390/430/768/1024/1280/1920px through wrapping, `min-w-0`-safe flex rows and local table scroll. No device-specific breakpoints were added.

## Deferred to Final QA
- Real-device and viewport verification (emulation is not a device claim).
- Accessible modal dialogs with focus trap/restore (native `confirm`/`prompt` remain).
- Responsive price-trend chart sizing and label readability.
- Mobile navigation menu and `aria-current` refinement.
- Virtual-keyboard and safe-area checks on physical devices.
- Chart textual alternatives.
