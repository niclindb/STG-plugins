# Zero frontend footprint for the Media Uploader module

The `.minutes-accordion` pages rely on a small CSS and JavaScript snippet to style date columns, missing links, and accessibility labels. Instead of enqueuing that CSS/JS from **STG Toolkit** on the frontend, we decided to keep **STG Toolkit** strictly admin/editor-only and provide a one-click copy button inside the **Media Uploader** modal for pasting the CSS/JS block onto new sites. This guarantees that deactivating or removing **STG Toolkit** never breaks or alters any live client page.

## Considered Options

- **Auto-enqueue `.minutes-accordion` CSS/JS from the plugin**: Saves one paste on new sites, but creates a permanent runtime dependency on the plugin for frontend page rendering.
