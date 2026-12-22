# OTL Studio roadmap

Stage 1 covers static vector editing and frame navigation. Future milestones are separate work.

1. Add validated .otl.json loading and saving, fixture tests for AI documents, undo/redo and optional IndexedDB recovery.
2. Import layered Affinity SVG with sanitisation, hierarchy and transform handling. Extend geometry for editable paths.
3. Evaluate keyframes, easing, stroke animation and camera movement at exact frames. Check random seeks against sequential playback. Consider GSAP for preview.
4. Connect the existing Riverside renderer for local 4K MP4. Compare editor and export at identical frames before changing any deployment.

Retest touch, Pencil, trackpad and software keyboard on physical iPad Safari at each milestone.
