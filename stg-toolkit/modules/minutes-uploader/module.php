<?php
/**
 * Minutes Uploader module for STG Toolkit.
 *
 * Adds an Elementor editor top-bar upload icon, unified modal shell,
 * and Quick Media URL copy mode. Strictly editor-only with zero frontend hooks.
 *
 * @package STG_Toolkit
 */

namespace STG_Toolkit\Modules\Minutes_Uploader;

use STG_Toolkit\Module_Interface;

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
			return $this->translate( 'Minutes Uploader' );
		}

		/**
		 * Short description displayed on the Modules admin tab.
		 *
		 * @return string
		 */
		public function get_description(): string {
			return $this->translate( 'Adds an upload icon in the Elementor editor for Minutes formatting and Quick Media URL copying.' );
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
		 * Enqueue WordPress media frame and Minutes Uploader editor assets.
		 *
		 * Also auto-enqueues optional Formatter and Accordion Helper sub-assets
		 * when present on disk so companion modules integrate seamlessly.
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
				self::SHELL_HANDLE,
				$module_url . 'assets/minutes-uploader.js',
				array( 'jquery', 'media-editor' ),
				$this->asset_version( $module_dir . 'assets/minutes-uploader.js' ),
				true
			);

			\wp_localize_script(
				self::SHELL_HANDLE,
				'STGTK_MINUTES_I18N',
				array(
					'actionTitle'         => $this->translate( 'Minutes Uploader' ),
					'modalTitle'          => $this->translate( 'Minutes Uploader' ),
					'closeLabel'          => $this->translate( 'Close' ),
					'closeAriaLabel'      => $this->translate( 'Close Minutes Uploader modal' ),
					'tabListLabel'        => $this->translate( 'Uploader modes' ),
					'tabFormatter'        => $this->translate( 'Minutes Formatter' ),
					'tabQuickUrl'         => $this->translate( 'Quick Media URL' ),
					'mediaTitle'          => $this->translate( 'Upload or Select Files' ),
					'mediaButton'         => $this->translate( 'Use Selected Files' ),
					'formatterIntro'      => $this->translate( 'Upload or select Minutes and Agenda files from the Media Library.' ),
					'formatterPickBtn'    => $this->translate( 'Upload / Select Files' ),
					'formatterSelected'   => $this->translate( 'Selected files' ),
					'formatterEmpty'      => $this->translate( 'No files selected yet.' ),
					'quickUrlIntro'       => $this->translate( 'Upload or select one or more files to immediately copy their URLs (one per line) to your clipboard.' ),
					'quickUrlPickBtn'     => $this->translate( 'Upload / Select & Copy URLs' ),
					'quickUrlLastCopied'  => $this->translate( 'Last copied URLs' ),
					'quickUrlRecopyBtn'   => $this->translate( 'Copy URLs Again' ),
					'copiedOneUrl'        => $this->translate( 'Copied 1 URL to clipboard.' ),
					'copiedManyUrls'      => $this->translate( 'Copied %d URLs to clipboard.' ),
					'copySuccess'         => $this->translate( 'Copied to clipboard.' ),
					'copyFailed'          => $this->translate( 'Could not copy automatically. Select the text below and copy manually.' ),
					'mediaUnavailable'    => $this->translate( 'WordPress media uploader is not available on this screen.' ),
					'noUrlsSelected'      => $this->translate( 'No file URLs were found in the selection.' ),
				)
			);

			$this->enqueue_optional_sub_assets( $module_dir, $module_url );
		}

		/**
		 * Auto-enqueue optional companion JS sub-assets in dependency order.
		 *
		 * @param string $module_dir Absolute path to this module directory with trailing slash.
		 * @param string $module_url URL to this module directory with trailing slash.
		 * @return void
		 */
		private function enqueue_optional_sub_assets( string $module_dir, string $module_url ): void {
			$formatter_core_rel = 'assets/minutes-formatter-core.js';
			$formatter_ui_rel   = 'assets/minutes-formatter-ui.js';
			$accordion_core_rel = 'assets/accordion-helper-core.js';
			$accordion_ui_rel   = 'assets/accordion-helper-ui.js';

			$has_formatter_core = \file_exists( $module_dir . $formatter_core_rel );
			if ( $has_formatter_core ) {
				\wp_enqueue_script(
					'stgtk-minutes-formatter-core',
					$module_url . $formatter_core_rel,
					array(),
					$this->asset_version( $module_dir . $formatter_core_rel ),
					true
				);
			}

			if ( \file_exists( $module_dir . $formatter_ui_rel ) ) {
				$formatter_ui_deps = array( self::SHELL_HANDLE );
				if ( $has_formatter_core ) {
					$formatter_ui_deps[] = 'stgtk-minutes-formatter-core';
				}
				\wp_enqueue_script(
					'stgtk-minutes-formatter-ui',
					$module_url . $formatter_ui_rel,
					$formatter_ui_deps,
					$this->asset_version( $module_dir . $formatter_ui_rel ),
					true
				);
			}

			$has_accordion_core = \file_exists( $module_dir . $accordion_core_rel );
			if ( $has_accordion_core ) {
				\wp_enqueue_script(
					'stgtk-accordion-helper-core',
					$module_url . $accordion_core_rel,
					array(),
					$this->asset_version( $module_dir . $accordion_core_rel ),
					true
				);
			}

			if ( \file_exists( $module_dir . $accordion_ui_rel ) ) {
				$accordion_ui_deps = array( self::SHELL_HANDLE );
				if ( $has_accordion_core ) {
					$accordion_ui_deps[] = 'stgtk-accordion-helper-core';
				}
				\wp_enqueue_script(
					'stgtk-accordion-helper-ui',
					$module_url . $accordion_ui_rel,
					$accordion_ui_deps,
					$this->asset_version( $module_dir . $accordion_ui_rel ),
					true
				);
			}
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

		/**
		 * Translate a string via WordPress when loaded, returning it verbatim otherwise.
		 *
		 * @param string $text Source string.
		 * @return string
		 */
		private function translate( string $text ): string {
			if ( \function_exists( '__' ) ) {
				return \__( $text, 'stg-toolkit' );
			}

			return $text;
		}
	}
}

return new Module();
