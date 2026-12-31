<?php
/**
 * Minutes Uploader module for STG Toolkit.
 *
 * Adds an Elementor editor top-bar upload icon, unified modal shell,
 * Minutes Formatter, Accordion Snippet helper, and Quick Media URL mode.
 * Strictly editor-only with zero frontend hooks per ADR 0003.
 *
 * @package STG_Toolkit
 */

namespace STG_Toolkit\Modules\Minutes_Uploader;

use STG_Toolkit\Module_Interface;

if ( ! \defined( 'ABSPATH' ) ) {
	exit;
}

if ( ! \class_exists( __NAMESPACE__ . '\\Module', false ) ) {
	/**
	 * Elementor editor Minutes Uploader module.
	 */
	class Module implements Module_Interface {
		/**
		 * Primary script/style handle for the modal shell.
		 *
		 * @var string
		 */
		private const SHELL_HANDLE = 'stgtk-minutes-uploader';

		/**
		 * Unique machine-readable module slug.
		 *
		 * @return string
		 */
		public function get_slug(): string {
			return 'minutes-uploader';
		}

		/**
		 * Human-readable module title displayed in WP Admin.
		 *
		 * @return string
		 */
		public function get_title(): string {
			return \function_exists( '__' ) ? \__( 'Minutes Uploader', 'stg-toolkit' ) : 'Minutes Uploader';
		}

		/**
		 * Short description displayed on the Modules admin tab.
		 *
		 * @return string
		 */
		public function get_description(): string {
			return \function_exists( '__' )
				? \__( 'Adds an upload icon in the Elementor editor for Minutes formatting and Quick Media URL copying.', 'stg-toolkit' )
				: 'Adds an upload icon in the Elementor editor for Minutes formatting and Quick Media URL copying.';
		}

		/**
		 * Enabled by default on sites without a saved toggle override.
		 *
		 * @return bool
		 */
		public function is_default_enabled(): bool {
			return true;
		}

		/**
		 * Register Elementor editor-only hooks.
		 *
		 * Zero frontend hooks are registered per ADR 0003.
		 *
		 * @return void
		 */
		public function boot(): void {
			\add_action( 'elementor/editor/after_enqueue_scripts', array( $this, 'enqueue_editor_assets' ) );
		}

		/**
		 * Enqueue WordPress media frame and Minutes Uploader editor assets
		 * in clean dependency order.
		 *
		 * @return void
		 */
		public function enqueue_editor_assets(): void {
			if ( ! \current_user_can( 'upload_files' ) ) {
				return;
			}

			\wp_enqueue_media();

			$module_dir = \rtrim( \dirname( __FILE__ ), '/\\' ) . '/';
			$module_url = \function_exists( 'plugin_dir_url' ) ? \plugin_dir_url( __FILE__ ) : '';

			\wp_enqueue_style(
				self::SHELL_HANDLE,
				$module_url . 'assets/minutes-uploader.css',
				array(),
				$this->asset_version( $module_dir . 'assets/minutes-uploader.css' )
			);

			\wp_enqueue_script(
				'stgtk-minutes-formatter-core',
				$module_url . 'assets/minutes-formatter-core.js',
				array(),
				$this->asset_version( $module_dir . 'assets/minutes-formatter-core.js' ),
				true
			);

			\wp_enqueue_script(
				'stgtk-accordion-helper-core',
				$module_url . 'assets/accordion-helper-core.js',
				array(),
				$this->asset_version( $module_dir . 'assets/accordion-helper-core.js' ),
				true
			);

			\wp_enqueue_script(
				'stgtk-minutes-formatter-ui',
				$module_url . 'assets/minutes-formatter-ui.js',
				array( 'stgtk-minutes-formatter-core' ),
				$this->asset_version( $module_dir . 'assets/minutes-formatter-ui.js' ),
				true
			);

			\wp_enqueue_script(
				self::SHELL_HANDLE,
				$module_url . 'assets/minutes-uploader.js',
				array(
					'jquery',
					'media-editor',
					'stgtk-minutes-formatter-core',
					'stgtk-accordion-helper-core',
					'stgtk-minutes-formatter-ui',
				),
				$this->asset_version( $module_dir . 'assets/minutes-uploader.js' ),
				true
			);

			$has_gettext = \function_exists( '__' );

			\wp_localize_script(
				self::SHELL_HANDLE,
				'STGTK_MINUTES_I18N',
				array(
					'actionTitle'        => $has_gettext ? \__( 'Minutes Uploader', 'stg-toolkit' ) : 'Minutes Uploader',
					'modalTitle'         => $has_gettext ? \__( 'Minutes Uploader', 'stg-toolkit' ) : 'Minutes Uploader',
					'closeLabel'         => $has_gettext ? \__( 'Close', 'stg-toolkit' ) : 'Close',
					'closeAriaLabel'     => $has_gettext ? \__( 'Close Minutes Uploader modal', 'stg-toolkit' ) : 'Close Minutes Uploader modal',
					'tabListLabel'       => $has_gettext ? \__( 'Uploader modes', 'stg-toolkit' ) : 'Uploader modes',
					'tabFormatter'       => $has_gettext ? \__( 'Minutes Formatter', 'stg-toolkit' ) : 'Minutes Formatter',
					'tabQuickUrl'        => $has_gettext ? \__( 'Quick Media URL', 'stg-toolkit' ) : 'Quick Media URL',
					'mediaTitle'         => $has_gettext ? \__( 'Upload or Select Files', 'stg-toolkit' ) : 'Upload or Select Files',
					'mediaButton'        => $has_gettext ? \__( 'Use Selected Files', 'stg-toolkit' ) : 'Use Selected Files',
					'quickUrlIntro'      => $has_gettext ? \__( 'Upload or select one or more files to immediately copy their URLs (one per line) to your clipboard.', 'stg-toolkit' ) : 'Upload or select one or more files to immediately copy their URLs (one per line) to your clipboard.',
					'quickUrlPickBtn'    => $has_gettext ? \__( 'Upload / Select & Copy URLs', 'stg-toolkit' ) : 'Upload / Select & Copy URLs',
					'quickUrlLastCopied' => $has_gettext ? \__( 'Last copied URLs', 'stg-toolkit' ) : 'Last copied URLs',
					'quickUrlRecopyBtn'  => $has_gettext ? \__( 'Copy URLs Again', 'stg-toolkit' ) : 'Copy URLs Again',
					'copiedOneUrl'       => $has_gettext ? \__( 'Copied 1 URL to clipboard.', 'stg-toolkit' ) : 'Copied 1 URL to clipboard.',
					'copiedManyUrls'     => $has_gettext ? \__( 'Copied %d URLs to clipboard.', 'stg-toolkit' ) : 'Copied %d URLs to clipboard.',
					'copySuccess'        => $has_gettext ? \__( 'Copied to clipboard.', 'stg-toolkit' ) : 'Copied to clipboard.',
					'copyFailed'         => $has_gettext ? \__( 'Could not copy automatically. Select the text below and copy manually.', 'stg-toolkit' ) : 'Could not copy automatically. Select the text below and copy manually.',
					'copySnippetButton'  => $has_gettext ? \__( 'Copy Accordion Snippet', 'stg-toolkit' ) : 'Copy Accordion Snippet',
					'copySnippetNote'    => $has_gettext ? \__( 'Works automatically on year-titled accordions; add CSS class minutes-accordion only for tabs without a year in their title.', 'stg-toolkit' ) : 'Works automatically on year-titled accordions; add CSS class minutes-accordion only for tabs without a year in their title.',
					'copySnippetToast'   => $has_gettext ? \__( 'Accordion CSS & script snippet copied to clipboard', 'stg-toolkit' ) : 'Accordion CSS & script snippet copied to clipboard',
					'copyFailedToast'    => $has_gettext ? \__( 'Could not copy to clipboard — please copy manually', 'stg-toolkit' ) : 'Could not copy to clipboard — please copy manually',
					'mediaUnavailable'   => $has_gettext ? \__( 'WordPress media uploader is not available on this screen.', 'stg-toolkit' ) : 'WordPress media uploader is not available on this screen.',
					'noUrlsSelected'     => $has_gettext ? \__( 'No file URLs were found in the selection.', 'stg-toolkit' ) : 'No file URLs were found in the selection.',
				)
			);
		}

		/**
		 * Return a cache-busting version string using filemtime when readable.
		 *
		 * @param string $abs_path Absolute file path.
		 * @return string
		 */
		private function asset_version( string $abs_path ): string {
			if ( \file_exists( $abs_path ) ) {
				$mtime = \filemtime( $abs_path );
				if ( false !== $mtime ) {
					return (string) $mtime;
				}
			}

			return \defined( 'STGTK_VERSION' ) ? (string) STGTK_VERSION : '1.0.0';
		}
	}
}

return new Module();
