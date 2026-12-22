# OTL Studio .otl.json v2

Generate a single UTF-8 JSON object without Markdown. Give every object and group a globally unique, stable ID. Keep tracks empty. Use solid colours and SVG path commands only. Do not include SVG markup, scripts or external references.

Stage 3 reads v1 unchanged. V1 accepts rectangle, ellipse and line with only the required fields of the schema below, version 1 and no children. Editing the layer tree upgrades a document to v2. Both versions use the same timing and pixel units.

## Example project

```json
{
  "version": 2,
  "name": "Orbit study",
  "width": 3840,
  "height": 2160,
  "fps": 30,
  "frames": 300,
  "background": "#FFF9E6",
  "layers": [
    {
      "id": "orbit",
      "name": "Orbit",
      "visible": true,
      "locked": false,
      "geometry": {"kind": "group", "width": 1600, "height": 800, "rising": false, "box": [0, 0, 800, 400]},
      "transform": {"x": 1120, "y": 680, "rotation": -12, "anchor": {"x": 0.5, "y": 0.5}},
      "style": {"fill": "none", "stroke": "#222222", "strokeWidth": 0, "opacity": 1},
      "children": [
        {
          "id": "ring",
          "name": "Compound ring",
          "visible": true,
          "locked": false,
          "geometry": {
            "kind": "path",
            "width": 800,
            "height": 400,
            "rising": false,
            "box": [0, 0, 800, 400],
            "d": "M0 200 C0 -66.6667 800 -66.6667 800 200 C800 466.6667 0 466.6667 0 200 Z M80 200 C80 0 720 0 720 200 C720 400 80 400 80 200 Z"
          },
          "transform": {"x": 0, "y": 0, "rotation": 0},
          "style": {"fill": "#54C8C1", "fillRule": "evenodd", "stroke": "#222222", "strokeWidth": 5, "opacity": 1}
        },
        {
          "id": "moon",
          "name": "Moon",
          "visible": true,
          "locked": false,
          "geometry": {"kind": "ellipse", "width": 120, "height": 120, "rising": false},
          "transform": {"x": 600, "y": 25, "rotation": 0},
          "style": {"fill": "#FFB52E", "stroke": "#222222", "strokeWidth": 6, "opacity": 1}
        }
      ]
    }
  ],
  "animation": {"tracks": []}
}
```

## Validation

Use this JSON Schema (draft 2020-12) and the application constraints enforced in `editor/src/format.ts`.

- Limit files to 4 MiB including the two-space formatted v2 export. Use at most 1,000 layers total, including groups, and at most 32 ancestors per layer.
- IDs are unique across the entire tree. Names can repeat. Name lengths use UTF-16 code units. Use finite numbers. Frames must be at most fps × 3600. The first frame is zero.
- Use valid SVG path data starting with a move and containing drawable geometry with finite bounds. Dash arrays use nonnegative numbers up to 1,000,000 separated by single spaces. A matrix must have absolute determinant greater than 1e-14.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "additionalProperties": false,
  "required": ["version", "name", "width", "height", "fps", "frames", "background", "layers", "animation"],
  "properties": {
    "version": {"const": 2},
    "name": {"$ref": "#/$defs/name"},
    "width": {"$ref": "#/$defs/size"},
    "height": {"$ref": "#/$defs/size"},
    "fps": {"type": "integer", "minimum": 1, "maximum": 120},
    "frames": {"type": "integer", "minimum": 1, "maximum": 432000},
    "background": {"$ref": "#/$defs/color"},
    "layers": {"type": "array", "maxItems": 1000, "items": {"$ref": "#/$defs/layer"}},
    "animation": {
      "type": "object",
      "additionalProperties": false,
      "required": ["tracks"],
      "properties": {"tracks": {"const": []}}
    }
  },
  "$defs": {
    "name": {"type": "string", "maxLength": 128, "pattern": "\\S", "not": {"pattern": "[\\x00-\\x1f]"}},
    "size": {"type": "integer", "minimum": 1, "maximum": 16384},
    "color": {"type": "string", "pattern": "^#[a-fA-F0-9]{6}$"},
    "signed": {"type": "number", "minimum": -1000000, "maximum": 1000000},
    "length": {"type": "number", "minimum": 0, "maximum": 1000000},
    "layer": {
      "type": "object",
      "additionalProperties": false,
      "required": ["id", "name", "visible", "locked", "geometry", "transform", "style"],
      "properties": {
        "id": {"type": "string", "pattern": "^[A-Za-z0-9_-]{1,128}$"},
        "name": {"$ref": "#/$defs/name"},
        "visible": {"type": "boolean"},
        "locked": {"type": "boolean"},
        "geometry": {
          "type": "object",
          "additionalProperties": false,
          "required": ["kind", "width", "height", "rising"],
          "properties": {
            "kind": {"enum": ["rectangle", "ellipse", "line", "path", "group"]},
            "width": {"$ref": "#/$defs/length"},
            "height": {"$ref": "#/$defs/length"},
            "rising": {"type": "boolean"},
            "rx": {"$ref": "#/$defs/length"},
            "ry": {"$ref": "#/$defs/length"},
            "d": {"type": "string", "pattern": "^\\s*[Mm]"},
            "box": {
              "type": "array",
              "minItems": 4,
              "maxItems": 4,
              "prefixItems": [
                {"$ref": "#/$defs/signed"},
                {"$ref": "#/$defs/signed"},
                {"type": "number", "exclusiveMinimum": 0, "maximum": 1000000},
                {"type": "number", "exclusiveMinimum": 0, "maximum": 1000000}
              ]
            }
          },
          "if": {"properties": {"kind": {"enum": ["rectangle", "ellipse", "group", "path"]}}},
          "then": {"properties": {"width": {"exclusiveMinimum": 0}, "height": {"exclusiveMinimum": 0}}},
          "allOf": [
            {
              "if": {"properties": {"kind": {"enum": ["path", "group"]}}},
              "then": {"required": ["box"]},
              "else": {"not": {"required": ["box"]}}
            },
            {
              "if": {"properties": {"kind": {"enum": ["path"]}}},
              "then": {"required": ["d"]},
              "else": {"not": {"required": ["d"]}}
            },
            {
              "if": {"properties": {"kind": {"const": "rectangle"}}},
              "else": {"properties": {"rx": false, "ry": false}}
            }
          ]
        },
        "transform": {
          "type": "object",
          "additionalProperties": false,
          "required": ["x", "y", "rotation"],
          "properties": {
            "x": {"$ref": "#/$defs/signed"},
            "y": {"$ref": "#/$defs/signed"},
            "rotation": {"$ref": "#/$defs/signed"},
            "matrix": {"type": "array", "minItems": 4, "maxItems": 4, "items": {"$ref": "#/$defs/signed"}},
            "anchor": {
              "type": "object",
              "additionalProperties": false,
              "required": ["x", "y"],
              "properties": {"x": {"$ref": "#/$defs/signed"}, "y": {"$ref": "#/$defs/signed"}}
            }
          }
        },
        "style": {
          "type": "object",
          "additionalProperties": false,
          "required": ["fill", "stroke", "strokeWidth", "opacity"],
          "properties": {
            "fill": {"anyOf": [{"const": "none"}, {"$ref": "#/$defs/color"}]},
            "stroke": {"$ref": "#/$defs/color"},
            "strokeWidth": {"$ref": "#/$defs/length"},
            "opacity": {"type": "number", "minimum": 0, "maximum": 1},
            "fillRule": {"enum": ["nonzero", "evenodd"]},
            "fillOpacity": {"type": "number", "minimum": 0, "maximum": 1},
            "strokeOpacity": {"type": "number", "minimum": 0, "maximum": 1},
            "strokeLinecap": {"enum": ["round", "square", "butt"]},
            "strokeLinejoin": {"enum": ["round", "miter", "bevel"]},
            "strokeMiterlimit": {"type": "number", "minimum": 1, "maximum": 1000000},
            "strokeDasharray": {"type": "string", "maxLength": 1024, "pattern": "^[0-9.e+-]+( [0-9.e+-]+)*$"},
            "strokeDashoffset": {"$ref": "#/$defs/signed"}
          }
        },
        "children": {"type": "array", "items": {"$ref": "#/$defs/layer"}}
      },
      "if": {"properties": {"geometry": {"properties": {"kind": {"const": "group"}}}}},
      "then": {"required": ["children"]},
      "else": {"not": {"required": ["children"]}}
    }
  }
}
```

## Coordinates and rendering

Each array paints back to front. Hidden groups hide their descendants. Locked groups prevent canvas edits to their descendants. Group opacity composites the children together. Other group paint fields are placeholders.

- Width and height describe the local object frame. X and Y position its unrotated top left in parent units. Positive axes run right and down. An anchor uses fractions of the frame with default (0.5, 0.5). The inspector displays percentages.
- Apply a clockwise rotation in degrees about that anchor, then the optional linear SVG matrix [a,b,c,d] (identity by default), then the x,y translation. The linear map sends (u,v) to (a·u+c·v,b·u+d·v). Compose from child to parent.
- A path or group requires a source box [left,top,width,height]. Subtract the box origin from path or child coordinates and scale each axis to the local frame before applying the object transform. The box does not clip. For a degenerate path axis use one unit of source extent.
- A line runs from top left to bottom right, or bottom left to top right when rising. Other kinds ignore rising. Rectangles can use rx and ry corner radii. Paths support multiple subpaths and Bézier curves. The default fill rule is nonzero.
- Stroke width is in local units. Zero hides the stroke. Native caps and joins default to round. Other defaults are full paint opacity, miter limit 4, solid strokes and zero dash offset. SVG import records source defaults explicitly.

## Storage

Save downloads a snapshot. Save As creates and activates a separate local project and downloads it. Neither operation overwrites an imported file. Local project IDs, timestamps, view, selection, playhead and session history stay outside the file. The browser stores projects in IndexedDB for this origin. Keep downloaded backups before clearing website data.
