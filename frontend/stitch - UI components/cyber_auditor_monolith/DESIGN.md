# Design System Strategy: The Cyber-Auditor Intelligence Interface

## 1. Overview & Creative North Star: "The Sovereign Intelligence"
This design system is engineered to move beyond traditional SaaS "dashboards" into the realm of high-stakes institutional infrastructure. The Creative North Star is **The Sovereign Intelligence**—a visual language that feels heavy, permanent, and authoritative, yet possesses the ethereal lightness of advanced AI.

We achieve this by blending **Industrial Claymorphism** (tactile, soft-molded surfaces) with **Cinematic Minimalism**. We reject the "flat web" trend in favor of deep, tonal layering that suggests a physical machine carved from graphite and light. To maintain a premium feel, we utilize intentional asymmetry and massive typographic scales, treating every screen like a high-end editorial spread.

---

## 2. Color Architecture: Deep Matte & Neon Precision
Our palette is rooted in the darkness of deep space, punctuated by the high-frequency energy of neural processing.

- **Primary & Neural Accents:** 
    - `primary (#adc6ff)` and `primary_container (#4b8eff)` serve as the "Electric Blue" core.
    - `tertiary (#dcb8ff)` and `tertiary_container (#b56eff)` provide the "Neural Violet" accents for AI-driven insights.
- **The Matte Foundation:** The background starts at `surface_container_lowest (#0e0e0e)` and scales up to `surface_bright (#3a3939)`.
- **The "No-Line" Rule:** 1px solid borders for sectioning are strictly prohibited. Boundaries must be defined solely through background color shifts or tonal transitions. To separate a sidebar from a main view, use a transition from `surface` to `surface_container_low`. 
- **The Glass & Gradient Rule:** Floating navigation and critical overlays must use Glassmorphism. Use `surface` at 60% opacity with a `24px` backdrop blur. For primary CTAs, apply a subtle linear gradient from `primary` to `primary_container` to give the button "soul" and weight.

---

## 3. Typography: Editorial Authority
We utilize a high-contrast pairing of **Manrope** for display and **Inter** for utility, emphasizing massive scale and extreme whitespace.

- **Display & Headline (Manrope):** Use `display-lg (3.5rem)` for hero metrics and system statuses. These should feel like cinematic titles—bold, spaced with `tight` letter-spacing, and demanding attention.
- **Body & Utility (Inter):** Use `body-md (0.875rem)` for data density. The contrast between a `display-lg` headline and `body-md` metadata creates a sophisticated, hierarchical "editorial" look.
- **Whitespace Discipline:** Typography must breathe. Never crowd a headline. A `display-md` title should have at least `spacing-16 (5.5rem)` of top margin to signal institutional importance.

---

## 4. Elevation & Depth: The Layering Principle
We do not use drop shadows to indicate height; we use **Tonal Layering** and **Claymorphic Volume**.

- **Claymorphic Surfaces:** To achieve the "soft elevated" look, containers use `rounded-xl (3rem)` or `rounded-lg (2rem)`. Apply a subtle inner shadow (1px, top-left, white at 5% opacity) and a soft outer elevation using `surface_container_high` against a `surface` background.
- **Ambient Shadows:** For floating modals, use a "Tinted Glow" rather than a grey shadow. Use the `on_surface` color at 4% opacity with a `64px` blur.
- **The "Ghost Border" Fallback:** If a containment line is legally or functionally required, use `outline_variant` at 15% opacity. It should be felt, not seen.
- **Nesting:** Always follow a logical "sink or lift" pattern.
    - Background: `surface`
    - Section: `surface_container_low`
    - Card: `surface_container_high` (with `rounded-lg`)

---

## 5. Components: Industrial Primitives

### Buttons
- **Primary:** Claymorphic pill shape (`rounded-full`). Background: Gradient of `primary` to `primary_container`. Text: `on_primary_fixed`. 
- **Tertiary (Ghost):** No background or border. Use `primary` text. On hover, a subtle `surface_variant` background emerges at 20% opacity.

### Navigation (The Frosted Bar)
- **Style:** Glassmorphism overlay. Background: `surface` at 70% opacity. 
- **Divider:** Use a single `px` line of `outline_variant` at 10% opacity only at the very bottom edge to separate from the scroll content.

### Input Fields
- **Style:** "Sunken" fields. Use `surface_container_lowest` with a `28px` border radius. 
- **Focus:** Transition the "Ghost Border" from 10% to 40% opacity and add a subtle `Neural Violet` (tertiary) outer glow.

### Cards & Intelligence Modules
- **Rule:** Forbid divider lines.
- **Structure:** Use `spacing-6 (2rem)` internal padding. Separate header from body using a `surface_variant` background shift for the header area only, or simply use vertical whitespace.
- **Audit Chips:** Small, high-contrast pills using `secondary_container` for inactive audits and `tertiary_container` for "AI-Active" states.

---

## 6. Do's and Don'ts

### Do:
- **Use Asymmetry:** Place a massive `display-lg` headline on the left with a small `label-md` description offset to the far right.
- **Embrace "Space Black":** Allow large areas of the screen to remain empty (`surface_container_lowest`). This conveys the "Cyber-Auditor" brand's seriousness.
- **Soft Corners:** Ensure all interactive elements use at least `rounded-md` (1.5rem). Hard corners feel "legacy"; soft corners feel "next-generation."

### Don't:
- **Don't use 100% White:** Never use `#FFFFFF`. Use `on_surface (#e5e2e1)` to maintain the matte, cinematic feel.
- **Don't use Standard Grids:** Avoid the "3-column card row" look. Vary card widths (e.g., 60% / 40%) to create a bespoke, custom-engineered layout.
- **Don't Over-Animate:** Transitions should be "Heavy." Use longer durations (400ms+) with "Cubic Bezier (0.16, 1, 0.3, 1)" to mimic the movement of heavy, precision machinery.

---

## 7. Signature Component: The "Intelligence Pulse"
For this design system, we introduce the **Intelligence Pulse**. Any card performing an active cyber-audit should feature a 2px-thick, `tertiary` (Neural Violet) "breathing" outer glow. This subtle animation signals the "AI" at work without cluttering the UI with loading spinners.