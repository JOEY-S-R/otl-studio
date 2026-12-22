# OTL Studio — Stage 2

The standalone editor lives in `editor/`. Keep source on the editor branch. Publish only the contents of editor/dist under editor/ on main. Preserve Riverside at the root.

Use Node 22.12+ or 24. From `editor/`, run `npm ci`, then `npm run dev`. Run `npm run build` for type checking and a static bundle with relative URLs in `dist/`. Use `npm run preview` to check the build. Serve over HTTPS or localhost for UUID creation.

- `src/project.ts` defines the document, factories and pure frame evaluator. IDs are assigned on creation and duplication. Evaluation never generates IDs or reads wall time.
- `main.tsx` owns the in-memory document and ephemeral selection, playhead and tool. Updates replace layers by ID. `Panels.tsx` contains the layer list, inspector and timeline.
- `Canvas.tsx` converts pointer coordinates to project pixels. Pan and zoom affect only the view. `geometry.ts` computes rotated resizing relative to the original pointer-down bounds.
- `Artwork.tsx` draws evaluated layers. A future renderer can use Artwork without interactive hit areas or the separate Selection overlay. Keep GSAP adapters outside the document and drive evaluation by integer frame.

## Smoke test

At 1366 × 1024, choose Solar System → New blank project. Draw all three shapes. Edit rotation and resize a corner, checking the opposite corner stays fixed. Rename, hide, lock, duplicate and delete layers. Pan, zoom and fit. Scrub halfway to 00:00:05:00 and step to the last frame at 00:00:09:29. Reload to verify local recovery and a fresh undo stack.

## Stage 2

- `studio.ts` manages immutable project snapshots per open session. Input focus groups continuous edits. Canvas drafts commit only on release. Selection and navigation are independent.
- `gestures.ts` tracks canvas pointers, suppresses touch during pen use and cancels drafts on multi-touch. Short stationary two- and three-finger taps traverse history.
- `storage.ts` commits changed documents and the active ID together in IndexedDB. Recovery reads validated documents before mounting the editor. `format.ts` handles file validation and download. `Projects.tsx` controls the project menu.
