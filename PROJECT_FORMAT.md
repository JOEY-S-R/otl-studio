# OTL Studio .otl.json v1

Generate one UTF-8 JSON object, at most 4 MiB. Use the example as a template. Include every field and no additional fields. Do not wrap the file in Markdown. The importer validates the entire document before opening it as a new local project. No scripts, SVG markup, external resources or animation tracks are supported.

## Example project

```json
{
  "version": 1,
  "name": "Ball and ground",
  "width": 3840,
  "height": 2160,
  "fps": 30,
  "frames": 300,
  "background": "#FFF9E6",
  "layers": [
    {
      "id": "ground",
      "name": "Ground",
      "visible": true,
      "locked": true,
      "geometry": {"kind": "line", "width": 1920, "height": 0, "rising": false},
      "transform": {"x": 960, "y": 1480, "rotation": 0},
      "style": {"fill": "none", "stroke": "#222222", "strokeWidth": 16, "opacity": 1}
    },
    {
      "id": "ball",
      "name": "Ball",
      "visible": true,
      "locked": false,
      "geometry": {"kind": "ellipse", "width": 800, "height": 800, "rising": false},
      "transform": {"x": 1520, "y": 680, "rotation": 0},
      "style": {"fill": "#54C8C1", "stroke": "#222222", "strokeWidth": 16, "opacity": 1}
    }
  ],
  "animation": {"tracks": []}
}
```

## Complete schema

The following JSON Schema uses draft 2020-12. Apply these additional application checks from `editor/src/format.ts` alongside it.

- IDs must be unique within the project. Preserve them on edits and assign a new ID to each added or duplicated layer.
- Frames must be at most 3600 × fps. Index frames from zero through frames − 1.
- Name length is measured in JavaScript UTF-16 code units. Use 1–128 units, including at least one non-whitespace character. Names may repeat.
- The size limit applies to the whole file. Numbers must be finite.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "additionalProperties": false,
  "required": ["version","name","width","height","fps","frames","background","layers","animation"],
  "properties": {
    "version": {"const": 1},
    "name": {"$ref": "#/$defs/name"},
    "width": {"$ref": "#/$defs/size"},
    "height": {"$ref": "#/$defs/size"},
    "fps": {"type": "integer", "minimum": 1, "maximum": 120},
    "frames": {"type": "integer", "minimum": 1, "maximum": 432000},
    "background": {"$ref": "#/$defs/color"},
    "layers": {"type": "array", "maxItems": 1000, "items": {"$ref": "#/$defs/layer"}},
    "animation": {
      "type": "object", "additionalProperties": false, "required": ["tracks"],
      "properties": {"tracks": {"const": []}}
    }
  },
  "$defs": {
    "name": {"type":"string","maxLength":128,"pattern":"\\S","not":{"pattern":"[\\x00-\\x1f]"}},
    "size": {"type":"integer","minimum":1,"maximum":16384},
    "color": {"type":"string","pattern":"^#[a-fA-F0-9]{6}$"},
    "signed": {"type":"number","minimum":-1000000,"maximum":1000000},
    "length": {"type":"number","minimum":0,"maximum":1000000},
    "layer": {
      "type":"object", "additionalProperties":false,
      "required":["id","name","visible","locked","geometry","transform","style"],
      "properties":{
        "id":{"type":"string","pattern":"^[A-Za-z0-9_-]{1,128}$"},
        "name":{"$ref":"#/$defs/name"},
        "visible":{"type":"boolean"},
        "locked":{"type":"boolean"},
        "geometry":{
          "type":"object","additionalProperties":false,
          "required":["kind","width","height","rising"],
          "properties":{
            "kind":{"enum":["rectangle","ellipse","line"]},
            "width":{"$ref":"#/$defs/length"},
            "height":{"$ref":"#/$defs/length"},
            "rising":{"type":"boolean"}
          },
          "if":{"properties":{"kind":{"enum":["rectangle","ellipse"]}}},
          "then":{"properties":{"width":{"exclusiveMinimum":0},"height":{"exclusiveMinimum":0}}}
        },
        "transform":{
          "type":"object","additionalProperties":false,"required":["x","y","rotation"],
          "properties":{"x":{"$ref":"#/$defs/signed"},"y":{"$ref":"#/$defs/signed"},"rotation":{"$ref":"#/$defs/signed"}}
        },
        "style":{
          "type":"object","additionalProperties":false,
          "required":["fill","stroke","strokeWidth","opacity"],
          "properties":{
            "fill":{"anyOf":[{"const":"none"},{"$ref":"#/$defs/color"}]},
            "stroke":{"$ref":"#/$defs/color"},
            "strokeWidth":{"$ref":"#/$defs/length"},
            "opacity":{"type":"number","minimum":0,"maximum":1}
          }
        }
      }
    }
  }
}
```

## Rendering and storage

Layers paint back to front, one primitive per layer. Visibility affects rendering. Locking restricts editing. Coordinates are project pixels from the top left, increasing right and down. The unrotated bounds begin at x and y. Rotation is clockwise in degrees about their centre. Lines run from top left to bottom right, or bottom left to top right when rising. Other shapes ignore rising. Lines ignore fill. Stroke width is in pixels with rounded caps and joins. Set it to zero to hide the stroke.

Save downloads a snapshot. Save As creates and activates a separate local project and downloads it. Neither operation overwrites an imported file. Local project IDs, timestamps, view, selection, playhead and session history stay outside the file. The browser stores projects in IndexedDB for this origin. Keep downloaded backups before clearing website data.
