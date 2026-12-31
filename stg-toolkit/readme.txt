=== STG Toolkit ===
Contributors: stg
Tags: elementor, branding, minutes, admin-tools
Requires at least: 6.0
Tested up to: 6.7
Requires PHP: 7.4
Requires Plugins: elementor
Stable tag: 1.0.0
License: GPL-2.0-or-later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

Modular Elementor site-branding, media upload, and meeting minutes plugin for STG-built client sites.

== Description ==

STG Toolkit consolidates STG's Elementor site-setup and content workflows into a single modular WordPress plugin with per-site enable/disable toggles and zero frontend footprint.

Key design principles:

* **Single modular plugin**: Features live in self-contained folders under `stg-toolkit/modules/{slug}/module.php` and are discovered automatically.
* **Per-site module toggles**: Enable or disable any module from **STG Toolkit → Modules** without deleting saved data, Kit snapshots, or media.
* **Zero frontend footprint**: STG Toolkit runs strictly in WP Admin and the Elementor editor, so deactivating or removing it never alters live client pages.

== Requirements ==

* WordPress 6.0 or higher
* PHP 7.4 or higher
* Elementor plugin active

== Installation ==

1. Build the installable ZIP with `bash scripts/build-zip.sh` (outputs `dist/stg-toolkit.zip`).
2. In WordPress Admin, go to **Plugins → Add New → Upload Plugin** and upload `dist/stg-toolkit.zip`.
3. Activate **STG Toolkit**.
4. Open **STG Toolkit** in the WP Admin sidebar to use enabled modules or toggle them under the **Modules** tab.

== Legacy Coexistence ==

If the legacy `elementor-upload-icon` plugin is still active, STG Toolkit displays a dismissible WP Admin warning recommending that you deactivate it.

== Changelog ==

= 1.0.0 =
* Initial core shell, module auto-discovery registry, tabbed WP Admin page with Modules toggle tab, legacy coexistence notice, and ZIP build script.
