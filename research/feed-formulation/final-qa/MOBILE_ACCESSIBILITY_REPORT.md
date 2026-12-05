# Mobile and Accessibility Report

- Viewports tested in Chromium: 320×568, 360×800, 390×844, 430×932, 768×1024, 1024×768, 1280×800, 1920×1080 across `/`, `/calculators`, ingredients, workspace and price history: 8/8 tests PASS (40 page checks), no page-level horizontal overflow.
- 320/390 workspace smoke also PASS in Chromium, Firefox and WebKit.
- 768px desktop-nav overflow was found and corrected by moving the desktop breakpoint to `lg`.
- 320px select/field overflow was corrected with full-width selects and `min-w-0`.
- Accessible native `<dialog>` confirmations are implemented for destructive actions; keyboard/focus behavior is provided by the platform.
- NOT_RUN: manual screen-reader audit, WCAG 2.2 AA review, contrast measurement, real iPhone/Android devices, reduced-motion checks, full dark-mode/i18n matrix, Lighthouse accessibility.
