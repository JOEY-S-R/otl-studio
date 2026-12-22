# .otl.json v1

The TypeScript contract lives in `editor/src/project.ts`. Stage 1 uses this JSON-compatible structure in memory. Example document:

```json
{
  "version": 1, "name": "Lesson", "width": 3840, "height": 2160,
  "fps": 30, "frames": 300, "background": "#FFF9E6",
  "layers": [{
    "id": "d53331e6-156f-4f20-9b26-c5a02ac0c020",
    "name": "Ball", "visible": true, "locked": false,
    "geometry": {"kind": "ellipse", "width": 400, "height": 400, "rising": false},
    "transform": {"x": 400, "y": 260, "rotation": 0},
    "style": {"fill": "#54C8C1", "stroke": "#222222", "strokeWidth": 16, "opacity": 1}
  }],
  "animation": {"tracks": []}
}
```

- Layers paint back to front. Each layer owns one object. Keep unique IDs stable through edits. Names may repeat. Locking affects editing only.
- Coordinates are pixels from top left, positive down and right. Rotate clockwise in degrees around the unrotated bounds' centre. Rectangle and ellipse dimensions are positive. Lines can have a zero dimension and run from top left to bottom right, or bottom left to top right when rising.
- Use six-digit hex colours, or `none` for absent fill. Opacity ranges from 0 to 1. Stroke width is nonnegative in project pixels. Caps and joins are round.
- Frames start at zero and end at frames − 1. Tracks reserve targetId, property and keys containing frame and value. Leave tracks empty in v1. Editor selection, view and playhead stay outside JSON.
- Before enabling external or AI imports, validate versions, limits, finite numbers, enums, IDs and references. Reject unsupported content and migrate older versions explicitly.
