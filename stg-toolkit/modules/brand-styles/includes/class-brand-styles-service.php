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
	 * Color Ramp prefixes excluded from Brand Styles (neutral ramps are not brand colors).
	 *
	 * @var string[]
	 */
	private const EXCLUDED_RAMP_PREFIXES = array( 'neutral', 'neutrals' );

	/**
	 * Kit typography buckets captured and restored in Kit Snapshots.
	 *
	 * @var string[]
	 */
	private const KIT_TYPOGRAPHY_KEYS = array( 'system_typography', 'custom_typography' );

	/**
	 * Snapshot section keys mapping snapshot buckets to Active Kit top-level setting keys.
	 *
	 * @var array<string, string[]>
	 */
	private const SNAPSHOT_SECTIONS = array(
		'colors'     => array( 'system_colors', 'custom_colors' ),
		'typography' => array( 'system_typography', 'custom_typography' ),
	);

	/**
	 * Luminance threshold above which swatch foreground text switches to dark ink.
	 * Matches STGTK_ColorRamp.getContrastTone() in assets/color-ramp.js.
	 *
	 * @var float
	 */
	private const LIGHT_SWATCH_LUMINANCE_THRESHOLD = 0.58;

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
	 * Load the complete Brand Styles editor state without exposing raw Kit settings to the UI.
	 *
	 * @param string|null $requested_ramp Optional requested ramp prefix from query state.
	 * @return array{available: bool, snapshot: array<string, mixed>|null, ramps: array<string, array<string, array{bucket: string, index: int, step: string, title: string, _id: string, color: string}>>, active_ramp: string|null, typography_presets: array<int, array{group: string, index: int, _id: string, title: string, role: string, font_family: string, font_weight: string, font_size: array<string, mixed>}>, available_fonts: array<string, array<int, string>>}
	 */
	public function get_editor_state( ?string $requested_ramp = null ): array {
		$empty_fonts = array(
			'google' => array(),
			'system' => array(),
			'custom' => array(),
		);

		$snapshot = $this->adapter->get_snapshot();

		if ( ! $this->adapter->is_available() ) {
			return array(
				'available'          => false,
				'snapshot'           => $snapshot,
				'ramps'              => array(),
				'active_ramp'        => null,
				'typography_presets' => array(),
				'available_fonts'    => $empty_fonts,
			);
		}

		$settings = $this->adapter->get_kit_settings();
		if ( ! \is_array( $settings ) ) {
			return array(
				'available'          => false,
				'snapshot'           => $snapshot,
				'ramps'              => array(),
				'active_ramp'        => null,
				'typography_presets' => array(),
				'available_fonts'    => $empty_fonts,
			);
		}

		$ramps           = $this->detect_color_ramps( $settings );
		$clean_requested = null !== $requested_ramp ? \strtolower( \trim( $requested_ramp ) ) : '';
		$active_ramp     = ( '' !== $clean_requested && isset( $ramps[ $clean_requested ] ) )
			? $clean_requested
			: $this->get_primary_ramp_prefix( $ramps );

		return array(
			'available'          => true,
			'snapshot'           => $snapshot,
			'ramps'              => $ramps,
			'active_ramp'        => $active_ramp,
			'typography_presets' => $this->get_typography_presets( $settings ),
			'available_fonts'    => $this->adapter->get_available_fonts(),
		);
	}

	/**
	 * Determine whether a hex swatch background needs 'light' or 'dark' contrast styling.
	 *
	 * Uses the exact same sRGB luminance threshold (> 0.58) as STGTK_ColorRamp.getContrastTone().
	 *
	 * @param string $hex Hex color string (3- or 6-digit, optional leading '#').
	 * @return string 'light' (use dark text on light swatch) or 'dark' (use light text on dark swatch).
	 */
	public static function get_contrast_tone( string $hex ): string {
		$clean = \ltrim( \trim( $hex ), '#' );
		if ( 3 === \strlen( $clean ) && \preg_match( '/^[0-9A-Fa-f]{3}$/', $clean ) ) {
			$clean = $clean[0] . $clean[0] . $clean[1] . $clean[1] . $clean[2] . $clean[2];
		}

		if ( ! \preg_match( '/^[0-9A-Fa-f]{6}$/', $clean ) ) {
			return 'dark';
		}

		$r         = \hexdec( \substr( $clean, 0, 2 ) );
		$g         = \hexdec( \substr( $clean, 2, 2 ) );
		$b         = \hexdec( \substr( $clean, 4, 2 ) );
		$luminance = ( 0.299 * $r + 0.587 * $g + 0.114 * $b ) / 255;

		return $luminance > self::LIGHT_SWATCH_LUMINANCE_THRESHOLD ? 'light' : 'dark';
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
	 * Preserves _id, title, and all unrelated properties. Explicit per-preset overrides apply
	 * even when a preset's role is 'unchanged'; untouched 'unchanged' presets remain unmodified.
	 * Captures a Kit Snapshot before writing and clears Elementor's CSS cache after saving.
	 *
	 * @param array<string, mixed> $payload Typography save payload with heading_font, body_font, and presets.
	 * @return array{ok: bool, error: string, updated: int, snapshot_at: string, restored_at: string}
	 */
	public function save_typography( array $payload ): array {
		return $this->run_kit_transaction(
			function ( array $settings ) use ( $payload ): array {
				$heading_font = isset( $payload['heading_font'] ) && \is_string( $payload['heading_font'] )
					? \trim( $payload['heading_font'] )
					: '';
				$body_font    = isset( $payload['body_font'] ) && \is_string( $payload['body_font'] )
					? \trim( $payload['body_font'] )
					: '';

				if ( \array_key_exists( 'presets', $payload ) ) {
					if ( ! \is_array( $payload['presets'] ) || empty( $payload['presets'] ) ) {
						return $this->error_result( 'No typography presets were provided to update.' );
					}
					$entries = $payload['presets'];
				} else {
					$entries = $this->get_typography_presets( $settings );
				}

				if ( empty( $entries ) ) {
					return $this->error_result( 'No typography presets found in the Active Kit.' );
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
						return $this->error_result( 'Invalid typography role "' . $role . '".' );
					}

					$preset_font = isset( $entry['font_family'] ) && \is_string( $entry['font_family'] )
						? \trim( $entry['font_family'] )
						: '';

					// 'unchanged' ignores bulk Heading/Body fonts; explicit per-preset overrides still apply.
					if ( '' !== $preset_font ) {
						$effective_font = $preset_font;
					} elseif ( 'heading' === $role ) {
						$effective_font = $heading_font;
					} elseif ( 'body' === $role ) {
						$effective_font = $body_font;
					} else {
						$effective_font = '';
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
								return $this->error_result( 'Invalid font weight "' . $weight . '".' );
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
							return $this->error_result( $size_result['error'] );
						}

						if ( null !== $size_result['value'] ) {
							$new_size = $size_result['value'];
							if ( $new_size['unit'] !== $existing_size['unit'] || ! $this->font_sizes_match( $new_size['size'], $existing_size['size'] ) ) {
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
					return $this->error_result( 'No typography presets were modified. Choose a Heading or Body font, or enter a preset override (including on Unchanged rows).' );
				}

				return array(
					'ok'         => true,
					'settings'   => $updated_settings,
					'updated'    => $updated_count,
					'save_error' => 'Failed to save updated typography to the Active Kit.',
				);
			},
			true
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

				if ( \in_array( $prefix, self::EXCLUDED_RAMP_PREFIXES, true ) ) {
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
	 * @return array{ok: bool, error: string, updated: int, snapshot_at: string, restored_at: string}
	 */
	public function save_color_ramp( string $prefix, array $step_hex_map ): array {
		return $this->run_kit_transaction(
			function ( array $settings ) use ( $prefix, $step_hex_map ): array {
				$ramps      = $this->detect_color_ramps( $settings );
				$target_key = \strtolower( \trim( $prefix ) );
				if ( '' === $target_key || ! isset( $ramps[ $target_key ] ) ) {
					return $this->error_result( 'No complete 11-step Color Ramp found for prefix "' . $prefix . '".' );
				}

				$normalized_map = array();
				foreach ( self::RAMP_STEPS as $step ) {
					if ( ! \array_key_exists( $step, $step_hex_map ) || ! \is_string( $step_hex_map[ $step ] ) ) {
						return $this->error_result( 'Missing color value for Color Ramp step ' . $step . '.' );
					}

					$normalized = $this->normalize_hex( $step_hex_map[ $step ] );
					if ( null === $normalized ) {
						return $this->error_result( 'Invalid hex color "' . $step_hex_map[ $step ] . '" for step ' . $step . '.' );
					}

					$normalized_map[ $step ] = $normalized;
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

				return array(
					'ok'         => true,
					'settings'   => $updated_settings,
					'updated'    => $updated_count,
					'save_error' => 'Failed to save updated Color Ramp to the Active Kit.',
				);
			},
			true
		);
	}

	/**
	 * Restore the Active Kit's global colors and typography from the latest Kit Snapshot.
	 *
	 * @return array{ok: bool, error: string, updated: int, snapshot_at: string, restored_at: string}
	 */
	public function revert_snapshot(): array {
		return $this->run_kit_transaction(
			function ( array $settings ): array {
				$snapshot = $this->adapter->get_snapshot();
				if ( ! \is_array( $snapshot ) ) {
					return $this->error_result( 'No Kit Snapshot is available to revert.' );
				}

				$has_any = false;
				$merged  = $settings;
				foreach ( self::SNAPSHOT_SECTIONS as $section => $keys ) {
					if ( ! isset( $snapshot[ $section ] ) || ! \is_array( $snapshot[ $section ] ) ) {
						continue;
					}
					$has_any = true;
					foreach ( $keys as $key ) {
						if ( isset( $snapshot[ $section ][ $key ] ) && \is_array( $snapshot[ $section ][ $key ] ) ) {
							$merged[ $key ] = $snapshot[ $section ][ $key ];
						}
					}
				}

				if ( ! $has_any ) {
					return $this->error_result( 'The stored Kit Snapshot is empty or invalid.' );
				}

				return array(
					'ok'          => true,
					'settings'    => $merged,
					'updated'     => 0,
					'snapshot_at' => isset( $snapshot['created_at'] ) ? (string) $snapshot['created_at'] : '',
					'restored_at' => \gmdate( 'c' ),
					'save_error'  => 'Failed to restore Kit Snapshot to the Active Kit.',
				);
			},
			false
		);
	}

	/**
	 * Execute a validated Active Kit mutation inside the shared snapshot-save-flush workflow.
	 *
	 * @param callable $mutator          Receives current Kit settings; returns error result or save plan.
	 * @param bool     $capture_snapshot Whether to capture a Kit Snapshot before saving.
	 * @return array{ok: bool, error: string, updated: int, snapshot_at: string, restored_at: string}
	 */
	private function run_kit_transaction( callable $mutator, bool $capture_snapshot = true ): array {
		if ( ! $this->adapter->is_available() ) {
			return $this->error_result( 'Elementor or the Active Kit is unavailable.' );
		}

		$settings = $this->adapter->get_kit_settings();
		if ( ! \is_array( $settings ) ) {
			return $this->error_result( 'Could not read Active Kit settings.' );
		}

		$plan = $mutator( $settings );
		if ( empty( $plan['ok'] ) ) {
			return $this->error_result(
				isset( $plan['error'] ) ? (string) $plan['error'] : 'Active Kit update failed.'
			);
		}

		$snapshot_at = isset( $plan['snapshot_at'] ) ? (string) $plan['snapshot_at'] : '';
		if ( $capture_snapshot ) {
			$snapshot_at = \gmdate( 'c' );
			$snapshot    = $this->build_snapshot( $settings, $snapshot_at );
			if ( ! $this->adapter->save_snapshot( $snapshot ) ) {
				return $this->error_result( 'Failed to save Kit Snapshot. Active Kit was not modified.' );
			}
		}

		if ( ! $this->adapter->save_kit_settings( $plan['settings'] ) ) {
			$save_error = isset( $plan['save_error'] ) ? (string) $plan['save_error'] : 'Failed to save changes to the Active Kit.';
			return $this->error_result( $save_error, $snapshot_at );
		}

		$this->adapter->clear_css_cache();

		return $this->success_result(
			isset( $plan['updated'] ) ? (int) $plan['updated'] : 0,
			$snapshot_at,
			isset( $plan['restored_at'] ) ? (string) $plan['restored_at'] : ''
		);
	}

	/**
	 * Build a standardized error result payload.
	 *
	 * @param string $message     Human-readable error message.
	 * @param string $snapshot_at Optional snapshot timestamp captured before failure.
	 * @return array{ok: bool, error: string, updated: int, snapshot_at: string, restored_at: string}
	 */
	private function error_result( string $message, string $snapshot_at = '' ): array {
		return array(
			'ok'          => false,
			'error'       => $message,
			'updated'     => 0,
			'snapshot_at' => $snapshot_at,
			'restored_at' => '',
		);
	}

	/**
	 * Build a standardized success result payload.
	 *
	 * @param int    $updated     Number of updated tokens/presets.
	 * @param string $snapshot_at ISO 8601 GMT snapshot timestamp.
	 * @param string $restored_at ISO 8601 GMT restore timestamp (for revert).
	 * @return array{ok: bool, error: string, updated: int, snapshot_at: string, restored_at: string}
	 */
	private function success_result( int $updated, string $snapshot_at = '', string $restored_at = '' ): array {
		return array(
			'ok'          => true,
			'error'       => '',
			'updated'     => $updated,
			'snapshot_at' => $snapshot_at,
			'restored_at' => $restored_at,
		);
	}

	/**
	 * Compare two font size values numerically when both are numeric strings/numbers.
	 *
	 * @param mixed $size_a First size value.
	 * @param mixed $size_b Second size value.
	 * @return bool
	 */
	private function font_sizes_match( $size_a, $size_b ): bool {
		if ( \is_numeric( $size_a ) && \is_numeric( $size_b ) ) {
			return (float) $size_a === (float) $size_b;
		}

		return $size_a === $size_b;
	}

	/**
	 * Build a normalized Kit Snapshot payload from current Active Kit settings.
	 *
	 * @param array<string, mixed> $settings    Current Kit settings.
	 * @param string               $snapshot_at ISO 8601 GMT timestamp.
	 * @return array<string, mixed>
	 */
	private function build_snapshot( array $settings, string $snapshot_at ): array {
		$snapshot = array(
			'created_at' => $snapshot_at,
		);

		foreach ( self::SNAPSHOT_SECTIONS as $section => $keys ) {
			$snapshot[ $section ] = array();
			foreach ( $keys as $key ) {
				$snapshot[ $section ][ $key ] = isset( $settings[ $key ] ) && \is_array( $settings[ $key ] )
					? $settings[ $key ]
					: array();
			}
		}

		return $snapshot;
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
