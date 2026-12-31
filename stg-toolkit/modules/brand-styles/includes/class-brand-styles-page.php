<?php
/**
 * WP Admin UI renderer for the Brand Styles module tab.
 *
 * @package STG_Toolkit
 */

namespace STG_Toolkit\Brand_Styles;

/**
 * Renders the Primary Color Ramp editor, Quick Font Editor, and Kit Snapshot revert bar.
 */
class Brand_Styles_Page {
	/**
	 * Admin-post action name for saving the Color Ramp.
	 *
	 * @var string
	 */
	public const SAVE_ACTION = 'stgtk_save_brand_styles';

	/**
	 * Nonce action for saving the Color Ramp.
	 *
	 * @var string
	 */
	public const SAVE_NONCE_ACTION = 'stgtk_save_brand_styles';

	/**
	 * Nonce field name for saving the Color Ramp.
	 *
	 * @var string
	 */
	public const SAVE_NONCE_FIELD = 'stgtk_brand_styles_nonce';

	/**
	 * Admin-post action name for saving Quick Font Editor changes.
	 *
	 * @var string
	 */
	public const SAVE_FONTS_ACTION = 'stgtk_save_brand_fonts';

	/**
	 * Nonce action for saving Quick Font Editor changes.
	 *
	 * @var string
	 */
	public const SAVE_FONTS_NONCE_ACTION = 'stgtk_save_brand_fonts';

	/**
	 * Nonce field name for saving Quick Font Editor changes.
	 *
	 * @var string
	 */
	public const SAVE_FONTS_NONCE_FIELD = 'stgtk_brand_fonts_nonce';

	/**
	 * Admin-post action name for reverting to the latest Kit Snapshot.
	 *
	 * @var string
	 */
	public const REVERT_ACTION = 'stgtk_revert_brand_styles';

	/**
	 * Nonce action for reverting to the latest Kit Snapshot.
	 *
	 * @var string
	 */
	public const REVERT_NONCE_ACTION = 'stgtk_revert_brand_styles';

	/**
	 * Nonce field name for reverting to the latest Kit Snapshot.
	 *
	 * @var string
	 */
	public const REVERT_NONCE_FIELD = 'stgtk_revert_brand_styles_nonce';

	/**
	 * Brand Styles service instance.
	 *
	 * @var Brand_Styles_Service
	 */
	private $service;

	/**
	 * Constructor.
	 *
	 * @param Brand_Styles_Service $service Brand Styles service.
	 */
	public function __construct( Brand_Styles_Service $service ) {
		$this->service = $service;
	}

	/**
	 * Render the Brand Styles tab content.
	 *
	 * @return void
	 */
	public function render(): void {
		echo '<div class="stgtk-brand-styles">';

		$this->render_notices();

		if ( ! $this->service->is_available() ) {
			echo '<div class="notice notice-warning inline"><p>'
				. \esc_html__( 'Elementor or an Active Kit is not available on this site. Activate Elementor and configure Site Settings to edit Brand Styles.', 'stg-toolkit' )
				. '</p></div>';
			echo '</div>';
			return;
		}

		$settings = $this->service->get_kit_settings();
		if ( ! \is_array( $settings ) ) {
			echo '<div class="notice notice-error inline"><p>'
				. \esc_html__( 'Unable to load Active Kit settings.', 'stg-toolkit' )
				. '</p></div>';
			echo '</div>';
			return;
		}

		$snapshot = $this->service->get_snapshot();
		$this->render_snapshot_bar( $snapshot );

		$ramps = $this->service->detect_color_ramps( $settings );

		echo '<section class="stgtk-bs-card" aria-labelledby="stgtk-color-ramp-heading">';
		echo '<h2 id="stgtk-color-ramp-heading">' . \esc_html__( 'Primary Color Ramp', 'stg-toolkit' ) . '</h2>';

		if ( empty( $ramps ) ) {
			echo '<div class="notice notice-info inline"><p>'
				. \esc_html__( 'No complete 11-step Color Ramp (steps 10, 20, 30, 40, 50, 60, 70, 80, 90, 95, 98) was detected in the Active Kit. Add all 11 global colors under a shared prefix (such as primary-10 through primary-98) in Elementor Site Settings.', 'stg-toolkit' )
				. '</p></div>';
		} else {
			$this->render_ramp_editor( $ramps );
		}

		echo '</section>';

		$this->render_font_editor_section( $settings );

		/**
		 * Extension slot for additional Brand Styles sections.
		 *
		 * @param Brand_Styles_Service $service  Brand Styles service instance.
		 * @param array<string, mixed> $settings Current Active Kit settings.
		 */
		if ( \function_exists( 'do_action' ) ) {
			\do_action( 'stgtk_brand_styles_sections', $this->service, $settings );
		}

		echo '</div>';
	}

	/**
	 * Render status notices returned via redirect query parameters.
	 *
	 * @return void
	 */
	private function render_notices(): void {
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended
		$status = isset( $_GET['stgtk_bs_status'] ) ? \sanitize_key( (string) \wp_unslash( $_GET['stgtk_bs_status'] ) ) : '';
		if ( '' === $status ) {
			return;
		}

		if ( 'saved' === $status ) {
			echo '<div class="notice notice-success is-dismissible"><p>'
				. \esc_html__( 'Color Ramp saved to the Active Kit. A Kit Snapshot was captured and Elementor CSS cache was cleared.', 'stg-toolkit' )
				. '</p></div>';
			return;
		}

		if ( 'fonts_saved' === $status ) {
			// phpcs:ignore WordPress.Security.NonceVerification.Recommended
			$updated = isset( $_GET['stgtk_bs_updated'] ) ? (int) $_GET['stgtk_bs_updated'] : 0;
			if ( $updated > 0 ) {
				$message = \sprintf(
					/* translators: %d: Number of updated typography presets. */
					\__( 'Updated %d typography preset(s) in the Active Kit. A Kit Snapshot was captured and Elementor CSS cache was cleared.', 'stg-toolkit' ),
					$updated
				);
			} else {
				$message = \__( 'Typography saved to the Active Kit. A Kit Snapshot was captured and Elementor CSS cache was cleared.', 'stg-toolkit' );
			}
			echo '<div class="notice notice-success is-dismissible"><p>' . \esc_html( $message ) . '</p></div>';
			return;
		}

		if ( 'reverted' === $status ) {
			echo '<div class="notice notice-success is-dismissible"><p>'
				. \esc_html__( 'Active Kit reverted to the previous Kit Snapshot and Elementor CSS cache was cleared.', 'stg-toolkit' )
				. '</p></div>';
			return;
		}

		if ( 'error' === $status ) {
			// phpcs:ignore WordPress.Security.NonceVerification.Recommended
			$message = isset( $_GET['stgtk_bs_error'] ) ? \sanitize_text_field( (string) \wp_unslash( $_GET['stgtk_bs_error'] ) ) : '';
			if ( '' === $message ) {
				$message = \__( 'An error occurred while updating Brand Styles.', 'stg-toolkit' );
			}
			echo '<div class="notice notice-error is-dismissible"><p>' . \esc_html( $message ) . '</p></div>';
		}
	}

	/**
	 * Render the Kit Snapshot status bar and one-click revert button.
	 *
	 * @param array<string, mixed>|null $snapshot Latest stored Kit Snapshot, or null.
	 * @return void
	 */
	private function render_snapshot_bar( ?array $snapshot ): void {
		$has_snapshot = \is_array( $snapshot ) && ( isset( $snapshot['colors'] ) || isset( $snapshot['typography'] ) );
		$created_at   = $has_snapshot && isset( $snapshot['created_at'] ) ? (string) $snapshot['created_at'] : '';
		$display_time = $this->format_snapshot_time( $created_at );

		echo '<div class="stgtk-snapshot-bar">';
		echo '<div class="stgtk-snapshot-info">';
		echo '<strong>' . \esc_html__( 'Kit Snapshot', 'stg-toolkit' ) . '</strong> ';
		if ( $has_snapshot ) {
			echo '<span>' . \esc_html(
				\sprintf(
					/* translators: %s: Snapshot timestamp. */
					\__( 'Last captured: %s', 'stg-toolkit' ),
					$display_time
				)
			) . '</span>';
		} else {
			echo '<span class="description">' . \esc_html__( 'A Kit Snapshot will be saved automatically before your first change.', 'stg-toolkit' ) . '</span>';
		}
		echo '</div>';

		echo '<form method="post" action="' . \esc_url( \admin_url( 'admin-post.php' ) ) . '" class="stgtk-snapshot-form">';
		echo '<input type="hidden" name="action" value="' . \esc_attr( self::REVERT_ACTION ) . '" />';
		\wp_nonce_field( self::REVERT_NONCE_ACTION, self::REVERT_NONCE_FIELD );
		echo '<button type="submit" class="button button-secondary"' . ( $has_snapshot ? '' : ' disabled="disabled"' ) . '>'
			. \esc_html__( 'Revert to Previous Snapshot', 'stg-toolkit' )
			. '</button>';
		echo '</form>';
		echo '</div>';
	}

	/**
	 * Render the interactive Color Ramp editor form.
	 *
	 * @param array<string, array<string, array{bucket: string, index: int, step: string, title: string, _id: string, color: string}>> $ramps Detected complete ramps.
	 * @return void
	 */
	private function render_ramp_editor( array $ramps ): void {
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended
		$requested_prefix = isset( $_GET['ramp'] ) ? \strtolower( \trim( \sanitize_text_field( (string) \wp_unslash( $_GET['ramp'] ) ) ) ) : '';
		$active_prefix    = ( '' !== $requested_prefix && isset( $ramps[ $requested_prefix ] ) )
			? $requested_prefix
			: (string) $this->service->get_primary_ramp_prefix( $ramps );
		$active_ramp      = $ramps[ $active_prefix ];

		$base_hex = $this->service->normalize_hex( $active_ramp['10']['color'] );
		if ( null === $base_hex ) {
			$base_hex = '#0F1724';
		}

		if ( \count( $ramps ) > 1 ) {
			$base_url = \add_query_arg(
				array(
					'page' => 'stg-toolkit',
					'tab'  => 'brand-styles',
				),
				\admin_url( 'admin.php' )
			);
			echo '<form method="get" action="' . \esc_url( \admin_url( 'admin.php' ) ) . '" class="stgtk-ramp-selector">';
			echo '<input type="hidden" name="page" value="stg-toolkit" />';
			echo '<input type="hidden" name="tab" value="brand-styles" />';
			echo '<label for="stgtk-ramp-select"><strong>' . \esc_html__( 'Color Ramp:', 'stg-toolkit' ) . '</strong></label> ';
			echo '<select id="stgtk-ramp-select" name="ramp" data-base-url="' . \esc_url( $base_url ) . '">';
			foreach ( \array_keys( $ramps ) as $prefix ) {
				echo '<option value="' . \esc_attr( $prefix ) . '"' . \selected( $prefix, $active_prefix, false ) . '>'
					. \esc_html( $prefix )
					. '</option>';
			}
			echo '</select> ';
			echo '<noscript><button type="submit" class="button">' . \esc_html__( 'Switch', 'stg-toolkit' ) . '</button></noscript>';
			echo '</form>';
		}

		echo '<form method="post" action="' . \esc_url( \admin_url( 'admin-post.php' ) ) . '" id="stgtk-color-ramp-form" data-ramp-prefix="' . \esc_attr( $active_prefix ) . '">';
		echo '<input type="hidden" name="action" value="' . \esc_attr( self::SAVE_ACTION ) . '" />';
		echo '<input type="hidden" name="stgtk_ramp_prefix" value="' . \esc_attr( $active_prefix ) . '" />';
		\wp_nonce_field( self::SAVE_NONCE_ACTION, self::SAVE_NONCE_FIELD );

		echo '<div class="stgtk-base-controls">';
		echo '<label for="stgtk-base-color-picker"><strong>' . \esc_html__( 'Darkest Shade (10)', 'stg-toolkit' ) . '</strong></label>';
		echo '<div class="stgtk-base-inputs">';
		echo '<input type="color" id="stgtk-base-color-picker" value="' . \esc_attr( $base_hex ) . '" aria-label="' . \esc_attr__( 'Pick darkest shade 10 color', 'stg-toolkit' ) . '" />';
		echo '<input type="text" id="stgtk-base-color-hex" class="regular-text stgtk-hex-input" value="' . \esc_attr( $base_hex ) . '" maxlength="7" autocomplete="off" spellcheck="false" aria-label="' . \esc_attr__( 'Darkest shade 10 hex value', 'stg-toolkit' ) . '" />';
		echo '<button type="button" class="button" id="stgtk-reset-overrides">' . \esc_html__( 'Reset Overrides', 'stg-toolkit' ) . '</button>';
		echo '</div>';
		echo '<p class="description">' . \esc_html(
			\sprintf(
				/* translators: %s: Active ramp prefix. */
				\__( 'Editing %s (11 tokens). Changing step 10 regenerates the full ramp while preserving manual overrides until reset.', 'stg-toolkit' ),
				$active_prefix
			)
		) . '</p>';
		echo '</div>';

		echo '<div class="stgtk-swatch-grid" role="list">';
		foreach ( Brand_Styles_Service::RAMP_STEPS as $step ) {
			$token      = $active_ramp[ $step ];
			$normalized = $this->service->normalize_hex( $token['color'] );
			$color_val  = null !== $normalized ? $normalized : '#000000';
			$input_id   = 'stgtk-step-input-' . $step;
			$is_light   = (int) $step >= 60;
			$chip_class = 'stgtk-swatch-preview' . ( $is_light ? ' is-light-step' : ' is-dark-step' );

			echo '<div class="stgtk-swatch-card" role="listitem" data-step="' . \esc_attr( $step ) . '">';
			echo '<div class="' . \esc_attr( $chip_class ) . '" data-swatch-preview="' . \esc_attr( $step ) . '" style="background-color: ' . \esc_attr( $color_val ) . ';">';
			echo '<span class="stgtk-swatch-step">' . \esc_html( $step ) . '</span>';
			echo '</div>';
			echo '<div class="stgtk-swatch-meta">';
			echo '<label class="stgtk-swatch-title" for="' . \esc_attr( $input_id ) . '">' . \esc_html( $token['title'] ) . '</label>';
			echo '<input type="text" id="' . \esc_attr( $input_id ) . '" name="stgtk_steps[' . \esc_attr( $step ) . ']" class="stgtk-hex-input stgtk-step-hex" data-step="' . \esc_attr( $step ) . '" value="' . \esc_attr( $color_val ) . '" maxlength="7" autocomplete="off" spellcheck="false" required="required" />';
			echo '</div>';
			echo '</div>';
		}
		echo '</div>';

		echo '<p class="submit stgtk-save-row">';
		echo '<button type="submit" class="button button-primary">' . \esc_html__( 'Save Color Ramp', 'stg-toolkit' ) . '</button>';
		echo '</p>';
		echo '</form>';
	}

	/**
	 * Render the Quick Font Editor section for Active Kit typography presets.
	 *
	 * @param array<string, mixed> $settings Current Active Kit settings.
	 * @return void
	 */
	private function render_font_editor_section( array $settings ): void {
		$presets = $this->service->get_typography_presets( $settings );

		echo '<section class="stgtk-bs-card" aria-labelledby="stgtk-quick-fonts-heading">';
		echo '<h2 id="stgtk-quick-fonts-heading">' . \esc_html__( 'Quick Font Editor', 'stg-toolkit' ) . '</h2>';

		if ( empty( $presets ) ) {
			echo '<div class="notice notice-info inline"><p>'
				. \esc_html__( 'No Global Typography presets were found in the Active Kit. Configure typography presets in Elementor Site Settings to edit fonts here.', 'stg-toolkit' )
				. '</p></div>';
			echo '</section>';
			return;
		}

		$available_fonts = $this->service->get_available_fonts();
		$font_groups     = $this->build_font_groups( $available_fonts, $presets );

		echo '<p class="description stgtk-fonts-intro">'
			. \esc_html__( 'Assign a bulk Heading Font and Body Font across your Active Kit typography presets. Presets marked Unchanged are left strictly untouched. Open Overrides on any row for per-preset font, weight, or size tweaks.', 'stg-toolkit' )
			. '</p>';

		echo '<form method="post" action="' . \esc_url( \admin_url( 'admin-post.php' ) ) . '" id="stgtk-quick-fonts-form">';
		echo '<input type="hidden" name="action" value="' . \esc_attr( self::SAVE_FONTS_ACTION ) . '" />';
		\wp_nonce_field( self::SAVE_FONTS_NONCE_ACTION, self::SAVE_FONTS_NONCE_FIELD );

		echo '<div class="stgtk-bulk-fonts">';
		echo '<div class="stgtk-bulk-font-field">';
		echo '<label for="stgtk-heading-font"><strong>' . \esc_html__( 'Heading Font', 'stg-toolkit' ) . '</strong></label>';
		echo '<select id="stgtk-heading-font" name="stgtk_heading_font" class="stgtk-font-select">';
		echo '<option value="">' . \esc_html__( '— Keep current —', 'stg-toolkit' ) . '</option>';
		$this->render_font_optgroups( $font_groups );
		echo '</select>';
		echo '</div>';

		echo '<div class="stgtk-bulk-font-field">';
		echo '<label for="stgtk-body-font"><strong>' . \esc_html__( 'Body Font', 'stg-toolkit' ) . '</strong></label>';
		echo '<select id="stgtk-body-font" name="stgtk_body_font" class="stgtk-font-select">';
		echo '<option value="">' . \esc_html__( '— Keep current —', 'stg-toolkit' ) . '</option>';
		$this->render_font_optgroups( $font_groups );
		echo '</select>';
		echo '</div>';
		echo '</div>';

		echo '<div class="stgtk-fonts-table-wrap">';
		echo '<table class="wp-list-table widefat fixed striped stgtk-fonts-table">';
		echo '<thead><tr>';
		echo '<th scope="col" class="stgtk-col-preset">' . \esc_html__( 'Preset', 'stg-toolkit' ) . '</th>';
		echo '<th scope="col" class="stgtk-col-role">' . \esc_html__( 'Role', 'stg-toolkit' ) . '</th>';
		echo '<th scope="col" class="stgtk-col-current">' . \esc_html__( 'Current Font &amp; Preview', 'stg-toolkit' ) . '</th>';
		echo '<th scope="col" class="stgtk-col-overrides">' . \esc_html__( 'Overrides', 'stg-toolkit' ) . '</th>';
		echo '</tr></thead>';
		echo '<tbody>';

		foreach ( $presets as $preset ) {
			$row_key      = $preset['group'] . ':' . $preset['index'];
			$field_prefix = 'stgtk_typography_presets[' . $row_key . ']';
			$is_system    = 'system_typography' === $preset['group'];
			$group_label  = $is_system ? \__( 'System', 'stg-toolkit' ) : \__( 'Custom', 'stg-toolkit' );
			$group_class  = $is_system ? 'is-system' : 'is-custom';
			$title_label  = '' !== \trim( $preset['title'] ) ? $preset['title'] : $preset['_id'];
			$current_font = '' !== $preset['font_family'] ? $preset['font_family'] : \__( '(inherit)', 'stg-toolkit' );
			$size_val     = isset( $preset['font_size']['size'] ) ? (string) $preset['font_size']['size'] : '';
			$size_unit    = isset( $preset['font_size']['unit'] ) ? (string) $preset['font_size']['unit'] : 'px';
			$row_class    = 'stgtk-font-row' . ( 'unchanged' === $preset['role'] ? ' is-unchanged' : '' );

			$meta_parts = array();
			if ( '' !== $preset['font_weight'] ) {
				$meta_parts[] = $preset['font_weight'];
			}
			if ( '' !== $size_val ) {
				$meta_parts[] = $size_val . $size_unit;
			}

			echo '<tr class="' . \esc_attr( $row_class ) . '" data-current-font="' . \esc_attr( $preset['font_family'] ) . '" data-current-weight="' . \esc_attr( $preset['font_weight'] ) . '" data-current-size="' . \esc_attr( $size_val ) . '" data-current-unit="' . \esc_attr( $size_unit ) . '">';

			echo '<td class="stgtk-col-preset">';
			echo '<input type="hidden" name="' . \esc_attr( $field_prefix . '[group]' ) . '" value="' . \esc_attr( $preset['group'] ) . '" />';
			echo '<input type="hidden" name="' . \esc_attr( $field_prefix . '[index]' ) . '" value="' . \esc_attr( (string) $preset['index'] ) . '" />';
			echo '<strong class="stgtk-preset-title">' . \esc_html( $title_label ) . '</strong> ';
			echo '<span class="stgtk-group-badge ' . \esc_attr( $group_class ) . '">' . \esc_html( $group_label ) . '</span>';
			echo '</td>';

			echo '<td class="stgtk-col-role">';
			echo '<label class="screen-reader-text" for="stgtk-role-' . \esc_attr( \str_replace( ':', '-', $row_key ) ) . '">'
				. \esc_html(
					\sprintf(
						/* translators: %s: Preset title. */
						\__( 'Role for %s', 'stg-toolkit' ),
						$title_label
					)
				)
				. '</label>';
			echo '<select id="stgtk-role-' . \esc_attr( \str_replace( ':', '-', $row_key ) ) . '" name="' . \esc_attr( $field_prefix . '[role]' ) . '" class="stgtk-font-role-select">';
			echo '<option value="heading"' . \selected( $preset['role'], 'heading', false ) . '>' . \esc_html__( 'Heading', 'stg-toolkit' ) . '</option>';
			echo '<option value="body"' . \selected( $preset['role'], 'body', false ) . '>' . \esc_html__( 'Body', 'stg-toolkit' ) . '</option>';
			echo '<option value="unchanged"' . \selected( $preset['role'], 'unchanged', false ) . '>' . \esc_html__( 'Unchanged', 'stg-toolkit' ) . '</option>';
			echo '</select>';
			echo '</td>';

			echo '<td class="stgtk-col-current">';
			echo '<span class="stgtk-font-current">' . \esc_html( $current_font ) . '</span>';
			if ( ! empty( $meta_parts ) ) {
				echo ' <span class="stgtk-font-meta">(' . \esc_html( \implode( ', ', $meta_parts ) ) . ')</span>';
			}
			echo '<div class="stgtk-font-preview-next" data-preview-font="" aria-live="polite"></div>';
			echo '</td>';

			echo '<td class="stgtk-col-overrides">';
			echo '<details class="stgtk-font-overrides">';
			echo '<summary>' . \esc_html__( 'Customize', 'stg-toolkit' ) . ' <span class="stgtk-override-count" hidden="hidden"></span></summary>';
			echo '<div class="stgtk-override-fields">';

			echo '<label class="stgtk-override-label">';
			echo '<span>' . \esc_html__( 'Font Family', 'stg-toolkit' ) . '</span>';
			echo '<select name="' . \esc_attr( $field_prefix . '[font_family]' ) . '" class="stgtk-font-family-override">';
			echo '<option value="">' . \esc_html__( '— Use role font —', 'stg-toolkit' ) . '</option>';
			$this->render_font_optgroups( $font_groups );
			echo '</select>';
			echo '</label>';

			echo '<label class="stgtk-override-label">';
			echo '<span>' . \esc_html__( 'Weight', 'stg-toolkit' ) . '</span>';
			echo '<select name="' . \esc_attr( $field_prefix . '[font_weight]' ) . '" class="stgtk-font-weight-override">';
			echo '<option value="">' . \esc_html__( '— Keep current —', 'stg-toolkit' ) . '</option>';
			foreach ( Brand_Styles_Service::FONT_WEIGHTS as $weight ) {
				echo '<option value="' . \esc_attr( $weight ) . '">' . \esc_html( $weight ) . '</option>';
			}
			echo '</select>';
			echo '</label>';

			echo '<label class="stgtk-override-label">';
			echo '<span>' . \esc_html__( 'Size', 'stg-toolkit' ) . '</span>';
			echo '<span class="stgtk-size-override">';
			echo '<input type="number" name="' . \esc_attr( $field_prefix . '[font_size][size]' ) . '" class="small-text stgtk-font-size-override" step="any" min="0" placeholder="' . \esc_attr( '' !== $size_val ? $size_val : '16' ) . '" />';
			echo '<select name="' . \esc_attr( $field_prefix . '[font_size][unit]' ) . '" class="stgtk-font-unit-override">';
			foreach ( Brand_Styles_Service::FONT_SIZE_UNITS as $unit ) {
				echo '<option value="' . \esc_attr( $unit ) . '"' . \selected( $size_unit, $unit, false ) . '>' . \esc_html( $unit ) . '</option>';
			}
			echo '</select>';
			echo '</span>';
			echo '</label>';

			echo '</div>';
			echo '</details>';
			echo '</td>';

			echo '</tr>';
		}

		echo '</tbody>';
		echo '</table>';
		echo '</div>';

		echo '<p class="submit stgtk-save-row">';
		echo '<button type="submit" class="button button-primary">' . \esc_html__( 'Save Typography', 'stg-toolkit' ) . '</button>';
		echo '</p>';
		echo '</form>';
		echo '</section>';
	}

	/**
	 * Build labeled font optgroups including any fonts currently referenced in the Active Kit.
	 *
	 * @param array<string, array<int, string>>  $available_fonts Grouped fonts from kit adapter.
	 * @param array<int, array<string, mixed>>   $presets         Normalized typography presets.
	 * @return array<string, array<int, string>>
	 */
	private function build_font_groups( array $available_fonts, array $presets ): array {
		$google = isset( $available_fonts['google'] ) && \is_array( $available_fonts['google'] ) ? $available_fonts['google'] : array();
		$system = isset( $available_fonts['system'] ) && \is_array( $available_fonts['system'] ) ? $available_fonts['system'] : array();
		$custom = isset( $available_fonts['custom'] ) && \is_array( $available_fonts['custom'] ) ? $available_fonts['custom'] : array();

		$known = array();
		foreach ( \array_merge( $google, $system, $custom ) as $font ) {
			$known[ \strtolower( \trim( (string) $font ) ) ] = true;
		}

		$active_only = array();
		foreach ( $presets as $preset ) {
			$family = isset( $preset['font_family'] ) ? \trim( (string) $preset['font_family'] ) : '';
			$key    = \strtolower( $family );
			if ( '' !== $family && ! isset( $known[ $key ] ) ) {
				$known[ $key ] = true;
				$active_only[] = $family;
			}
		}

		\sort( $active_only, SORT_NATURAL | SORT_FLAG_CASE );

		$groups = array();
		if ( ! empty( $custom ) ) {
			$groups[ \__( 'Custom Fonts', 'stg-toolkit' ) ] = $custom;
		}
		if ( ! empty( $google ) ) {
			$groups[ \__( 'Google Fonts', 'stg-toolkit' ) ] = $google;
		}
		if ( ! empty( $system ) ) {
			$groups[ \__( 'System Fonts', 'stg-toolkit' ) ] = $system;
		}
		if ( ! empty( $active_only ) ) {
			$groups[ \__( 'In Active Kit', 'stg-toolkit' ) ] = $active_only;
		}

		return $groups;
	}

	/**
	 * Render <optgroup> elements for grouped font selects.
	 *
	 * @param array<string, array<int, string>> $font_groups Labeled font lists.
	 * @return void
	 */
	private function render_font_optgroups( array $font_groups ): void {
		foreach ( $font_groups as $label => $fonts ) {
			echo '<optgroup label="' . \esc_attr( $label ) . '">';
			foreach ( $fonts as $font ) {
				echo '<option value="' . \esc_attr( $font ) . '">' . \esc_html( $font ) . '</option>';
			}
			echo '</optgroup>';
		}
	}

	/**
	 * Format an ISO 8601 GMT timestamp for display in WP Admin.
	 *
	 * @param string $iso_timestamp ISO timestamp string.
	 * @return string
	 */
	private function format_snapshot_time( string $iso_timestamp ): string {
		if ( '' === $iso_timestamp ) {
			return \__( 'Unknown time', 'stg-toolkit' );
		}

		$timestamp = \strtotime( $iso_timestamp );
		if ( false === $timestamp ) {
			return $iso_timestamp;
		}

		if ( \function_exists( 'wp_date' ) && \function_exists( 'get_option' ) ) {
			$format = (string) \get_option( 'date_format', 'Y-m-d' ) . ' ' . (string) \get_option( 'time_format', 'H:i' );
			return \wp_date( $format, $timestamp );
		}

		return \gmdate( 'Y-m-d H:i', $timestamp ) . ' UTC';
	}
}
