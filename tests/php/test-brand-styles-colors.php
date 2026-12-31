<?php
/**
 * Unit tests for Brand Styles color ramp detection, in-place Kit updates, Kit Snapshot revert,
 * editor state, contrast tone, and Brand_Styles_Module submission handling.
 *
 * @package STG_Toolkit
 */

declare( strict_types=1 );

if ( ! defined( 'ABSPATH' ) ) {
	define( 'ABSPATH', dirname( __DIR__, 2 ) . '/' );
}

$plugin_dir = dirname( __DIR__, 2 ) . '/stg-toolkit';
$brand_dir  = $plugin_dir . '/modules/brand-styles';

require_once $plugin_dir . '/includes/interface-module.php';
require_once $plugin_dir . '/includes/class-module-manager.php';
require_once $plugin_dir . '/includes/class-admin-page.php';
require_once $brand_dir . '/module.php';
require_once __DIR__ . '/helpers/class-fake-kit-adapter.php';

use STG_Toolkit\Brand_Styles\Brand_Styles_Module;
use STG_Toolkit\Brand_Styles\Brand_Styles_Page;
use STG_Toolkit\Brand_Styles\Brand_Styles_Service;

/**
 * Helper to build an 11-step Elementor global color array.
 *
 * @param string $prefix    Color title prefix (e.g. 'primary' or 'cornflower').
 * @param string $id_prefix ID prefix.
 * @return array<int, array<string, string>>
 */
function stgtk_make_ramp_tokens( string $prefix, string $id_prefix = 'tok' ): array {
	$colors = array(
		'10' => '#0F1724',
		'20' => '#1F2D47',
		'30' => '#2E436B',
		'40' => '#3E5A8E',
		'50' => '#4D71B1',
		'60' => '#718DC1',
		'70' => '#94A9D0',
		'80' => '#B8C6E0',
		'90' => '#DBE2EF',
		'95' => '#EDF1F7',
		'98' => '#F8F9FC',
	);

	$tokens = array();
	foreach ( $colors as $step => $hex ) {
		$tokens[] = array(
			'_id'   => $id_prefix . '_' . $step,
			'title' => $prefix . '-' . $step,
			'color' => $hex,
		);
	}

	return $tokens;
}

/**
 * Helper to build a full step=>hex map for saving.
 *
 * @return array<string, string>
 */
function stgtk_make_new_hex_map(): array {
	return array(
		'10' => '#031d30',
		'20' => '#063B60',
		'30' => '#095890',
		'40' => '#0C75C0',
		'50' => '#0F93F0',
		'60' => '#5EA2D4',
		'70' => '#92B7D3',
		'80' => '#B7CFE1',
		'90' => '#DBE7F0',
		'95' => '#EDF3F8',
		'98' => '#F8FAFC',
	);
}

stgtk_test(
	'detects complete 11-step ramps for primary-* and cornflower-* prefixes and ignores incomplete ramps',
	function (): void {
		$incomplete = stgtk_make_ramp_tokens( 'accent', 'acc' );
		array_pop( $incomplete ); // Remove step 98.

		$custom_colors = array_merge(
			stgtk_make_ramp_tokens( 'cornflower', 'corn' ),
			$incomplete,
			array(
				array(
					'_id'   => 'brand_gold',
					'title' => 'Brand Gold',
					'color' => '#C99B3B',
				),
			)
		);

		$adapter = new STGTK_Fake_Kit_Adapter(
			array(
				'system_colors' => array(
					array(
						'_id'   => 'primary',
						'title' => 'Primary',
						'color' => '#111111',
					),
				),
				'custom_colors' => $custom_colors,
			)
		);

		$service = new Brand_Styles_Service( $adapter );
		$ramps   = $service->detect_color_ramps();

		stgtk_assert_same( array( 'cornflower' ), array_keys( $ramps ) );
		stgtk_assert_same( Brand_Styles_Service::RAMP_STEPS, array_map( 'strval', array_keys( $ramps['cornflower'] ) ) );
		stgtk_assert_same( 'cornflower', $service->get_primary_ramp_prefix( $ramps ) );
		stgtk_assert_same( 'cornflower-10', $ramps['cornflower']['10']['title'] );
		stgtk_assert_same( 'corn_98', $ramps['cornflower']['98']['_id'] );
	}
);

stgtk_test(
	'prefers primary-* ramp when multiple 11-step ramps exist',
	function (): void {
		$adapter = new STGTK_Fake_Kit_Adapter(
			array(
				'system_colors' => array(),
				'custom_colors' => array_merge(
					stgtk_make_ramp_tokens( 'cornflower', 'corn' ),
					stgtk_make_ramp_tokens( 'Primary', 'prim' ),
					stgtk_make_ramp_tokens( 'alpha', 'alp' )
				),
			)
		);

		$service = new Brand_Styles_Service( $adapter );
		$ramps   = $service->detect_color_ramps();

		stgtk_assert_same( array( 'primary', 'alpha', 'cornflower' ), array_keys( $ramps ) );
		stgtk_assert_same( 'primary', $service->get_primary_ramp_prefix( $ramps ) );
	}
);

stgtk_test(
	'get_editor_state exposes complete UI payload without raw settings and handles unavailable adapters',
	function (): void {
		$adapter = new STGTK_Fake_Kit_Adapter(
			array(
				'system_colors'     => array(),
				'custom_colors'     => array_merge(
					stgtk_make_ramp_tokens( 'cornflower', 'corn' ),
					stgtk_make_ramp_tokens( 'primary', 'prim' )
				),
				'system_typography' => array(
					array(
						'_id'                    => 'primary',
						'title'                  => 'Primary',
						'typography_font_family' => 'Montserrat',
					),
				),
				'custom_typography' => array(),
			)
		);
		$adapter->snapshot = array( 'created_at' => '2026-01-01T00:00:00+00:00' );

		$service = new Brand_Styles_Service( $adapter );
		$state   = $service->get_editor_state( 'CORNFLOWER' );

		stgtk_assert_true( $state['available'] );
		stgtk_assert_same( 'cornflower', $state['active_ramp'] );
		stgtk_assert_same( array( 'primary', 'cornflower' ), array_keys( $state['ramps'] ) );
		stgtk_assert_same( 1, count( $state['typography_presets'] ) );
		stgtk_assert_same( $adapter->available_fonts, $state['available_fonts'] );
		stgtk_assert_same( $adapter->snapshot, $state['snapshot'] );

		$fallback_state = $service->get_editor_state( 'missing' );
		stgtk_assert_same( 'primary', $fallback_state['active_ramp'] );

		$adapter->available = false;
		$unavail_state      = $service->get_editor_state();
		stgtk_assert_false( $unavail_state['available'] );
		stgtk_assert_same( array(), $unavail_state['ramps'] );
		stgtk_assert_same( null, $unavail_state['active_ramp'] );
	}
);

stgtk_test(
	'get_contrast_tone uses sRGB relative luminance threshold > 0.58 matching JS',
	function (): void {
		stgtk_assert_same( 'dark', Brand_Styles_Service::get_contrast_tone( '#0F1724' ) );
		stgtk_assert_same( 'dark', Brand_Styles_Service::get_contrast_tone( '#4D71B1' ) );
		stgtk_assert_same( 'light', Brand_Styles_Service::get_contrast_tone( '#94A9D0' ) );
		stgtk_assert_same( 'light', Brand_Styles_Service::get_contrast_tone( '#F8F9FC' ) );
		stgtk_assert_same( 'light', Brand_Styles_Service::get_contrast_tone( '#fff' ) );
		stgtk_assert_same( 'dark', Brand_Styles_Service::get_contrast_tone( 'invalid' ) );
	}
);

stgtk_test(
	'saves color ramp in place preserving token title, _id, array order, and unrelated colors',
	function (): void {
		$initial_custom = array_merge(
			array(
				array(
					'_id'   => 'keep_first',
					'title' => 'Alert Red',
					'color' => '#CC2222',
				),
			),
			stgtk_make_ramp_tokens( 'cornflower', 'corn' ),
			array(
				array(
					'_id'   => 'keep_last',
					'title' => 'Muted Gray',
					'color' => '#777777',
				),
			)
		);

		$initial_system = array(
			array(
				'_id'   => 'secondary',
				'title' => 'Secondary',
				'color' => '#445566',
			),
		);

		$initial_typography = array(
			array(
				'_id'                    => 'primary',
				'title'                  => 'Primary',
				'typography_font_family' => 'Georgia',
			),
		);

		$adapter = new STGTK_Fake_Kit_Adapter(
			array(
				'system_colors'     => $initial_system,
				'custom_colors'     => $initial_custom,
				'system_typography' => $initial_typography,
				'custom_typography' => array(),
			)
		);

		$service = new Brand_Styles_Service( $adapter );
		$new_map = stgtk_make_new_hex_map();
		$result  = $service->save_color_ramp( 'cornflower', $new_map );

		stgtk_assert_true( $result['ok'], 'Expected save_color_ramp to succeed: ' . $result['error'] );
		stgtk_assert_same( 11, $result['updated'] );
		stgtk_assert_true( '' !== $result['snapshot_at'] );
		stgtk_assert_same( 1, $adapter->save_snapshot_calls );
		stgtk_assert_same( 1, $adapter->save_kit_calls );
		stgtk_assert_same( 1, $adapter->clear_cache_calls );

		// Verify exact order, _id, title, and untouched colors.
		$saved_custom = $adapter->settings['custom_colors'];
		stgtk_assert_same( count( $initial_custom ), count( $saved_custom ) );
		stgtk_assert_same( $initial_custom[0], $saved_custom[0] );
		stgtk_assert_same( $initial_custom[12], $saved_custom[12] );
		stgtk_assert_same( $initial_system, $adapter->settings['system_colors'] );

		foreach ( Brand_Styles_Service::RAMP_STEPS as $idx => $step ) {
			$pos = $idx + 1;
			stgtk_assert_same( $initial_custom[ $pos ]['_id'], $saved_custom[ $pos ]['_id'] );
			stgtk_assert_same( $initial_custom[ $pos ]['title'], $saved_custom[ $pos ]['title'] );
			stgtk_assert_same( strtoupper( $new_map[ $step ] ), $saved_custom[ $pos ]['color'] );
		}
	}
);

stgtk_test(
	'captures Kit Snapshot before write, reverts exact prior colors and typography, and flushes cache on both',
	function (): void {
		$initial_settings = array(
			'system_colors'     => array(
				array( '_id' => 'primary', 'title' => 'Primary', 'color' => '#112233' ),
			),
			'custom_colors'     => stgtk_make_ramp_tokens( 'primary', 'p' ),
			'system_typography' => array(
				array( '_id' => 'text', 'title' => 'Text', 'typography_font_family' => 'Open Sans' ),
			),
			'custom_typography' => array(
				array( '_id' => 'eyebrow', 'title' => 'Eyebrow', 'typography_font_family' => 'Inter' ),
			),
			'container_width'   => array( 'size' => 1200, 'unit' => 'px' ),
		);

		$adapter = new STGTK_Fake_Kit_Adapter( $initial_settings );
		$service = new Brand_Styles_Service( $adapter );

		$save_result = $service->save_color_ramp( 'primary', stgtk_make_new_hex_map() );
		stgtk_assert_true( $save_result['ok'] );
		stgtk_assert_same( 1, $adapter->clear_cache_calls );

		// Snapshot contains exact pre-save colors and typography.
		stgtk_assert_same( $initial_settings['system_colors'], $adapter->snapshot['colors']['system_colors'] );
		stgtk_assert_same( $initial_settings['custom_colors'], $adapter->snapshot['colors']['custom_colors'] );
		stgtk_assert_same( $initial_settings['system_typography'], $adapter->snapshot['typography']['system_typography'] );
		stgtk_assert_same( $initial_settings['custom_typography'], $adapter->snapshot['typography']['custom_typography'] );
		stgtk_assert_true( is_string( $adapter->snapshot['created_at'] ) && '' !== $adapter->snapshot['created_at'] );

		// Simulate unrelated typography change after save; revert restores snapshot while keeping extra keys.
		$adapter->settings['system_typography'][0]['typography_font_family'] = 'Comic Sans MS';

		$revert_result = $service->revert_snapshot();
		stgtk_assert_true( $revert_result['ok'], 'Expected revert_snapshot to succeed: ' . $revert_result['error'] );
		stgtk_assert_same( 2, $adapter->clear_cache_calls );
		stgtk_assert_same( $initial_settings['system_colors'], $adapter->settings['system_colors'] );
		stgtk_assert_same( $initial_settings['custom_colors'], $adapter->settings['custom_colors'] );
		stgtk_assert_same( $initial_settings['system_typography'], $adapter->settings['system_typography'] );
		stgtk_assert_same( $initial_settings['custom_typography'], $adapter->settings['custom_typography'] );
		stgtk_assert_same( $initial_settings['container_width'], $adapter->settings['container_width'] );
	}
);

stgtk_test(
	'returns graceful errors without saving snapshot or clearing cache when unavailable, missing ramp, or invalid hex',
	function (): void {
		// Unavailable adapter.
		$unavailable            = new STGTK_Fake_Kit_Adapter( array( 'custom_colors' => stgtk_make_ramp_tokens( 'primary' ) ) );
		$unavailable->available = false;
		$service_unavail        = new Brand_Styles_Service( $unavailable );

		$res = $service_unavail->save_color_ramp( 'primary', stgtk_make_new_hex_map() );
		stgtk_assert_false( $res['ok'] );
		stgtk_assert_same( 0, $unavailable->save_snapshot_calls );
		stgtk_assert_same( 0, $unavailable->clear_cache_calls );

		// Missing ramp.
		$no_ramp         = new STGTK_Fake_Kit_Adapter( array( 'custom_colors' => array() ) );
		$service_no_ramp = new Brand_Styles_Service( $no_ramp );
		$res2            = $service_no_ramp->save_color_ramp( 'primary', stgtk_make_new_hex_map() );
		stgtk_assert_false( $res2['ok'] );
		stgtk_assert_same( 0, $no_ramp->save_snapshot_calls );
		stgtk_assert_same( 0, $no_ramp->clear_cache_calls );

		// Invalid hex.
		$bad_hex_adapter = new STGTK_Fake_Kit_Adapter( array( 'custom_colors' => stgtk_make_ramp_tokens( 'primary' ) ) );
		$service_bad_hex = new Brand_Styles_Service( $bad_hex_adapter );
		$bad_map         = stgtk_make_new_hex_map();
		$bad_map['50']   = 'not-hex';
		$res3            = $service_bad_hex->save_color_ramp( 'primary', $bad_map );
		stgtk_assert_false( $res3['ok'] );
		stgtk_assert_same( 0, $bad_hex_adapter->save_snapshot_calls );
		stgtk_assert_same( 0, $bad_hex_adapter->save_kit_calls );
		stgtk_assert_same( 0, $bad_hex_adapter->clear_cache_calls );

		// Revert with no snapshot.
		$res4 = $service_bad_hex->revert_snapshot();
		stgtk_assert_false( $res4['ok'] );
		stgtk_assert_same( 0, $bad_hex_adapter->save_kit_calls );
		stgtk_assert_same( 0, $bad_hex_adapter->clear_cache_calls );
	}
);

stgtk_test(
	'Brand_Styles_Module::handle_submission sanitizes inputs and routes color save, revert, and unknown actions',
	function (): void {
		$adapter = new STGTK_Fake_Kit_Adapter(
			array(
				'system_colors' => array(),
				'custom_colors' => stgtk_make_ramp_tokens( 'primary', 'p' ),
			)
		);
		$module  = new Brand_Styles_Module( new Brand_Styles_Service( $adapter ) );

		$save_flash = $module->handle_submission(
			Brand_Styles_Page::SAVE_ACTION,
			array(
				'stgtk_ramp_prefix' => "  primary\n",
				'stgtk_steps'       => stgtk_make_new_hex_map(),
			)
		);
		stgtk_assert_same( 'saved', $save_flash['status'] );
		stgtk_assert_same( 11, $save_flash['updated'] );
		stgtk_assert_same( '', $save_flash['error'] );
		stgtk_assert_same( 'primary', $save_flash['ramp'] );

		$bad_flash = $module->handle_submission(
			Brand_Styles_Page::SAVE_ACTION,
			array(
				'stgtk_ramp_prefix' => 'primary',
				'stgtk_steps'       => array( '10' => array( 'not-scalar' ) ),
			)
		);
		stgtk_assert_same( 'error', $bad_flash['status'] );
		stgtk_assert_true( '' !== $bad_flash['error'] );

		$revert_flash = $module->handle_submission( Brand_Styles_Page::REVERT_ACTION, array() );
		stgtk_assert_same( 'reverted', $revert_flash['status'] );
		stgtk_assert_same( '', $revert_flash['error'] );

		$unknown_flash = $module->handle_submission( 'stgtk_unknown', array() );
		stgtk_assert_same( 'error', $unknown_flash['status'] );
	}
);

stgtk_test(
	'excludes neutral and neutrals color ramps from detection, selection, and saving',
	function (): void {
		$adapter = new STGTK_Fake_Kit_Adapter(
			array(
				'system_colors' => array(),
				'custom_colors' => array_merge(
					stgtk_make_ramp_tokens( 'Neutral', 'neu' ),
					stgtk_make_ramp_tokens( 'neutrals', 'neus' ),
					stgtk_make_ramp_tokens( 'cornflower', 'corn' )
				),
			)
		);

		$service = new Brand_Styles_Service( $adapter );
		$ramps   = $service->detect_color_ramps();

		stgtk_assert_same( array( 'cornflower' ), array_keys( $ramps ) );
		stgtk_assert_same( 'cornflower', $service->get_primary_ramp_prefix( $ramps ) );

		$save_neutral = $service->save_color_ramp( 'neutral', stgtk_make_new_hex_map() );
		stgtk_assert_false( $save_neutral['ok'] );
		stgtk_assert_same( 0, $adapter->save_snapshot_calls );
		stgtk_assert_same( 0, $adapter->save_kit_calls );

		// Only neutral ramp present -> no ramps detected at all.
		$only_neutral = new Brand_Styles_Service(
			new STGTK_Fake_Kit_Adapter(
				array(
					'system_colors' => array(),
					'custom_colors' => stgtk_make_ramp_tokens( 'neutral', 'n' ),
				)
			)
		);
		stgtk_assert_same( array(), $only_neutral->detect_color_ramps() );
		stgtk_assert_same( null, $only_neutral->get_primary_ramp_prefix( array() ) );
	}
);

stgtk_test(
	'Brand_Styles_Page omits Color Ramp selector and renders compact searchable font pickers without optgroup selects',
	function (): void {
		if ( ! function_exists( '__' ) ) {
			function __( string $text, string $domain = 'default' ): string {
				unset( $domain );
				return $text;
			}
		}
		if ( ! function_exists( 'esc_html' ) ) {
			function esc_html( string $text ): string {
				return htmlspecialchars( $text, ENT_QUOTES, 'UTF-8' );
			}
		}
		if ( ! function_exists( 'esc_html__' ) ) {
			function esc_html__( string $text, string $domain = 'default' ): string {
				unset( $domain );
				return htmlspecialchars( $text, ENT_QUOTES, 'UTF-8' );
			}
		}
		if ( ! function_exists( 'esc_attr' ) ) {
			function esc_attr( string $text ): string {
				return htmlspecialchars( $text, ENT_QUOTES, 'UTF-8' );
			}
		}
		if ( ! function_exists( 'esc_attr__' ) ) {
			function esc_attr__( string $text, string $domain = 'default' ): string {
				unset( $domain );
				return htmlspecialchars( $text, ENT_QUOTES, 'UTF-8' );
			}
		}
		if ( ! function_exists( 'esc_url' ) ) {
			function esc_url( string $url ): string {
				return htmlspecialchars( $url, ENT_QUOTES, 'UTF-8' );
			}
		}
		if ( ! function_exists( 'admin_url' ) ) {
			function admin_url( string $path = '' ): string {
				return 'https://example.org/wp-admin/' . ltrim( $path, '/' );
			}
		}
		if ( ! function_exists( 'wp_nonce_field' ) ) {
			function wp_nonce_field( string $action, string $name = '_wpnonce' ): string {
				unset( $action );
				echo '<input type="hidden" name="' . esc_attr( $name ) . '" value="nonce" />';
				return '';
			}
		}
		if ( ! function_exists( 'selected' ) ) {
			function selected( $selected, $current = true, bool $display = true ): string {
				$result = ( (string) $selected === (string) $current ) ? ' selected="selected"' : '';
				if ( $display ) {
					echo $result;
				}
				return $result;
			}
		}

		$adapter = new STGTK_Fake_Kit_Adapter(
			array(
				'system_colors'     => array(),
				'custom_colors'     => array_merge(
					stgtk_make_ramp_tokens( 'primary', 'p' ),
					stgtk_make_ramp_tokens( 'cornflower', 'c' ),
					stgtk_make_ramp_tokens( 'neutral', 'n' )
				),
				'system_typography' => array(
					array(
						'_id'                    => 'primary',
						'title'                  => 'Primary',
						'typography_font_family' => 'Montserrat',
					),
				),
				'custom_typography' => array(),
			)
		);

		$page = new Brand_Styles_Page( new Brand_Styles_Service( $adapter ) );
		ob_start();
		$page->render();
		$html = (string) ob_get_clean();

		stgtk_assert_false( false !== strpos( $html, 'stgtk-ramp-selector' ), 'Ramp selector form must be removed' );
		stgtk_assert_false( false !== strpos( $html, 'stgtk-ramp-select' ), 'Ramp selector dropdown must be removed' );
		stgtk_assert_false( false !== strpos( $html, '<optgroup' ), 'Native font optgroup selects must be replaced by searchable font pickers' );
		stgtk_assert_contains( 'id="stgtk-font-groups-data"', $html );
		stgtk_assert_contains( 'class="stgtk-font-picker"', $html );
		stgtk_assert_contains( 'id="stgtk-heading-font" name="stgtk_heading_font"', $html );
		stgtk_assert_contains( 'id="stgtk-body-font" name="stgtk_body_font"', $html );
		stgtk_assert_contains( 'stgtk-font-family-override', $html );
		stgtk_assert_contains( 'data-ramp-prefix="primary"', $html );
	}
);
