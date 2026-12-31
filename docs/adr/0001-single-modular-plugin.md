# Single modular plugin (STG Toolkit)

STG manages many Elementor-based client sites and previously started with standalone single-purpose plugins (such as `STG Elementor Upload Icon`). We decided to consolidate all features into one installable plugin (**STG Toolkit**) made of self-contained module folders with per-site WP Admin enable/disable toggles, rather than shipping separate plugins or build-time stripped ZIPs. This keeps deployment to one ZIP across all sites while letting STG add or remove a feature cleanly by adding/deleting a module folder or toggling it per site.

## Considered Options

- **Separate plugin per feature**: Increases install/update overhead across client sites and duplicates shared Elementor/UI wiring.
- **Build-time stripped ZIPs per client**: Avoids shipping unused code, but complicates version management across sites; can be added later if needed.
