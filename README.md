# STG Toolkit

**STG Toolkit** is a modular WordPress plugin for Elementor authored by STG. It bundles Elementor site-branding, media upload, and meeting minutes workflows into one plugin with per-site toggles and a **zero frontend footprint** — everything runs strictly in WP Admin and the Elementor editor, so deactivating or removing it never changes live client pages.

## Requirements

- WordPress 6.0+
- PHP 7.4+
- [Elementor](https://wordpress.org/plugins/elementor/) (active)

## Included Modules

Each **Module** is self-contained and can be enabled or disabled per site without losing saved data, **Kit Snapshots**, or media.

- **Brand Styles** — Edit the **Active Kit**'s 11-step **Color Ramp** (`10`–`98`, generated from the darkest shade) and global typography presets. Automatically captures a **Kit Snapshot** before applying changes so you can restore the previous state in one click.
- **Media Uploader** — Adds an upload icon to the Elementor editor with a single modal for copying uploaded media URLs and an **Uploading Minutes** toggle that formats **Minutes** (`Agenda | Packet | Minutes | Other`) into **Minutes Entries** ready to paste into an **Advanced Accordion**, plus an in-modal **Accordion Snippet** setup view.

## How to Download & Install

### Option 1: Download from GitHub Releases

1. Open the [GitHub Releases page](https://github.com/niclindb/STG-plugins/releases).
2. Download `stg-toolkit.zip` from the latest release.

### Option 2: Build from source

Requires `bash` and `zip`.

```bash
git clone https://github.com/niclindb/STG-plugins.git
cd STG-plugins
bash scripts/build-zip.sh
```

This outputs `dist/stg-toolkit.zip` (excluding docs, tests, and dev config).

### Install in WordPress

1. In WP Admin, go to **Plugins → Add New Plugin → Upload Plugin**.
2. Select `stg-toolkit.zip` and click **Install Now**.
3. Click **Activate**.

> **Note:** If the legacy `STG Elementor Upload Icon` plugin (`elementor-upload-icon`) is installed, deactivate it after activating **STG Toolkit**. **STG Toolkit** shows a dismissible WP Admin reminder while it remains active.

## Quick Start

- **Brand Styles** — Go to **STG Toolkit → Brand Styles** to edit the **Active Kit**'s **Color Ramp** and typography presets, apply updates, or restore from a **Kit Snapshot**.
- **Modules** — Go to **STG Toolkit → Modules** to toggle any **Module** on or off for the current site.
- **Media Uploader** — Open a page in the Elementor editor and click the upload icon in the top bar (or the bottom-left fallback button if the top bar isn't available). By default it copies uploaded media URLs immediately; flip **Uploading Minutes** on to format `Agenda`, `Packet`, `Minutes`, and custom `Other` documents as **Minutes Entries** for an **Advanced Accordion** and access the **Accordion Snippet** instructions.

## Adding or Removing Modules

**STG Toolkit** automatically discovers every **Module** at:

```text
stg-toolkit/modules/<slug>/module.php
```

- **Add a Module:** Create `stg-toolkit/modules/<slug>/module.php` implementing `STG_Toolkit\Module_Interface`.
- **Remove a Module:** Delete its `stg-toolkit/modules/<slug>/` directory, or disable it in **STG Toolkit → Modules**.

## Running Tests

Run both test suites from the repository root:

```bash
php tests/php/run.php
node --test tests/js/*.test.mjs
```

## License

[GPL-2.0-or-later](https://www.gnu.org/licenses/gpl-2.0.html)
