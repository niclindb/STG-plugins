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

require_once __DIR__ . '/includes/interface-kit-adapter.php';
require_once __DIR__ . '/includes/class-elementor-kit-adapter.php';
require_once __DIR__ . '/includes/class-brand-styles-service.php';
require_once __DIR__ . '/includes/class-brand-styles-page.php';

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
		\add_action( 'admin_enqueue_scripts', array( $this, 'enqueue_admin_assets' ) );
		\add_action( 'admin_post_' . Brand_Styles_Page::SAVE_ACTION, array( $this, 'handle_save_color_ramp' ) );
		\add_action( 'admin_post_' . Brand_Styles_Page::SAVE_FONTS_ACTION, array( $this, 'handle_save_brand_fonts' ) );
		\add_action( 'admin_post_' . Brand_Styles_Page::REVERT_ACTION, array( $this, 'handle_revert_snapshot' ) );
	}

	/**
	 * Register the Brand Styles tab on the STG Toolkit admin shell at priority 10.
	 *
	 * @param Admin_Page $admin_page Admin page shell instance.
	 * @return void
	 */
	public function register_admin_tab( Admin_Page $admin_page ): void {
		$admin_page->register_tab(
			self::TAB_SLUG,
			$this->get_title(),
			array( $this, 'render_admin_tab' ),
			self::TAB_PRIORITY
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
	 * Enqueue module CSS and JS strictly on the STG Toolkit admin screen.
	 *
	 * @param string $hook_suffix Current WP Admin screen hook suffix.
	 * @return void
	 */
	public function enqueue_admin_assets( string $hook_suffix = '' ): void {
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended
		$current_page = isset( $_GET['page'] ) ? (string) \wp_unslash( $_GET['page'] ) : '';
		if ( 'toplevel_page_' . Admin_Page::PAGE_SLUG !== $hook_suffix && Admin_Page::PAGE_SLUG !== $current_page ) {
			return;
		}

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
		if ( ! \current_user_can( 'manage_options' ) ) {
			\wp_die( \esc_html__( 'You do not have permission to edit Brand Styles.', 'stg-toolkit' ) );
		}

		\check_admin_referer( Brand_Styles_Page::SAVE_NONCE_ACTION, Brand_Styles_Page::SAVE_NONCE_FIELD );

		$prefix = isset( $_POST['stgtk_ramp_prefix'] )
			? \sanitize_text_field( (string) \wp_unslash( $_POST['stgtk_ramp_prefix'] ) )
			: '';

		$raw_steps = isset( $_POST['stgtk_steps'] ) && \is_array( $_POST['stgtk_steps'] )
			// phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized
			? \wp_unslash( $_POST['stgtk_steps'] )
			: array();

		$step_map = array();
		foreach ( Brand_Styles_Service::RAMP_STEPS as $step ) {
			if ( isset( $raw_steps[ $step ] ) ) {
				$step_map[ $step ] = \sanitize_text_field( (string) $raw_steps[ $step ] );
			}
		}

		$result = $this->get_service()->save_color_ramp( $prefix, $step_map );

		$args = array(
			'page' => Admin_Page::PAGE_SLUG,
			'tab'  => self::TAB_SLUG,
		);
		if ( '' !== $prefix ) {
			$args['ramp'] = $prefix;
		}

		if ( $result['ok'] ) {
			$args['stgtk_bs_status'] = 'saved';
		} else {
			$args['stgtk_bs_status'] = 'error';
			$args['stgtk_bs_error']  = $result['error'];
		}

		\wp_safe_redirect( \add_query_arg( $args, \admin_url( 'admin.php' ) ) );
		exit;
	}

	/**
	 * Handle nonce-protected Quick Font Editor save requests.
	 *
	 * @return void
	 */
	public function handle_save_brand_fonts(): void {
		if ( ! \current_user_can( 'manage_options' ) ) {
			\wp_die( \esc_html__( 'You do not have permission to edit Brand Styles.', 'stg-toolkit' ) );
		}

		\check_admin_referer( Brand_Styles_Page::SAVE_FONTS_NONCE_ACTION, Brand_Styles_Page::SAVE_FONTS_NONCE_FIELD );

		$heading_font = isset( $_POST['stgtk_heading_font'] )
			? \sanitize_text_field( (string) \wp_unslash( $_POST['stgtk_heading_font'] ) )
			: '';

		$body_font = isset( $_POST['stgtk_body_font'] )
			? \sanitize_text_field( (string) \wp_unslash( $_POST['stgtk_body_font'] ) )
			: '';

		$raw_presets = isset( $_POST['stgtk_typography_presets'] ) && \is_array( $_POST['stgtk_typography_presets'] )
			// phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized
			? \wp_unslash( $_POST['stgtk_typography_presets'] )
			: array();

		$sanitized_presets = array();
		foreach ( $raw_presets as $key => $row ) {
			if ( ! \is_array( $row ) ) {
				continue;
			}

			$clean_key = \sanitize_text_field( (string) $key );
			$entry     = array(
				'group'       => isset( $row['group'] ) ? \sanitize_key( (string) $row['group'] ) : '',
				'index'       => isset( $row['index'] ) ? (int) $row['index'] : -1,
				'role'        => isset( $row['role'] ) ? \sanitize_key( (string) $row['role'] ) : 'unchanged',
				'font_family' => isset( $row['font_family'] ) ? \sanitize_text_field( (string) $row['font_family'] ) : '',
				'font_weight' => isset( $row['font_weight'] ) ? \sanitize_text_field( (string) $row['font_weight'] ) : '',
			);

			if ( isset( $row['font_size'] ) && \is_array( $row['font_size'] ) ) {
				$entry['font_size'] = array(
					'size' => isset( $row['font_size']['size'] ) ? \sanitize_text_field( (string) $row['font_size']['size'] ) : '',
					'unit' => isset( $row['font_size']['unit'] ) ? \sanitize_text_field( (string) $row['font_size']['unit'] ) : '',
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

		$args = array(
			'page' => Admin_Page::PAGE_SLUG,
			'tab'  => self::TAB_SLUG,
		);

		if ( $result['ok'] ) {
			$args['stgtk_bs_status']  = 'fonts_saved';
			$args['stgtk_bs_updated'] = (int) $result['updated'];
		} else {
			$args['stgtk_bs_status'] = 'error';
			$args['stgtk_bs_error']  = $result['error'];
		}

		\wp_safe_redirect( \add_query_arg( $args, \admin_url( 'admin.php' ) ) );
		exit;
	}

	/**
	 * Handle nonce-protected Kit Snapshot revert requests.
	 *
	 * @return void
	 */
	public function handle_revert_snapshot(): void {
		if ( ! \current_user_can( 'manage_options' ) ) {
			\wp_die( \esc_html__( 'You do not have permission to revert Brand Styles.', 'stg-toolkit' ) );
		}

		\check_admin_referer( Brand_Styles_Page::REVERT_NONCE_ACTION, Brand_Styles_Page::REVERT_NONCE_FIELD );

		$result = $this->get_service()->revert_snapshot();

		$args = array(
			'page' => Admin_Page::PAGE_SLUG,
			'tab'  => self::TAB_SLUG,
		);

		if ( $result['ok'] ) {
			$args['stgtk_bs_status'] = 'reverted';
		} else {
			$args['stgtk_bs_status'] = 'error';
			$args['stgtk_bs_error']  = $result['error'];
		}

		\wp_safe_redirect( \add_query_arg( $args, \admin_url( 'admin.php' ) ) );
		exit;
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

return new Brand_Styles_Module();
