<?php
/**
 * Brand Styles module entry point for STG Toolkit.
 *
 * Strictly admin-only (zero frontend hooks or assets).
 *
 * @package STG_Toolkit
 */

namespace STG_Toolkit\Brand_Styles;

use STG_Toolkit\Admin_Page;
use STG_Toolkit\Module_Interface;

if ( ! \defined( 'ABSPATH' ) ) {
	exit;
}

require_once __DIR__ . '/includes/interface-kit-adapter.php';
require_once __DIR__ . '/includes/class-elementor-kit-adapter.php';
require_once __DIR__ . '/includes/class-brand-styles-service.php';
require_once __DIR__ . '/includes/class-brand-styles-page.php';

if ( ! \class_exists( __NAMESPACE__ . '\\Brand_Styles_Module', false ) ) {
	/**
	 * Self-contained Brand Styles module providing Color Ramp editing and Kit Snapshot revert.
	 */
	class Brand_Styles_Module implements Module_Interface {
		/**
		 * Tab slug registered on the STG Toolkit admin page.
		 *
		 * @var string
		 */
		public const TAB_SLUG = 'brand-styles';

		/**
		 * Priority 10 ensures Brand Styles becomes the default active tab.
		 *
		 * @var int
		 */
		public const TAB_PRIORITY = 10;

		/**
		 * Per-user transient key prefix for Brand Styles flash notices.
		 *
		 * @var string
		 */
		public const FLASH_TRANSIENT_PREFIX = 'stgtk_bs_flash_';

		/**
		 * Lifetime in seconds for Brand Styles flash notices.
		 *
		 * @var int
		 */
		private const FLASH_TTL_SECONDS = 60;

		/**
		 * Shared service instance.
		 *
		 * @var Brand_Styles_Service|null
		 */
		private $service = null;

		/**
		 * Shared page renderer instance.
		 *
		 * @var Brand_Styles_Page|null
		 */
		private $page = null;

		/**
		 * Constructor.
		 *
		 * @param Brand_Styles_Service|null $service Optional pre-built service (used by tests).
		 */
		public function __construct( ?Brand_Styles_Service $service = null ) {
			$this->service = $service;
		}

		/**
		 * {@inheritdoc}
		 */
		public function get_slug(): string {
			return self::TAB_SLUG;
		}

		/**
		 * {@inheritdoc}
		 */
		public function get_title(): string {
			return \function_exists( '__' ) ? \__( 'Brand Styles', 'stg-toolkit' ) : 'Brand Styles';
		}

		/**
		 * {@inheritdoc}
		 */
		public function get_description(): string {
			return \function_exists( '__' )
				? \__( 'Edit the Active Kit Color Ramp and typography presets with automatic Kit Snapshot revert.', 'stg-toolkit' )
				: 'Edit the Active Kit Color Ramp and typography presets with automatic Kit Snapshot revert.';
		}

		/**
		 * {@inheritdoc}
		 */
		public function is_default_enabled(): bool {
			return true;
		}

		/**
		 * {@inheritdoc}
		 */
		public function boot(): void {
			\add_action( 'stgtk_register_admin_tabs', array( $this, 'register_admin_tab' ) );
			\add_action( 'admin_post_' . Brand_Styles_Page::SAVE_ACTION, array( $this, 'handle_save_color_ramp' ) );
			\add_action( 'admin_post_' . Brand_Styles_Page::SAVE_FONTS_ACTION, array( $this, 'handle_save_brand_fonts' ) );
			\add_action( 'admin_post_' . Brand_Styles_Page::REVERT_ACTION, array( $this, 'handle_revert_snapshot' ) );
		}

		/**
		 * Register the Brand Styles tab and its tab-scoped asset enqueue callback.
		 *
		 * @param Admin_Page $admin_page Admin page shell instance.
		 * @return void
		 */
		public function register_admin_tab( Admin_Page $admin_page ): void {
			$admin_page->register_tab(
				self::TAB_SLUG,
				$this->get_title(),
				array( $this, 'render_admin_tab' ),
				self::TAB_PRIORITY,
				array( $this, 'enqueue_admin_assets' )
			);
		}

		/**
		 * Render the Brand Styles tab.
		 *
		 * @return void
		 */
		public function render_admin_tab(): void {
			$this->get_page()->render();
		}

		/**
		 * Enqueue module CSS and JS (invoked strictly by Admin_Page when this tab is active).
		 *
		 * @param string $hook_suffix Current WP Admin screen hook suffix.
		 * @return void
		 */
		public function enqueue_admin_assets( string $hook_suffix = '' ): void {
			unset( $hook_suffix );

			$base_url = \plugin_dir_url( __FILE__ ) . 'assets/';
			$version  = \defined( 'STGTK_VERSION' ) ? STGTK_VERSION : '1.0.0';

			\wp_enqueue_style(
				'stgtk-brand-styles-admin',
				$base_url . 'brand-styles-admin.css',
				array(),
				$version
			);

			\wp_enqueue_script(
				'stgtk-color-ramp',
				$base_url . 'color-ramp.js',
				array(),
				$version,
				true
			);

			\wp_enqueue_script(
				'stgtk-brand-styles-admin',
				$base_url . 'brand-styles-admin.js',
				array( 'stgtk-color-ramp' ),
				$version,
				true
			);
		}

		/**
		 * Handle nonce-protected Color Ramp save requests.
		 *
		 * @return void
		 */
		public function handle_save_color_ramp(): void {
			$this->dispatch_admin_post( Brand_Styles_Page::SAVE_ACTION );
		}

		/**
		 * Handle nonce-protected Quick Font Editor save requests.
		 *
		 * @return void
		 */
		public function handle_save_brand_fonts(): void {
			$this->dispatch_admin_post( Brand_Styles_Page::SAVE_FONTS_ACTION );
		}

		/**
		 * Handle nonce-protected Kit Snapshot revert requests.
		 *
		 * @return void
		 */
		public function handle_revert_snapshot(): void {
			$this->dispatch_admin_post( Brand_Styles_Page::REVERT_ACTION );
		}

		/**
		 * Sanitize and execute a Brand Styles form submission without globals or redirects.
		 *
		 * @param string               $action    One of Brand_Styles_Page::SAVE_ACTION, SAVE_FONTS_ACTION, or REVERT_ACTION.
		 * @param array<string, mixed> $post_data Unslashed POST payload.
		 * @return array{status: string, updated: int, error: string, ramp: string}
		 */
		public function handle_submission( string $action, array $post_data ): array {
			if ( Brand_Styles_Page::SAVE_ACTION === $action ) {
				$prefix = isset( $post_data['stgtk_ramp_prefix'] )
					? $this->sanitize_text( $post_data['stgtk_ramp_prefix'] )
					: '';

				$raw_steps = isset( $post_data['stgtk_steps'] ) && \is_array( $post_data['stgtk_steps'] )
					? $post_data['stgtk_steps']
					: array();

				$step_map = array();
				foreach ( Brand_Styles_Service::RAMP_STEPS as $step ) {
					if ( isset( $raw_steps[ $step ] ) ) {
						$step_map[ $step ] = $this->sanitize_text( $raw_steps[ $step ] );
					}
				}

				$result = $this->get_service()->save_color_ramp( $prefix, $step_map );

				return array(
					'status'  => $result['ok'] ? 'saved' : 'error',
					'updated' => (int) $result['updated'],
					'error'   => $result['ok'] ? '' : (string) $result['error'],
					'ramp'    => $prefix,
				);
			}

			if ( Brand_Styles_Page::SAVE_FONTS_ACTION === $action ) {
				$heading_font = isset( $post_data['stgtk_heading_font'] )
					? $this->sanitize_text( $post_data['stgtk_heading_font'] )
					: '';

				$body_font = isset( $post_data['stgtk_body_font'] )
					? $this->sanitize_text( $post_data['stgtk_body_font'] )
					: '';

				$raw_presets = isset( $post_data['stgtk_typography_presets'] ) && \is_array( $post_data['stgtk_typography_presets'] )
					? $post_data['stgtk_typography_presets']
					: array();

				$sanitized_presets = array();
				foreach ( $raw_presets as $key => $row ) {
					if ( ! \is_array( $row ) ) {
						continue;
					}

					$clean_key = $this->sanitize_text( $key );
					$entry     = array(
						'group'       => isset( $row['group'] ) ? $this->sanitize_key_val( $row['group'] ) : '',
						'index'       => isset( $row['index'] ) && \is_scalar( $row['index'] ) ? (int) $row['index'] : -1,
						'role'        => isset( $row['role'] ) ? $this->sanitize_key_val( $row['role'] ) : 'unchanged',
						'font_family' => isset( $row['font_family'] ) ? $this->sanitize_text( $row['font_family'] ) : '',
						'font_weight' => isset( $row['font_weight'] ) ? $this->sanitize_text( $row['font_weight'] ) : '',
					);

					if ( isset( $row['font_size'] ) && \is_array( $row['font_size'] ) ) {
						$entry['font_size'] = array(
							'size' => isset( $row['font_size']['size'] ) ? $this->sanitize_text( $row['font_size']['size'] ) : '',
							'unit' => isset( $row['font_size']['unit'] ) ? $this->sanitize_text( $row['font_size']['unit'] ) : '',
						);
					}

					$sanitized_presets[ $clean_key ] = $entry;
				}

				$result = $this->get_service()->save_typography(
					array(
						'heading_font' => $heading_font,
						'body_font'    => $body_font,
						'presets'      => $sanitized_presets,
					)
				);

				return array(
					'status'  => $result['ok'] ? 'fonts_saved' : 'error',
					'updated' => (int) $result['updated'],
					'error'   => $result['ok'] ? '' : (string) $result['error'],
					'ramp'    => '',
				);
			}

			if ( Brand_Styles_Page::REVERT_ACTION === $action ) {
				$result = $this->get_service()->revert_snapshot();

				return array(
					'status'  => $result['ok'] ? 'reverted' : 'error',
					'updated' => 0,
					'error'   => $result['ok'] ? '' : (string) $result['error'],
					'ramp'    => '',
				);
			}

			return array(
				'status'  => 'error',
				'updated' => 0,
				'error'   => 'Unknown Brand Styles action.',
				'ramp'    => '',
			);
		}

		/**
		 * Read and delete the current user's Brand Styles flash notice transient once.
		 *
		 * @return array{status: string, updated: int, error: string, ramp: string}|null
		 */
		public static function consume_flash(): ?array {
			if ( ! \function_exists( 'get_transient' ) || ! \function_exists( 'delete_transient' ) ) {
				return null;
			}

			$key   = self::get_flash_key();
			$flash = \get_transient( $key );
			if ( false === $flash ) {
				return null;
			}

			\delete_transient( $key );

			return \is_array( $flash ) ? $flash : null;
		}

		/**
		 * Lazily construct the Brand_Styles_Service instance.
		 *
		 * @return Brand_Styles_Service
		 */
		public function get_service(): Brand_Styles_Service {
			if ( null === $this->service ) {
				$this->service = new Brand_Styles_Service( new Elementor_Kit_Adapter() );
			}

			return $this->service;
		}

		/**
		 * Shared admin-post dispatcher: capability check, nonce check, submission, flash transient, redirect.
		 *
		 * @param string $action Admin-post action name.
		 * @return void
		 */
		private function dispatch_admin_post( string $action ): void {
			$config = $this->get_admin_post_config( $action );

			if ( ! \current_user_can( 'manage_options' ) ) {
				\wp_die( \esc_html( $config['denied_message'] ) );
			}

			\check_admin_referer( $config['nonce_action'], $config['nonce_field'] );

			// phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized
			$raw_post = \wp_unslash( $_POST );
			$flash    = $this->handle_submission( $action, \is_array( $raw_post ) ? $raw_post : array() );

			if ( \function_exists( 'set_transient' ) ) {
				\set_transient( self::get_flash_key(), $flash, self::FLASH_TTL_SECONDS );
			}

			$args = array(
				'page' => Admin_Page::PAGE_SLUG,
				'tab'  => self::TAB_SLUG,
			);
			if ( '' !== $flash['ramp'] ) {
				$args['ramp'] = \rawurlencode( $flash['ramp'] );
			}

			\wp_safe_redirect( \add_query_arg( $args, \admin_url( 'admin.php' ) ) );
			exit;
		}

		/**
		 * Look up nonce and permission error configuration for a supported admin-post action.
		 *
		 * @param string $action Admin-post action name.
		 * @return array{nonce_action: string, nonce_field: string, denied_message: string}
		 */
		private function get_admin_post_config( string $action ): array {
			$map = array(
				Brand_Styles_Page::SAVE_ACTION       => array(
					'nonce_action'   => Brand_Styles_Page::SAVE_NONCE_ACTION,
					'nonce_field'    => Brand_Styles_Page::SAVE_NONCE_FIELD,
					'denied_message' => \function_exists( '__' )
						? \__( 'You do not have permission to edit Brand Styles.', 'stg-toolkit' )
						: 'You do not have permission to edit Brand Styles.',
				),
				Brand_Styles_Page::SAVE_FONTS_ACTION => array(
					'nonce_action'   => Brand_Styles_Page::SAVE_FONTS_NONCE_ACTION,
					'nonce_field'    => Brand_Styles_Page::SAVE_FONTS_NONCE_FIELD,
					'denied_message' => \function_exists( '__' )
						? \__( 'You do not have permission to edit Brand Styles.', 'stg-toolkit' )
						: 'You do not have permission to edit Brand Styles.',
				),
				Brand_Styles_Page::REVERT_ACTION     => array(
					'nonce_action'   => Brand_Styles_Page::REVERT_NONCE_ACTION,
					'nonce_field'    => Brand_Styles_Page::REVERT_NONCE_FIELD,
					'denied_message' => \function_exists( '__' )
						? \__( 'You do not have permission to revert Brand Styles.', 'stg-toolkit' )
						: 'You do not have permission to revert Brand Styles.',
				),
			);

			return $map[ $action ];
		}

		/**
		 * Build the per-user transient key for Brand Styles flash notices.
		 *
		 * @return string
		 */
		private static function get_flash_key(): string {
			$user_id = \function_exists( 'get_current_user_id' ) ? (int) \get_current_user_id() : 0;
			return self::FLASH_TRANSIENT_PREFIX . $user_id;
		}

		/**
		 * Sanitize a scalar value as plain text, working both with and without WordPress loaded.
		 *
		 * @param mixed $value Raw input value.
		 * @return string
		 */
		private function sanitize_text( $value ): string {
			if ( ! \is_scalar( $value ) ) {
				return '';
			}

			$text = (string) $value;
			if ( \function_exists( 'sanitize_text_field' ) ) {
				return \sanitize_text_field( $text );
			}

			$stripped = \strip_tags( $text );
			$cleaned  = (string) \preg_replace( '/[\r\n\t]+/', ' ', $stripped );
			return \trim( $cleaned );
		}

		/**
		 * Sanitize a scalar value as a WordPress key, working both with and without WordPress loaded.
		 *
		 * @param mixed $value Raw input value.
		 * @return string
		 */
		private function sanitize_key_val( $value ): string {
			if ( ! \is_scalar( $value ) ) {
				return '';
			}

			$key = (string) $value;
			if ( \function_exists( 'sanitize_key' ) ) {
				return \sanitize_key( $key );
			}

			return (string) \preg_replace( '/[^a-z0-9_-]/', '', \strtolower( $key ) );
		}

		/**
		 * Lazily construct the Brand_Styles_Page instance.
		 *
		 * @return Brand_Styles_Page
		 */
		private function get_page(): Brand_Styles_Page {
			if ( null === $this->page ) {
				$this->page = new Brand_Styles_Page( $this->get_service() );
			}

			return $this->page;
		}
	}
}

return new Brand_Styles_Module();
