<?php
/**
 * Business logic for Brand Styles Color Ramp detection, Active Kit updates, and Kit Snapshots.
 *
 * @package STG_Toolkit
 */

namespace STG_Toolkit\Brand_Styles;

/**
 * Coordinates safe Color Ramp edits and Kit Snapshot reverts through a Kit_Adapter_Interface.
 */
class Brand_Styles_Service {
	/**
	 * Exact ordered 11-step Color Ramp scale (darkest to lightest).
	 *
	 * @var string[]
	 */
	public const RAMP_STEPS = array( '10', '20', '30', '40', '50', '60', '70', '80', '90', '95', '98' );

	/**
	 * Kit color buckets scanned for Color Ramp tokens (custom checked before system).
	 *
	 * @var string[]
	 */
	private const KIT_COLOR_KEYS = array( 'custom_colors', 'system_colors' );

	/**
	 * Kit typography buckets captured and restored in Kit Snapshots.
	 *
	 * @var string[]
	 */
	private const KIT_TYPOGRAPHY_KEYS = array( 'system_typography', 'custom_typography' );

	/**
	 * Allowed role assignments for the Quick Font Editor.
	 *
	 * @var string[]
	 */
	public const TYPOGRAPHY_ROLES = array( 'heading', 'body', 'unchanged' );

	/**
	 * Allowed font weights accepted by Elementor typography presets.
	 *
	 * @var string[]
	 */
	public const FONT_WEIGHTS = array( '100', '200', '300', '400', '500', '600', '700', '800', '900', 'normal', 'bold' );

	/**
	 * Allowed CSS font-size units for Elementor typography presets.
	 *
	 * @var string[]
	 */
	public const FONT_SIZE_UNITS = array( 'px', 'em', 'rem', 'vw', 'vh', '%', 'ch' );

	/**
	 * Case-insensitive preset titles defaulting to the 'heading' role.
	 *
	 * @var string[]
	 */
	private const HEADING_PRESET_TITLES = array(
		'h1',
		'h2',
		'h3',
		'h4',
		'h5',
		'h6',
		'display 1',
		'display 2',
		'display 3',
		'jumbo',
		'primary',
		'secondary',
	);

	/**
	 * Case-insensitive preset titles defaulting to the 'body' role.
	 *
	 * @var string[]
	 */
	private const BODY_PRESET_TITLES = array(
		'body',
		'compact',
		'atom',
		'anchor',
		'text',
		'accent',
	);

	/**
	 * Kit adapter instance.
	 *
	 * @var Kit_Adapter_Interface
	 */
	private $adapter;

	/**
	 * Constructor.
	 *
	 * @param Kit_Adapter_Interface $adapter Active Kit adapter.
	 */
	public function __construct( Kit_Adapter_Interface $adapter ) {
		$this->adapter = $adapter;
	}

	/**
	 * Return the underlying Kit adapter.
	 *
	 * @return Kit_Adapter_Interface
	 */
	public function get_adapter(): Kit_Adapter_Interface {
		return $this->adapter;
	}

	/**
	 * Whether Elementor and the Active Kit are available.
	 *
	 * @return bool
	 */
	public function is_available(): bool {
		return $this->adapter->is_available();
	}

	/**
	 * Retrieve the current Active Kit settings array, or null if unavailable.
	 *
	 * @return array<string, mixed>|null
	 */
	public function get_kit_settings(): ?array {
		if ( ! $this->adapter->is_available() ) {
			return null;
		}

		return $this->adapter->get_kit_settings();
	}

	/**
	 * Retrieve the saved Kit Snapshot, or null if none exists.
	 *
	 * @return array<string, mixed>|null
	 */
	public function get_snapshot(): ?array {
		return $this->adapter->get_snapshot();
	}

	/**
	 * Retrieve available fonts grouped as google, system, and custom.
	 *
	 * @return array<string, array<int, string>>
	 */
	public function get_available_fonts(): array {
		return $this->adapter->get_available_fonts();
	}

	/**
	 * Classify a typography preset title into its smart default role.
	 *
	 * @param string $title Preset title from Elementor Active Kit.
	 * @return string One of 'heading', 'body', or 'unchanged'.
	 */
	public function classify_typography_role( string $title ): string {
		$normalized = \strtolower( \trim( $title ) );
		if ( '' === $normalized ) {
			return 'unchanged';
		}

		if ( \in_array( $normalized, self::HEADING_PRESET_TITLES, true ) ) {
			return 'heading';
		}

		if ( \in_array( $normalized, self::BODY_PRESET_TITLES, true ) ) {
			return 'body';
		}

		return 'unchanged';
	}

	/**
	 * Load normalized typography presets from system_typography and custom_typography.
	 *
	 * @param array<string, mixed>|null $settings Optional pre-loaded Kit settings array.
	 * @return array<int, array{group: string, index: int, _id: string, title: string, role: string, font_family: string, font_weight: string, font_size: array<string, mixed>}>
	 */
	public function get_typography_presets( ?array $settings = null ): array {
		if ( null === $settings ) {
			if ( ! $this->adapter->is_available() ) {
				return array();
			}
			$settings = $this->adapter->get_kit_settings();
		}

		if ( ! \is_array( $settings ) ) {
			return array();
		}

		$presets = array();

		foreach ( self::KIT_TYPOGRAPHY_KEYS as $group ) {
			if ( ! isset( $settings[ $group ] ) || ! \is_array( $settings[ $group ] ) ) {
				continue;
			}

			foreach ( $settings[ $group ] as $index => $preset ) {
				if ( ! \is_array( $preset ) ) {
					continue;
				}

				$title = isset( $preset['title'] ) ? (string) $preset['title'] : '';
				$id    = isset( $preset['_id'] ) ? (string) $preset['_id'] : '';

				$presets[] = array(
					'group'       => $group,
					'index'       => (int) $index,
					'_id'         => $id,
					'title'       => $title,
					'role'        => $this->classify_typography_role( $title ),
					'font_family' => isset( $preset['typography_font_family'] ) ? (string) $preset['typography_font_family'] : '',
					'font_weight' => isset( $preset['typography_font_weight'] ) ? (string) $preset['typography_font_weight'] : '',
					'font_size'   => $this->normalize_font_size( $preset['typography_font_size'] ?? null ),
				);
			}
		}

		return $presets;
	}

	/**
	 * Apply bulk Heading/Body font changes and optional per-preset overrides to the Active Kit.
	 *
	 * Preserves _id, title, and all unrelated properties. Captures a Kit Snapshot before
	 * writing and clears Elementor's CSS cache after saving.
	 *
	 * @param array<string, mixed> $payload Typography save payload with heading_font, body_font, and presets.
	 * @return array{ok: bool, error: string, updated: int, snapshot_at: string}
	 */
	public function save_typography( array $payload ): array {
		if ( ! $this->adapter->is_available() ) {
			return array(
				'ok'          => false,
				'error'       => 'Elementor or the Active Kit is unavailable.',
				'updated'     => 0,
				'snapshot_at' => '',
			);
		}

		$settings = $this->adapter->get_kit_settings();
		if ( ! \is_array( $settings ) ) {
			return array(
				'ok'          => false,
				'error'       => 'Could not read Active Kit settings.',
				'updated'     => 0,
				'snapshot_at' => '',
			);
		}

		$heading_font = isset( $payload['heading_font'] ) && \is_string( $payload['heading_font'] )
			? \trim( $payload['heading_font'] )
			: '';
		$body_font    = isset( $payload['body_font'] ) && \is_string( $payload['body_font'] )
			? \trim( $payload['body_font'] )
			: '';

		if ( \array_key_exists( 'presets', $payload ) ) {
			if ( ! \is_array( $payload['presets'] ) || empty( $payload['presets'] ) ) {
				return array(
					'ok'          => false,
					'error'       => 'No typography presets were provided to update.',
					'updated'     => 0,
					'snapshot_at' => '',
				);
			}
			$entries = $payload['presets'];
		} else {
			$entries = $this->get_typography_presets( $settings );
		}

		if ( empty( $entries ) ) {
			return array(
				'ok'          => false,
				'error'       => 'No typography presets found in the Active Kit.',
				'updated'     => 0,
				'snapshot_at' => '',
			);
		}

		$updated_settings = $settings;
		$updated_count    = 0;

		foreach ( $entries as $key => $entry ) {
			if ( ! \is_array( $entry ) ) {
				continue;
			}

			$target = $this->parse_typography_entry_target( $key, $entry );
			if ( null === $target ) {
				continue;
			}

			$group = $target['group'];
			$index = $target['index'];

			if ( ! isset( $settings[ $group ][ $index ] ) || ! \is_array( $settings[ $group ][ $index ] ) ) {
				continue;
			}

			$existing = $settings[ $group ][ $index ];
			$role     = isset( $entry['role'] ) && \is_string( $entry['role'] )
				? \strtolower( \trim( $entry['role'] ) )
				: $this->classify_typography_role( isset( $existing['title'] ) ? (string) $existing['title'] : '' );

			if ( ! \in_array( $role, self::TYPOGRAPHY_ROLES, true ) ) {
				return array(
					'ok'          => false,
					'error'       => 'Invalid typography role "' . $role . '".',
					'updated'     => 0,
					'snapshot_at' => '',
				);
			}

			// 'unchanged' strictly leaves the preset untouched.
			if ( 'unchanged' === $role ) {
				continue;
			}

			$preset_font = isset( $entry['font_family'] ) && \is_string( $entry['font_family'] )
				? \trim( $entry['font_family'] )
				: '';

			if ( '' !== $preset_font ) {
				$effective_font = $preset_font;
			} elseif ( 'heading' === $role ) {
				$effective_font = $heading_font;
			} else {
				$effective_font = $body_font;
			}

			$modified       = $updated_settings[ $group ][ $index ];
			$preset_changed = false;

			if ( '' !== $effective_font ) {
				$existing_font = isset( $existing['typography_font_family'] ) ? (string) $existing['typography_font_family'] : '';
				if ( $effective_font !== $existing_font ) {
					$modified['typography_font_family'] = $effective_font;
					$preset_changed                     = true;
				}
			}

			if ( isset( $entry['font_weight'] ) && \is_string( $entry['font_weight'] ) ) {
				$weight = \trim( $entry['font_weight'] );
				if ( '' !== $weight ) {
					if ( ! \in_array( $weight, self::FONT_WEIGHTS, true ) ) {
						return array(
							'ok'          => false,
							'error'       => 'Invalid font weight "' . $weight . '".',
							'updated'     => 0,
							'snapshot_at' => '',
						);
					}
					$existing_weight = isset( $existing['typography_font_weight'] ) ? (string) $existing['typography_font_weight'] : '';
					if ( $weight !== $existing_weight ) {
						$modified['typography_font_weight'] = $weight;
						$preset_changed                     = true;
					}
				}
			}

			if ( isset( $entry['font_size'] ) && \is_array( $entry['font_size'] ) ) {
				$existing_size = $this->normalize_font_size( $existing['typography_font_size'] ?? null );
				$size_result   = $this->resolve_font_size_override( $entry['font_size'], $existing_size );
				if ( ! $size_result['ok'] ) {
					return array(
						'ok'          => false,
						'error'       => $size_result['error'],
						'updated'     => 0,
						'snapshot_at' => '',
					);
				}

				if ( null !== $size_result['value'] ) {
					$new_size = $size_result['value'];
					if ( $new_size['unit'] !== $existing_size['unit'] || $new_size['size'] !== $existing_size['size'] ) {
						$modified['typography_font_size'] = $new_size;
						$preset_changed                   = true;
					}
				}
			}

			if ( $preset_changed ) {
				if ( empty( $modified['typography_typography'] ) ) {
					$modified['typography_typography'] = 'custom';
				}
				$updated_settings[ $group ][ $index ] = $modified;
				$updated_count++;
			}
		}

		if ( 0 === $updated_count ) {
			return array(
				'ok'          => false,
				'error'       => 'No typography presets were modified. Choose a Heading or Body font (or preset override) and ensure at least one preset is assigned.',
				'updated'     => 0,
				'snapshot_at' => '',
			);
		}

		$snapshot_at = \gmdate( 'c' );
		$snapshot    = $this->build_snapshot( $settings, $snapshot_at );
		if ( ! $this->adapter->save_snapshot( $snapshot ) ) {
			return array(
				'ok'          => false,
				'error'       => 'Failed to save Kit Snapshot. Active Kit was not modified.',
				'updated'     => 0,
				'snapshot_at' => '',
			);
		}

		if ( ! $this->adapter->save_kit_settings( $updated_settings ) ) {
			return array(
				'ok'          => false,
				'error'       => 'Failed to save updated typography to the Active Kit.',
				'updated'     => 0,
				'snapshot_at' => $snapshot_at,
			);
		}

		$this->adapter->clear_css_cache();

		return array(
			'ok'          => true,
			'error'       => '',
			'updated'     => $updated_count,
			'snapshot_at' => $snapshot_at,
		);
	}

	/**
	 * Detect all complete 11-step Color Ramps present in the Active Kit.
	 *
	 * Incomplete ramps (missing any step in RAMP_STEPS) are ignored. When multiple complete
	 * ramps exist, 'primary' (case-insensitive) is sorted first.
	 *
	 * @param array<string, mixed>|null $settings Optional pre-loaded Kit settings array.
	 * @return array<string, array<string, array{bucket: string, index: int, step: string, title: string, _id: string, color: string}>>
	 */
	public function detect_color_ramps( ?array $settings = null ): array {
		if ( null === $settings ) {
			if ( ! $this->adapter->is_available() ) {
				return array();
			}
			$settings = $this->adapter->get_kit_settings();
		}

		if ( ! \is_array( $settings ) ) {
			return array();
		}

		$candidates = array();

		foreach ( self::KIT_COLOR_KEYS as $bucket ) {
			if ( ! isset( $settings[ $bucket ] ) || ! \is_array( $settings[ $bucket ] ) ) {
				continue;
			}

			foreach ( $settings[ $bucket ] as $index => $token ) {
				if ( ! \is_array( $token ) || ! isset( $token['title'] ) ) {
					continue;
				}

				$title = \trim( (string) $token['title'] );
				if ( '' === $title ) {
					continue;
				}

				$prefix = null;
				$step   = null;

				if ( \preg_match( '/^(.+?)[-\s_](10|20|30|40|50|60|70|80|90|95|98)$/i', $title, $matches ) ) {
					$prefix = \strtolower( \trim( $matches[1] ) );
					$step   = $matches[2];
				} elseif ( \preg_match( '/^(10|20|30|40|50|60|70|80|90|95|98)$/', $title, $matches ) ) {
					$prefix = 'default';
					$step   = $matches[1];
				}

				if ( null === $prefix || '' === $prefix || null === $step ) {
					continue;
				}

				if ( isset( $candidates[ $prefix ][ $step ] ) ) {
					continue;
				}

				$candidates[ $prefix ][ $step ] = array(
					'bucket' => $bucket,
					'index'  => (int) $index,
					'step'   => $step,
					'title'  => $title,
					'_id'    => isset( $token['_id'] ) ? (string) $token['_id'] : '',
					'color'  => isset( $token['color'] ) ? (string) $token['color'] : '',
				);
			}
		}

		$complete = array();
		foreach ( $candidates as $prefix => $steps_map ) {
			$ordered = array();
			$is_full = true;

			foreach ( self::RAMP_STEPS as $required_step ) {
				if ( ! isset( $steps_map[ $required_step ] ) ) {
					$is_full = false;
					break;
				}
				$ordered[ $required_step ] = $steps_map[ $required_step ];
			}

			if ( $is_full ) {
				$complete[ $prefix ] = $ordered;
			}
		}

		\uksort(
			$complete,
			function ( string $a, string $b ): int {
				$a_is_primary = 'primary' === \strtolower( $a );
				$b_is_primary = 'primary' === \strtolower( $b );

				if ( $a_is_primary && ! $b_is_primary ) {
					return -1;
				}
				if ( ! $a_is_primary && $b_is_primary ) {
					return 1;
				}

				return \strcasecmp( $a, $b );
			}
		);

		return $complete;
	}

	/**
	 * Select the preferred primary Color Ramp prefix from detected ramps.
	 *
	 * @param array<string, mixed> $ramps Output of detect_color_ramps().
	 * @return string|null
	 */
	public function get_primary_ramp_prefix( array $ramps ): ?string {
		if ( empty( $ramps ) ) {
			return null;
		}

		foreach ( \array_keys( $ramps ) as $prefix ) {
			if ( 'primary' === \strtolower( (string) $prefix ) ) {
				return (string) $prefix;
			}
		}

		$keys = \array_keys( $ramps );
		return (string) $keys[0];
	}

	/**
	 * Normalize a 3- or 6-digit hex color to uppercase #RRGGBB, or return null if invalid.
	 *
	 * @param string $hex Raw hex string.
	 * @return string|null
	 */
	public function normalize_hex( string $hex ): ?string {
		$clean = \ltrim( \trim( $hex ), '#' );
		if ( 3 === \strlen( $clean ) && \preg_match( '/^[0-9A-Fa-f]{3}$/', $clean ) ) {
			$clean = $clean[0] . $clean[0] . $clean[1] . $clean[1] . $clean[2] . $clean[2];
		}

		if ( ! \preg_match( '/^[0-9A-Fa-f]{6}$/', $clean ) ) {
			return null;
		}

		return '#' . \strtoupper( $clean );
	}

	/**
	 * Update an 11-step Color Ramp in place after capturing a Kit Snapshot.
	 *
	 * Preserves exact token title, _id, array ordering, and all non-ramp colors and typography.
	 *
	 * @param string                $prefix       Ramp prefix (case-insensitive).
	 * @param array<string, string> $step_hex_map Map of step ('10'..'98') to hex string.
	 * @return array{ok: bool, error: string, updated: int, snapshot_at: string}
	 */
	public function save_color_ramp( string $prefix, array $step_hex_map ): array {
		if ( ! $this->adapter->is_available() ) {
			return array(
				'ok'          => false,
				'error'       => 'Elementor or the Active Kit is unavailable.',
				'updated'     => 0,
				'snapshot_at' => '',
			);
		}

		$settings = $this->adapter->get_kit_settings();
		if ( ! \is_array( $settings ) ) {
			return array(
				'ok'          => false,
				'error'       => 'Could not read Active Kit settings.',
				'updated'     => 0,
				'snapshot_at' => '',
			);
		}

		$ramps      = $this->detect_color_ramps( $settings );
		$target_key = \strtolower( \trim( $prefix ) );
		if ( '' === $target_key || ! isset( $ramps[ $target_key ] ) ) {
			return array(
				'ok'          => false,
				'error'       => 'No complete 11-step Color Ramp found for prefix "' . $prefix . '".',
				'updated'     => 0,
				'snapshot_at' => '',
			);
		}

		$normalized_map = array();
		foreach ( self::RAMP_STEPS as $step ) {
			if ( ! \array_key_exists( $step, $step_hex_map ) || ! \is_string( $step_hex_map[ $step ] ) ) {
				return array(
					'ok'          => false,
					'error'       => 'Missing color value for Color Ramp step ' . $step . '.',
					'updated'     => 0,
					'snapshot_at' => '',
				);
			}

			$normalized = $this->normalize_hex( $step_hex_map[ $step ] );
			if ( null === $normalized ) {
				return array(
					'ok'          => false,
					'error'       => 'Invalid hex color "' . $step_hex_map[ $step ] . '" for step ' . $step . '.',
					'updated'     => 0,
					'snapshot_at' => '',
				);
			}

			$normalized_map[ $step ] = $normalized;
		}

		$snapshot_at = \gmdate( 'c' );
		$snapshot    = $this->build_snapshot( $settings, $snapshot_at );
		if ( ! $this->adapter->save_snapshot( $snapshot ) ) {
			return array(
				'ok'          => false,
				'error'       => 'Failed to save Kit Snapshot. Active Kit was not modified.',
				'updated'     => 0,
				'snapshot_at' => '',
			);
		}

		$updated_settings = $settings;
		$ramp             = $ramps[ $target_key ];
		$updated_count    = 0;

		foreach ( self::RAMP_STEPS as $step ) {
			$entry  = $ramp[ $step ];
			$bucket = $entry['bucket'];
			$index  = $entry['index'];

			$updated_settings[ $bucket ][ $index ]['color'] = $normalized_map[ $step ];
			$updated_count++;
		}

		if ( ! $this->adapter->save_kit_settings( $updated_settings ) ) {
			return array(
				'ok'          => false,
				'error'       => 'Failed to save updated Color Ramp to the Active Kit.',
				'updated'     => 0,
				'snapshot_at' => $snapshot_at,
			);
		}

		$this->adapter->clear_css_cache();

		return array(
			'ok'          => true,
			'error'       => '',
			'updated'     => $updated_count,
			'snapshot_at' => $snapshot_at,
		);
	}

	/**
	 * Restore the Active Kit's global colors and typography from the latest Kit Snapshot.
	 *
	 * @return array{ok: bool, error: string, restored_at: string, snapshot_at: string}
	 */
	public function revert_snapshot(): array {
		if ( ! $this->adapter->is_available() ) {
			return array(
				'ok'          => false,
				'error'       => 'Elementor or the Active Kit is unavailable.',
				'restored_at' => '',
				'snapshot_at' => '',
			);
		}

		$snapshot = $this->adapter->get_snapshot();
		if ( ! \is_array( $snapshot ) ) {
			return array(
				'ok'          => false,
				'error'       => 'No Kit Snapshot is available to revert.',
				'restored_at' => '',
				'snapshot_at' => '',
			);
		}

		$has_colors     = isset( $snapshot['colors'] ) && \is_array( $snapshot['colors'] );
		$has_typography = isset( $snapshot['typography'] ) && \is_array( $snapshot['typography'] );
		if ( ! $has_colors && ! $has_typography ) {
			return array(
				'ok'          => false,
				'error'       => 'The stored Kit Snapshot is empty or invalid.',
				'restored_at' => '',
				'snapshot_at' => '',
			);
		}

		$settings = $this->adapter->get_kit_settings();
		if ( ! \is_array( $settings ) ) {
			return array(
				'ok'          => false,
				'error'       => 'Could not read Active Kit settings.',
				'restored_at' => '',
				'snapshot_at' => '',
			);
		}

		$merged = $settings;

		if ( $has_colors ) {
			foreach ( array( 'system_colors', 'custom_colors' ) as $key ) {
				if ( isset( $snapshot['colors'][ $key ] ) && \is_array( $snapshot['colors'][ $key ] ) ) {
					$merged[ $key ] = $snapshot['colors'][ $key ];
				}
			}
		}

		if ( $has_typography ) {
			foreach ( self::KIT_TYPOGRAPHY_KEYS as $key ) {
				if ( isset( $snapshot['typography'][ $key ] ) && \is_array( $snapshot['typography'][ $key ] ) ) {
					$merged[ $key ] = $snapshot['typography'][ $key ];
				}
			}
		}

		if ( ! $this->adapter->save_kit_settings( $merged ) ) {
			return array(
				'ok'          => false,
				'error'       => 'Failed to restore Kit Snapshot to the Active Kit.',
				'restored_at' => '',
				'snapshot_at' => isset( $snapshot['created_at'] ) ? (string) $snapshot['created_at'] : '',
			);
		}

		$this->adapter->clear_css_cache();

		return array(
			'ok'          => true,
			'error'       => '',
			'restored_at' => \gmdate( 'c' ),
			'snapshot_at' => isset( $snapshot['created_at'] ) ? (string) $snapshot['created_at'] : '',
		);
	}

	/**
	 * Build a normalized Kit Snapshot payload from current Active Kit settings.
	 *
	 * @param array<string, mixed> $settings    Current Kit settings.
	 * @param string               $snapshot_at ISO 8601 GMT timestamp.
	 * @return array{colors: array<string, array<int|string, mixed>>, typography: array<string, array<int|string, mixed>>, created_at: string}
	 */
	private function build_snapshot( array $settings, string $snapshot_at ): array {
		return array(
			'colors'     => array(
				'system_colors' => isset( $settings['system_colors'] ) && \is_array( $settings['system_colors'] ) ? $settings['system_colors'] : array(),
				'custom_colors' => isset( $settings['custom_colors'] ) && \is_array( $settings['custom_colors'] ) ? $settings['custom_colors'] : array(),
			),
			'typography' => array(
				'system_typography' => isset( $settings['system_typography'] ) && \is_array( $settings['system_typography'] ) ? $settings['system_typography'] : array(),
				'custom_typography' => isset( $settings['custom_typography'] ) && \is_array( $settings['custom_typography'] ) ? $settings['custom_typography'] : array(),
			),
			'created_at' => $snapshot_at,
		);
	}

	/**
	 * Normalize an Elementor typography_font_size value to { unit, size, sizes }.
	 *
	 * @param mixed $raw_size Raw typography_font_size value from the Active Kit.
	 * @return array<string, mixed>
	 */
	private function normalize_font_size( $raw_size ): array {
		$defaults = array(
			'unit'  => 'px',
			'size'  => '',
			'sizes' => array(),
		);

		if ( ! \is_array( $raw_size ) ) {
			return $defaults;
		}

		$normalized = $raw_size;

		$normalized['unit'] = isset( $raw_size['unit'] ) && \is_string( $raw_size['unit'] ) && '' !== \trim( $raw_size['unit'] )
			? \trim( $raw_size['unit'] )
			: 'px';

		if ( ! \array_key_exists( 'size', $raw_size ) || null === $raw_size['size'] ) {
			$normalized['size'] = '';
		} else {
			$normalized['size'] = $raw_size['size'];
		}

		$normalized['sizes'] = isset( $raw_size['sizes'] ) && \is_array( $raw_size['sizes'] )
			? $raw_size['sizes']
			: array();

		return $normalized;
	}

	/**
	 * Parse target group and index from a typography entry key or array fields.
	 *
	 * @param int|string           $key   Array key (optionally 'group:index').
	 * @param array<string, mixed> $entry Entry payload array.
	 * @return array{group: string, index: int}|null
	 */
	private function parse_typography_entry_target( $key, array $entry ): ?array {
		$group = null;
		$index = null;

		if ( isset( $entry['group'] ) && \is_string( $entry['group'] ) ) {
			$group = \trim( $entry['group'] );
		}
		if ( isset( $entry['index'] ) && \is_numeric( $entry['index'] ) ) {
			$index = (int) $entry['index'];
		}

		if ( ( null === $group || null === $index ) && \is_string( $key ) ) {
			if ( \preg_match( '/^(system_typography|custom_typography):(\d+)$/', $key, $matches ) ) {
				if ( null === $group ) {
					$group = $matches[1];
				}
				if ( null === $index ) {
					$index = (int) $matches[2];
				}
			}
		}

		if ( null === $group || null === $index || $index < 0 ) {
			return null;
		}

		if ( ! \in_array( $group, self::KIT_TYPOGRAPHY_KEYS, true ) ) {
			return null;
		}

		return array(
			'group' => $group,
			'index' => $index,
		);
	}

	/**
	 * Validate and merge a per-preset font_size override into an existing normalized font_size.
	 *
	 * @param array<string, mixed> $raw_override  Override array containing optional 'size' and 'unit'.
	 * @param array<string, mixed> $existing_size Existing normalized { unit, size, sizes } array.
	 * @return array{ok: bool, error: string, value: array<string, mixed>|null}
	 */
	private function resolve_font_size_override( array $raw_override, array $existing_size ): array {
		if ( ! \array_key_exists( 'size', $raw_override ) || null === $raw_override['size'] ) {
			return array(
				'ok'    => true,
				'error' => '',
				'value' => null,
			);
		}

		$raw_value = \is_string( $raw_override['size'] ) ? \trim( $raw_override['size'] ) : $raw_override['size'];
		if ( '' === $raw_value ) {
			return array(
				'ok'    => true,
				'error' => '',
				'value' => null,
			);
		}

		if ( ! \is_numeric( $raw_value ) || (float) $raw_value < 0 ) {
			return array(
				'ok'    => false,
				'error' => 'Invalid font size value "' . (string) $raw_value . '".',
				'value' => null,
			);
		}

		$float_val = (float) $raw_value;
		$numeric   = ( \floor( $float_val ) === $float_val ) ? (int) $float_val : $float_val;

		$unit = isset( $existing_size['unit'] ) && \is_string( $existing_size['unit'] ) && '' !== $existing_size['unit']
			? $existing_size['unit']
			: 'px';

		if ( isset( $raw_override['unit'] ) && \is_string( $raw_override['unit'] ) && '' !== \trim( $raw_override['unit'] ) ) {
			$candidate_unit = \strtolower( \trim( $raw_override['unit'] ) );
			if ( ! \in_array( $candidate_unit, self::FONT_SIZE_UNITS, true ) ) {
				return array(
					'ok'    => false,
					'error' => 'Invalid font size unit "' . $candidate_unit . '".',
					'value' => null,
				);
			}
			$unit = $candidate_unit;
		}

		$merged         = $existing_size;
		$merged['unit'] = $unit;
		$merged['size'] = $numeric;
		if ( ! isset( $merged['sizes'] ) || ! \is_array( $merged['sizes'] ) ) {
			$merged['sizes'] = array();
		}

		return array(
			'ok'    => true,
			'error' => '',
			'value' => $merged,
		);
	}
}
