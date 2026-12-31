<?php
/**
 * Unit tests for Brand Styles color ramp detection, in-place Kit updates, and Kit Snapshot revert.
 *
 * @package STG_Toolkit
 */

declare( strict_types=1 );

$brand_dir = dirname( __DIR__, 2 ) . '/stg-toolkit/modules/brand-styles';

require_once $brand_dir . '/includes/interface-kit-adapter.php';
require_once $brand_dir . '/includes/class-brand-styles-service.php';

use STG_Toolkit\Brand_Styles\Brand_Styles_Service;
use STG_Toolkit\Brand_Styles\Kit_Adapter_Interface;

/**
 * In-memory Kit adapter stub for unit tests.
 */
class STGTK_Test_Kit_Adapter implements Kit_Adapter_Interface {
	/**
	 * @var bool
	 */
	public $available = true;

	/**
	 * @var array<string, mixed>|null
	 */
	public $settings;

	/**
	 * @var array<string, mixed>|null
	 */
	public $snapshot = null;

	/**
	 * @var int
	 */
	public $save_kit_calls = 0;

	/**
	 * @var int
	 */
	public $save_snapshot_calls = 0;

	/**
	 * @var int
	 */
	public $clear_cache_calls = 0;

	/**
	 * @param array<string, mixed>|null $settings Initial kit settings.
	 */
	public function __construct( ?array $settings = null ) {
		$this->settings = $settings;
	}

	/**
	 * @return bool
	 */
	public function is_available(): bool {
		return $this->available;
	}

	/**
	 * @return array<string, mixed>|null
	 */
	public function get_kit_settings(): ?array {
		return $this->settings;
	}

	/**
	 * @param array<string, mixed> $settings New settings.
	 * @return bool
	 */
	public function save_kit_settings( array $settings ): bool {
		$this->save_kit_calls++;
		$this->settings = $settings;
		return true;
	}

	/**
	 * @return array<string, mixed>|null
	 */
	public function get_snapshot(): ?array {
		return $this->snapshot;
	}

	/**
	 * @param array<string, mixed> $snapshot Snapshot data.
	 * @return bool
	 */
	public function save_snapshot( array $snapshot ): bool {
		$this->save_snapshot_calls++;
		$this->snapshot = $snapshot;
		return true;
	}

	/**
	 * @return void
	 */
	public function clear_css_cache(): void {
		$this->clear_cache_calls++;
	}

	/**
	 * @return array<string, array<int, string>>
	 */
	public function get_available_fonts(): array {
		return array(
			'google' => array( 'Inter', 'Roboto' ),
			'system' => array( 'Arial', 'Georgia' ),
			'custom' => array(),
		);
	}
}

/**
 * Helper to build an 11-step Elementor global color array.
 *
 * @param string $prefix Color title prefix (e.g. 'primary' or 'cornflower').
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
 * @param string $base_byte Hex prefix byte variation for deterministic distinct values.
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

		$adapter = new STGTK_Test_Kit_Adapter(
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
		$adapter = new STGTK_Test_Kit_Adapter(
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

		$adapter = new STGTK_Test_Kit_Adapter(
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

		$adapter = new STGTK_Test_Kit_Adapter( $initial_settings );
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
		$unavailable = new STGTK_Test_Kit_Adapter( array( 'custom_colors' => stgtk_make_ramp_tokens( 'primary' ) ) );
		$unavailable->available = false;
		$service_unavail = new Brand_Styles_Service( $unavailable );

		$res = $service_unavail->save_color_ramp( 'primary', stgtk_make_new_hex_map() );
		stgtk_assert_false( $res['ok'] );
		stgtk_assert_same( 0, $unavailable->save_snapshot_calls );
		stgtk_assert_same( 0, $unavailable->clear_cache_calls );

		// Missing ramp.
		$no_ramp = new STGTK_Test_Kit_Adapter( array( 'custom_colors' => array() ) );
		$service_no_ramp = new Brand_Styles_Service( $no_ramp );
		$res2 = $service_no_ramp->save_color_ramp( 'primary', stgtk_make_new_hex_map() );
		stgtk_assert_false( $res2['ok'] );
		stgtk_assert_same( 0, $no_ramp->save_snapshot_calls );
		stgtk_assert_same( 0, $no_ramp->clear_cache_calls );

		// Invalid hex.
		$bad_hex_adapter = new STGTK_Test_Kit_Adapter( array( 'custom_colors' => stgtk_make_ramp_tokens( 'primary' ) ) );
		$service_bad_hex = new Brand_Styles_Service( $bad_hex_adapter );
		$bad_map = stgtk_make_new_hex_map();
		$bad_map['50'] = 'not-hex';
		$res3 = $service_bad_hex->save_color_ramp( 'primary', $bad_map );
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
