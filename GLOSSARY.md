# STG Toolkit

A modular WordPress plugin authored by STG that streamlines Elementor site branding, media uploads, and meeting minutes publishing across STG-built client sites.

## Language

**STG Toolkit**:
The single modular WordPress plugin authored by STG that bundles all Elementor site-setup and content workflows.
_Avoid_: STG Plugins, STG Elementor Upload Icon

**Module**:
A self-contained feature inside **STG Toolkit** that can be enabled or disabled per site or added and removed independently from the plugin.
_Avoid_: Sub-plugin, add-on, extension

**Active Kit**:
The Elementor Site Settings container on a WordPress site that holds the site's global colors and global typography presets.
_Avoid_: Theme settings, Elementor globals

**Color Ramp**:
An ordered 11-step palette of shades for a site's primary brand color (`10`, `20`, `30`, `40`, `50`, `60`, `70`, `80`, `90`, `95`, `98`, darkest to lightest) stored in the **Active Kit** under any color prefix (such as `primary-10` or `cornflower-10`) and generated from the darkest (`10`) shade.
_Avoid_: Color scale, color scheme, swatches

**Kit Snapshot**:
A saved copy of the **Active Kit**'s global colors and typography taken before applying changes, allowing one-click restoration.
_Avoid_: Backup, undo history, kit backup

**Media Uploader**:
The **STG Toolkit** **Module** inside the Elementor editor for copying uploaded media URLs and, when toggled on, formatting **Minutes** and copying the **Accordion Snippet**.
_Avoid_: Minutes Uploader, Upload Icon

**Minutes**:
Uploaded meeting documents (`Agenda`, `Packet`, `Minutes`, and custom `Other` documents) published as date-formatted HTML links inside an **Advanced Accordion** on a site page.
_Avoid_: Files, attachments, uploads

**Minutes Entry**:
A single formatted meeting line for one date (displaying month and day, optional meeting label, and accessible links ordered as `Agenda`, `Packet`, `Minutes`, then custom `Other` links) placed inside a year panel of an **Advanced Accordion**.
_Avoid_: Minutes row, link item, accordion line

**Advanced Accordion**:
The Elementor accordion widget on a client site where formatted **Minutes** HTML is pasted.
_Avoid_: Accordion block, toggle list

**Accordion Snippet**:
The self-contained CSS and JavaScript snippet copied from **STG Toolkit** and pasted onto a site page to style and enhance an **Advanced Accordion**.
_Avoid_: Accordion block, inline script
