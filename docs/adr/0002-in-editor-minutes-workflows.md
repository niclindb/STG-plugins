# Keep both single and bulk minutes workflows inside the Elementor editor

Uploading historical minutes for a new site is normally built as a WP Admin screen, while quick updates happen in the editor. We decided to run both single-file updates and bulk historical minutes formatting directly inside the Elementor editor while editing the target Minutes page. This eliminates context-switching for STG staff and admin clients so they can upload, fix missing dates, copy the formatted HTML, and paste it straight into the Advanced Accordion on the same screen.

## Considered Options

- **Split UI (Elementor top bar for quick upload, WP Admin page for bulk import)**: Gives bulk import a full-screen admin page, but forces users to switch tabs/screens between formatting minutes and pasting them into Elementor.
