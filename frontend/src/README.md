# Frontend Source Structure

`src/` holds the Next.js application code.

- `app/`: route files and page-level UI.
- `components/`: reusable shell, charts, markdown, and shared visual blocks.
- `contexts/`: global React context providers such as auth state.
- `lib/`: API client, auth helpers, route helpers, and other shared utilities.

Use `app/` for route-specific composition and `components/` for reusable pieces.
