<?php
/**
 * Unit tests for Brand Styles Quick Font Editor, smart role defaults, Q1 Unchanged overrides,
 * Kit Snapshot revert, and Brand_Styles_Module typography submission handling.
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
 * Helper to build a realistic STG template Active Kit with colors and typography.
 *
 * @return array<string, mixed>
 */
function stgtk_make_stg_typography_kit(): array {
	return array(
		'system_colors'     => array(
			array(
				'_id'   => 'primary',
				'title' => 'Primary',
				'color' => '#0F1724',
			),
		),
		'custom_colors'     => array(
			array(
				'_id'   => 'brand_gold',
				'title' => 'Brand Gold',
				'color' => '#C99B3B',
			),
		),
		'system_typography' => array(
			array(
				'_id'                    => 'primary',
				'title'                  => 'Primary',
				'typography_typography'  => 'custom',
				'typography_font_family' => 'Montserrat',
				'typography_font_weight' => '700',
				'typography_font_size'   => array(
					'unit'  => 'px',
					'size'  => 42,
					'sizes' => array(),
				),
				'typography_line_height' => array(
					'unit'  => 'em',
					'size'  => 1.2,
					'sizes' => array(),
				),
			),
			array(
				'_id'                    => 'secondary',
				'title'                  => 'Secondary',
				'typography_typography'  => 'custom',
				'typography_font_family' => 'Montserrat',
				'typography_font_weight' => '600',
			),
			array(
				'_id'                    => 'text',
				'title'                  => 'Text',
				'typography_typography'  => 'custom',
				'typography_font_family' => 'Open Sans',
				'typography_font_weight' => '400',
			),
			array(
				'_id'                    => 'accent',
				'title'                  => 'Accent',
				'typography_typography'  => 'custom',
				'typography_font_family' => 'Open Sans',
				'typography_font_weight' => '500',
			),
		),
		'custom_typography' => array(
			array(
				'_id'                        => 'h1_id',
				'title'                      => 'H1',
				'typography_typography'      => 'custom',
				'typography_font_family'     => 'Lora',
				'typography_font_weight'     => '700',
				'typography_font_size'       => array(
					'unit'  => 'px',
					'size'  => 56,
					'sizes' => array(),
				),
				'typography_line_height'     => array(
					'unit'  => 'em',
					'size'  => 1.1,
					'sizes' => array(),
				),
				'typography_letter_spacing'  => array(
					'unit'  => 'px',
					'size'  => -1,
					'sizes' => array(),
				),
				'typography_font_size_tablet' => array(
					'unit'  => 'px',
					'size'  => 44,
					'sizes' => array(),
				),
			),
			array(
				'_id'                    => 'h2_id',
				'title'                  => 'h2',
				'typography_typography'  => 'custom',
				'typography_font_family' => 'Lora',
				'typography_font_weight' => '600',
				'typography_font_size'   => array(
					'unit'  => 'px',
					'size'  => 40,
					'sizes' => array(),
				),
			),
			array(
				'_id'                    => 'display_1_id',
				'title'                  => 'Display 1',
				'typography_typography'  => 'custom',
				'typography_font_family' => 'Lora',
			),
			array(
				'_id'                    => 'jumbo_id',
				'title'                  => '  JUMBO  ',
				'typography_typography'  => 'custom',
				'typography_font_family' => 'Lora',
			),
			array(
				'_id'                    => 'body_id',
				'title'                  => 'body',
				'typography_typography'  => 'custom',
				'typography_font_family' => 'Source Sans 3',
				'typography_font_weight' => '400',
				'typography_font_size'   => array(
					'unit'  => 'px',
					'size'  => 16,
					'sizes' => array(),
				),
				'typography_line_height' => array(
					'unit'  => 'em',
					'size'  => 1.6,
					'sizes' => array(),
				),
			),
			array(
				'_id'                    => 'compact_id',
				'title'                  => 'Compact',
				'typography_typography'  => 'custom',
				'typography_font_family' => 'Source Sans 3',
			),
			array(
				'_id'                    => 'atom_id',
				'title'                  => 'ATOM',
				'typography_typography'  => 'custom',
				'typography_font_family' => 'Source Sans 3',
			),
			array(
				'_id'                    => 'anchor_id',
				'title'                  => 'Anchor',
				'typography_typography'  => 'custom',
				'typography_font_family' => 'Source Sans 3',
			),
			array(
				'_id'                    => 'badge_id',
				'title'                  => 'Monospace Badge',
				'typography_typography'  => 'custom',
				'typography_font_family' => 'Courier New',
				'typography_font_weight' => '400',
			),
		),
	);
}

stgtk_test(
	'classifies all 14 STG template presets, fallbacks, and unknown presets case-insensitively',
	function (): void {
		$service = new Brand_Styles_Service( new STGTK_Fake_Kit_Adapter( array() ) );

		$heading_titles = array(
			'H1',
			'h2',
			'H3',
			'h4',
			'H5',
			'h6',
			'Display 1',
			'display 2',
			'DISPLAY 3',
			'jumbo',
			'  Jumbo ',
			'Primary',
			'secondary',
		);

		foreach ( $heading_titles as $title ) {
			stgtk_assert_same(
				'heading',
				$service->classify_typography_role( $title ),
				'Expected heading role for preset: ' . $title
			);
		}

		$body_titles = array(
			'body',
			'BODY',
			'compact',
			'Compact',
			'atom',
			'  Atom  ',
			'anchor',
			'ANCHOR',
			'Text',
			'accent',
		);

		foreach ( $body_titles as $title ) {
			stgtk_assert_same(
				'body',
				$service->classify_typography_role( $title ),
				'Expected body role for preset: ' . $title
			);
		}

		stgtk_assert_same( 'unchanged', $service->classify_typography_role( 'Monospace Badge' ) );
		stgtk_assert_same( 'unchanged', $service->classify_typography_role( 'Eyebrow' ) );
		stgtk_assert_same( 'unchanged', $service->classify_typography_role( '' ) );
	}
);

stgtk_test(
	'loads normalized typography presets from system_typography and custom_typography preserving font_size shape',
	function (): void {
		$adapter = new STGTK_Fake_Kit_Adapter( stgtk_make_stg_typography_kit() );
		$service = new Brand_Styles_Service( $adapter );

		$presets = $service->get_typography_presets();
		stgtk_assert_same( 13, count( $presets ) );

		$h1 = $presets[4];
		stgtk_assert_same( 'custom_typography', $h1['group'] );
		stgtk_assert_same( 0, $h1['index'] );
		stgtk_assert_same( 'h1_id', $h1['_id'] );
		stgtk_assert_same( 'H1', $h1['title'] );
		stgtk_assert_same( 'heading', $h1['role'] );
		stgtk_assert_same( 'Lora', $h1['font_family'] );
		stgtk_assert_same( '700', $h1['font_weight'] );
		stgtk_assert_same(
			array(
				'unit'  => 'px',
				'size'  => 56,
				'sizes' => array(),
			),
			$h1['font_size']
		);

		$unknown = $presets[12];
		stgtk_assert_same( 'Monospace Badge', $unknown['title'] );
		stgtk_assert_same( 'unchanged', $unknown['role'] );
		stgtk_assert_same(
			array(
				'unit'  => 'px',
				'size'  => '',
				'sizes' => array(),
			),
			$unknown['font_size']
		);
	}
);

stgtk_test(
	'bulk Heading and Body fonts update mapped presets across both buckets and preserve unrelated properties',
	function (): void {
		$initial = stgtk_make_stg_typography_kit();
		$adapter = new STGTK_Fake_Kit_Adapter( $initial );
		$service = new Brand_Styles_Service( $adapter );

		$presets_payload = array();
		foreach ( $service->get_typography_presets() as $preset ) {
			$key                     = $preset['group'] . ':' . $preset['index'];
			$presets_payload[ $key ] = array(
				'group' => $preset['group'],
				'index' => $preset['index'],
				'role'  => $preset['role'],
			);
		}

		$result = $service->save_typography(
			array(
				'heading_font' => 'Playfair Display',
				'body_font'    => 'Inter',
				'presets'      => $presets_payload,
			)
		);

		stgtk_assert_true( $result['ok'], 'Expected save_typography to succeed: ' . $result['error'] );
		stgtk_assert_same( 12, $result['updated'] );
		stgtk_assert_true( '' !== $result['snapshot_at'] );

		// System typography updated.
		stgtk_assert_same( 'Playfair Display', $adapter->settings['system_typography'][0]['typography_font_family'] );
		stgtk_assert_same( 'primary', $adapter->settings['system_typography'][0]['_id'] );
		stgtk_assert_same( 'Primary', $adapter->settings['system_typography'][0]['title'] );
		stgtk_assert_same( $initial['system_typography'][0]['typography_line_height'], $adapter->settings['system_typography'][0]['typography_line_height'] );
		stgtk_assert_same( 'Playfair Display', $adapter->settings['system_typography'][1]['typography_font_family'] );
		stgtk_assert_same( 'Inter', $adapter->settings['system_typography'][2]['typography_font_family'] );
		stgtk_assert_same( 'Inter', $adapter->settings['system_typography'][3]['typography_font_family'] );

		// Custom typography updated while preserving extra properties.
		$saved_h1 = $adapter->settings['custom_typography'][0];
		stgtk_assert_same( 'Playfair Display', $saved_h1['typography_font_family'] );
		stgtk_assert_same( 'h1_id', $saved_h1['_id'] );
		stgtk_assert_same( 'H1', $saved_h1['title'] );
		stgtk_assert_same( $initial['custom_typography'][0]['typography_line_height'], $saved_h1['typography_line_height'] );
		stgtk_assert_same( $initial['custom_typography'][0]['typography_letter_spacing'], $saved_h1['typography_letter_spacing'] );
		stgtk_assert_same( $initial['custom_typography'][0]['typography_font_size_tablet'], $saved_h1['typography_font_size_tablet'] );
		stgtk_assert_same( $initial['custom_typography'][0]['typography_font_size'], $saved_h1['typography_font_size'] );

		stgtk_assert_same( 'Playfair Display', $adapter->settings['custom_typography'][3]['typography_font_family'] ); // jumbo.
		stgtk_assert_same( 'Inter', $adapter->settings['custom_typography'][4]['typography_font_family'] ); // body.
		stgtk_assert_same( $initial['custom_typography'][4]['typography_line_height'], $adapter->settings['custom_typography'][4]['typography_line_height'] );
		stgtk_assert_same( 'Inter', $adapter->settings['custom_typography'][7]['typography_font_family'] ); // anchor.

		// Untouched unknown preset defaulted to unchanged remains strictly identical.
		stgtk_assert_same( $initial['custom_typography'][8], $adapter->settings['custom_typography'][8] );
	}
);

stgtk_test(
	'Q1: applies explicit per-preset overrides even on Unchanged rows while keeping untouched Unchanged rows strictly unmodified',
	function (): void {
		$initial = stgtk_make_stg_typography_kit();
		// Clear typography_typography on h2 to verify setting 'custom' when modifying an Unchanged preset.
		unset( $initial['custom_typography'][1]['typography_typography'] );

		$adapter = new STGTK_Fake_Kit_Adapter( $initial );
		$service = new Brand_Styles_Service( $adapter );

		$result = $service->save_typography(
			array(
				'heading_font' => 'Playfair Display',
				'body_font'    => 'Inter',
				'presets'      => array(
					'custom_typography:0' => array(
						'role'        => 'heading',
						'font_family' => 'Merriweather',
						'font_weight' => '800',
						'font_size'   => array(
							'unit' => 'rem',
							'size' => 3.5,
						),
					),
					'custom_typography:1' => array(
						'role'        => 'unchanged',
						'font_weight' => '900',
					),
					'custom_typography:2' => array(
						'role' => 'unchanged',
					),
					'custom_typography:8' => array(
						'role' => 'body',
					),
				),
			)
		);

		stgtk_assert_true( $result['ok'], 'Expected save_typography to succeed: ' . $result['error'] );
		stgtk_assert_same( 3, $result['updated'] );

		$saved_h1 = $adapter->settings['custom_typography'][0];
		stgtk_assert_same( 'Merriweather', $saved_h1['typography_font_family'] );
		stgtk_assert_same( '800', $saved_h1['typography_font_weight'] );
		stgtk_assert_same(
			array(
				'unit'  => 'rem',
				'size'  => 3.5,
				'sizes' => array(),
			),
			$saved_h1['typography_font_size']
		);
		stgtk_assert_same( $initial['custom_typography'][0]['typography_line_height'], $saved_h1['typography_line_height'] );

		// H2 marked unchanged WITH explicit weight override updates ONLY weight & sets typography_typography=custom; ignores bulk font.
		$saved_h2 = $adapter->settings['custom_typography'][1];
		stgtk_assert_same( 'Lora', $saved_h2['typography_font_family'] );
		stgtk_assert_same( '900', $saved_h2['typography_font_weight'] );
		stgtk_assert_same( 'custom', $saved_h2['typography_typography'] );
		stgtk_assert_same( $initial['custom_typography'][1]['typography_font_size'], $saved_h2['typography_font_size'] );

		// Display 1 marked unchanged with NO overrides remains strictly identical.
		stgtk_assert_same( $initial['custom_typography'][2], $adapter->settings['custom_typography'][2] );

		// Previously unknown Monospace Badge reassigned to body gets Inter.
		stgtk_assert_same( 'Inter', $adapter->settings['custom_typography'][8]['typography_font_family'] );
	}
);

stgtk_test(
	'treats numerically equal font sizes ("42.0" vs 42) as unchanged',
	function (): void {
		$adapter = new STGTK_Fake_Kit_Adapter( stgtk_make_stg_typography_kit() );
		$service = new Brand_Styles_Service( $adapter );

		$result = $service->save_typography(
			array(
				'heading_font' => '',
				'body_font'    => '',
				'presets'      => array(
					'system_typography:0' => array(
						'role'      => 'unchanged',
						'font_size' => array(
							'size' => '42.0',
							'unit' => 'px',
						),
					),
				),
			)
		);

		stgtk_assert_false( $result['ok'] );
		stgtk_assert_same( 0, $adapter->save_snapshot_calls );
		stgtk_assert_same( 0, $adapter->save_kit_calls );
	}
);

stgtk_test(
	'captures Kit Snapshot before write, reverts exact prior typography and colors, and flushes cache on both',
	function (): void {
		$initial = stgtk_make_stg_typography_kit();
		$adapter = new STGTK_Fake_Kit_Adapter( $initial );
		$service = new Brand_Styles_Service( $adapter );

		$save_result = $service->save_typography(
			array(
				'heading_font' => 'STG Custom Sans',
				'body_font'    => 'Georgia',
				'presets'      => array(
					'custom_typography:0' => array( 'role' => 'heading' ),
					'custom_typography:4' => array( 'role' => 'body' ),
				),
			)
		);

		stgtk_assert_true( $save_result['ok'] );
		stgtk_assert_same( 2, $save_result['updated'] );
		stgtk_assert_same(
			array( 'save_snapshot', 'save_kit_settings', 'clear_css_cache' ),
			$adapter->call_log
		);

		// Verify snapshot captured exact pre-save typography AND colors.
		stgtk_assert_same( $initial['system_colors'], $adapter->snapshot['colors']['system_colors'] );
		stgtk_assert_same( $initial['custom_colors'], $adapter->snapshot['colors']['custom_colors'] );
		stgtk_assert_same( $initial['system_typography'], $adapter->snapshot['typography']['system_typography'] );
		stgtk_assert_same( $initial['custom_typography'], $adapter->snapshot['typography']['custom_typography'] );

		// Mutate colors too, then revert — both colors and typography restore.
		$adapter->settings['custom_colors'][0]['color'] = '#000000';

		$revert_result = $service->revert_snapshot();
		stgtk_assert_true( $revert_result['ok'], 'Expected revert_snapshot to succeed: ' . $revert_result['error'] );
		stgtk_assert_same( 2, $adapter->clear_cache_calls );
		stgtk_assert_same( $initial['system_colors'], $adapter->settings['system_colors'] );
		stgtk_assert_same( $initial['custom_colors'], $adapter->settings['custom_colors'] );
		stgtk_assert_same( $initial['system_typography'], $adapter->settings['system_typography'] );
		stgtk_assert_same( $initial['custom_typography'], $adapter->settings['custom_typography'] );
	}
);

stgtk_test(
	'returns graceful errors without saving snapshot or clearing cache when unavailable or nothing modifies presets',
	function (): void {
		// Unavailable adapter.
		$unavailable            = new STGTK_Fake_Kit_Adapter( stgtk_make_stg_typography_kit() );
		$unavailable->available = false;
		$service_unavail        = new Brand_Styles_Service( $unavailable );

		$res = $service_unavail->save_typography(
			array(
				'heading_font' => 'Playfair Display',
				'presets'      => array( 'custom_typography:0' => array( 'role' => 'heading' ) ),
			)
		);
		stgtk_assert_false( $res['ok'] );
		stgtk_assert_same( 0, $unavailable->save_snapshot_calls );
		stgtk_assert_same( 0, $unavailable->save_kit_calls );
		stgtk_assert_same( 0, $unavailable->clear_cache_calls );

		// Empty presets.
		$empty_adapter = new STGTK_Fake_Kit_Adapter( stgtk_make_stg_typography_kit() );
		$service_empty = new Brand_Styles_Service( $empty_adapter );

		$res_empty = $service_empty->save_typography(
			array(
				'heading_font' => 'Playfair Display',
				'presets'      => array(),
			)
		);
		stgtk_assert_false( $res_empty['ok'] );
		stgtk_assert_same( 0, $empty_adapter->save_snapshot_calls );
		stgtk_assert_same( 0, $empty_adapter->save_kit_calls );
		stgtk_assert_same( 0, $empty_adapter->clear_cache_calls );

		// All presets marked unchanged with no overrides.
		$res_unchanged = $service_empty->save_typography(
			array(
				'heading_font' => 'Playfair Display',
				'body_font'    => 'Inter',
				'presets'      => array(
					'custom_typography:0' => array( 'role' => 'unchanged' ),
					'custom_typography:4' => array( 'role' => 'unchanged' ),
				),
			)
		);
		stgtk_assert_false( $res_unchanged['ok'] );
		stgtk_assert_contains( 'Unchanged', $res_unchanged['error'] );
		stgtk_assert_same( 0, $empty_adapter->save_snapshot_calls );
		stgtk_assert_same( 0, $empty_adapter->save_kit_calls );
		stgtk_assert_same( 0, $empty_adapter->clear_cache_calls );

		// Selected heading preset but no font or override provided.
		$res_noop = $service_empty->save_typography(
			array(
				'heading_font' => '',
				'body_font'    => '',
				'presets'      => array(
					'custom_typography:0' => array( 'role' => 'heading' ),
				),
			)
		);
		stgtk_assert_false( $res_noop['ok'] );
		stgtk_assert_same( 0, $empty_adapter->save_snapshot_calls );
		stgtk_assert_same( 0, $empty_adapter->save_kit_calls );
		stgtk_assert_same( 0, $empty_adapter->clear_cache_calls );
	}
);

stgtk_test(
	'Brand_Styles_Module::handle_submission sanitizes and applies typography submissions',
	function (): void {
		$adapter = new STGTK_Fake_Kit_Adapter( stgtk_make_stg_typography_kit() );
		$module  = new Brand_Styles_Module( new Brand_Styles_Service( $adapter ) );

		$flash = $module->handle_submission(
			Brand_Styles_Page::SAVE_FONTS_ACTION,
			array(
				'stgtk_heading_font'       => '  Playfair Display  ',
				'stgtk_body_font'          => 'Inter',
				'stgtk_typography_presets' => array(
					'custom_typography:0' => array(
						'group'       => 'custom_typography',
						'index'       => '0',
						'role'        => 'HEADING',
						'font_family' => '',
						'font_weight' => '800',
						'font_size'   => array(
							'size' => '60',
							'unit' => 'px',
						),
					),
					'custom_typography:8' => array(
						'group'       => 'custom_typography',
						'index'       => '8',
						'role'        => 'unchanged',
						'font_family' => 'Merriweather',
					),
				),
			)
		);

		stgtk_assert_same( 'fonts_saved', $flash['status'] );
		stgtk_assert_same( 2, $flash['updated'] );
		stgtk_assert_same( '', $flash['error'] );
		stgtk_assert_same( 'Playfair Display', $adapter->settings['custom_typography'][0]['typography_font_family'] );
		stgtk_assert_same( '800', $adapter->settings['custom_typography'][0]['typography_font_weight'] );
		stgtk_assert_same( 60, $adapter->settings['custom_typography'][0]['typography_font_size']['size'] );
		stgtk_assert_same( 'Merriweather', $adapter->settings['custom_typography'][8]['typography_font_family'] );
	}
);
