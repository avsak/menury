# Repository Guidelines

## Project Structure

Menury is a Russian-language, offline-first meal planner built with React, TypeScript, and Vite. Start at `src/main.tsx` for app initialization and `src/App.tsx` for screen composition.

- Keep screens in `src/screens/` and reusable components in `src/ui/`.
- Put meal selection, statistics, backup parsing, and migration rules in `src/domain/`. Keep Dexie access to IndexedDB in `src/db.ts`.
- Define shared design values in `src/styles/tokens.css` and layout rules in `src/styles/app.css`. Dish illustrations live in `src/assets/art/` and PWA icons in `public/`.

## Local Development

Use Node.js 22 to match GitHub Actions. Run commands from the repository root.

| Command | Purpose |
| --- | --- |
| `npm ci` | Install dependencies from the lockfile. |
| `npm run dev` | Start Vite at `http://localhost:5173/menury/` by default. |
| `npm run typecheck` | Check strict TypeScript without emitting files. |
| `npm test` | Run Vitest once. |
| `npm run test:visual` | Check mobile layouts and capture screenshots with Playwright. |
| `npm run build` | Type-check and build the PWA into `dist/`. |
| `npm run preview` | Serve the production build locally. |

## Coding Style

Use two-space indentation, single quotes, semicolons, and `import type` for type-only imports. Use PascalCase for React components and their files (`DishForm.tsx`) and camelCase for functions and utility modules (`noteList.ts`). Keep user-facing text in Russian. No dedicated formatter or linter is configured.

## Testing

Place `*.test.ts` beside the module under test. Run a focused suite with `npm test -- src/domain/backup.test.ts`. Use `fake-indexeddb` for database tests. No coverage threshold is configured. Playwright visual checks use fictional data in isolated browser contexts. Install engines with `npx playwright install chromium webkit` and open the HTML report with `npm run test:visual:report`. For changes to history imports, test both merge and replacement behavior for entries sharing a date and category but having distinct stable identifiers.

## Commits and Pull Requests

Follow the short Russian summaries in Git history, such as “Журнал решений и экран статистики”. In pull requests, describe the user-visible change, link related issues, and include screenshots for UI changes. Report test and build results. Pushes to `main` trigger both checks before deployment to GitHub Pages.
