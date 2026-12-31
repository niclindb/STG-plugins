<?php
/**
 * Live WordPress + Elementor Active Kit adapter implementation.
 *
 * @package STG_Toolkit
 */

namespace STG_Toolkit\Brand_Styles;

/**
 * Connects Brand_Styles_Service to Elementor's Active Kit, Fonts registry, CSS cache, and WP options.
 */
class Elementor_Kit_Adapter implements Kit_Adapter_Interface {
	/**
	 * WordPress option name storing the latest Kit Snapshot.
	 *
	 * @var string
	 */
	public const SNAPSHOT_OPTION_KEY = 'stgtk_kit_snapshot';

	/**
	 * Kit settings keys managed by Brand Styles.
	 *
	 * @var string[]
	 */
	private const MANAGED_KEYS = array(
		'system_colors',
		'custom_colors',
		'system_typography',
		'custom_typography',
	);

	/**
	 * {@inheritdoc}
	 */
	public function is_available(): bool {
		return null !== $this->get_active_kit();
	}

	/**
	 * {@inheritdoc}
	 */
	public function get_kit_settings(): ?array {
		$kit = $this->get_active_kit();
		if ( null === $kit ) {
			return null;
		}

		$settings = $kit->get_settings();
		if ( ! \is_array( $settings ) ) {
			$settings = array();
		}

		foreach ( self::MANAGED_KEYS as $key ) {
			if ( ! isset( $settings[ $key ] ) || ! \is_array( $settings[ $key ] ) ) {
				$settings[ $key ] = array();
			}
		}

		return $settings;
	}

	/**
	 * {@inheritdoc}
	 */
	public function save_kit_settings( array $settings ): bool {
		$kit = $this->get_active_kit();
		if ( null === $kit || ! \method_exists( $kit, 'save' ) ) {
			return false;
		}

		$existing    = $kit->get_settings();
		$merged      = \is_array( $existing ) ? $existing : array();
		$has_managed = false;

		foreach ( self::MANAGED_KEYS as $key ) {
			if ( \array_key_exists( $key, $settings ) && \is_array( $settings[ $key ] ) ) {
				$merged[ $key ] = $settings[ $key ];
				$has_managed    = true;
			}
		}

		if ( ! $has_managed ) {
			return false;
		}

		// Never call update_settings(): Elementor uses array_replace_recursive(), which breaks Kit Snapshot revert.
		$saved = $kit->save( array( 'settings' => $merged ) );
		return false !== $saved;
	}

	/**
	 * {@inheritdoc}
	 */
	public function get_snapshot(): ?array {
		if ( ! \function_exists( 'get_option' ) ) {
			return null;
		}

		$snapshot = \get_option( self::SNAPSHOT_OPTION_KEY, null );
		return \is_array( $snapshot ) ? $snapshot : null;
	}

	/**
	 * {@inheritdoc}
	 */
	public function save_snapshot( array $snapshot ): bool {
		if ( ! \function_exists( 'update_option' ) ) {
			return false;
		}

		$updated = \update_option( self::SNAPSHOT_OPTION_KEY, $snapshot, false );
		if ( $updated ) {
			return true;
		}

		// WordPress returns false when the stored value is already identical.
		return \function_exists( 'get_option' ) && \get_option( self::SNAPSHOT_OPTION_KEY, null ) === $snapshot;
	}

	/**
	 * {@inheritdoc}
	 */
	public function clear_css_cache(): void {
		if (
			\class_exists( '\Elementor\Plugin' )
			&& isset( \Elementor\Plugin::$instance )
			&& isset( \Elementor\Plugin::$instance->files_manager )
			&& \is_object( \Elementor\Plugin::$instance->files_manager )
			&& \method_exists( \Elementor\Plugin::$instance->files_manager, 'clear_cache' )
		) {
			\Elementor\Plugin::$instance->files_manager->clear_cache();
		}
	}

	/**
	 * {@inheritdoc}
	 */
	public function get_available_fonts(): array {
		$grouped = array(
			'google' => array(),
			'system' => array(),
			'custom' => array(),
		);

		if ( \class_exists( '\Elementor\Fonts' ) && \method_exists( '\Elementor\Fonts', 'get_fonts_by_groups' ) ) {
			$google_constant = \defined( '\Elementor\Fonts::GOOGLE' ) ? \Elementor\Fonts::GOOGLE : 'googlefonts';
			$system_constant = \defined( '\Elementor\Fonts::SYSTEM' ) ? \Elementor\Fonts::SYSTEM : 'system';
			$custom_constant = \defined( '\Elementor\Fonts::CUSTOM' ) ? \Elementor\Fonts::CUSTOM : 'custom';

			$google = \Elementor\Fonts::get_fonts_by_groups( array( $google_constant ) );
			$system = \Elementor\Fonts::get_fonts_by_groups( array( $system_constant ) );
			$custom = \Elementor\Fonts::get_fonts_by_groups( array( $custom_constant ) );

			$grouped['google'] = \is_array( $google ) ? \array_values( \array_map( 'strval', \array_keys( $google ) ) ) : array();
			$grouped['system'] = \is_array( $system ) ? \array_values( \array_map( 'strval', \array_keys( $system ) ) ) : array();
			$grouped['custom'] = \is_array( $custom ) ? \array_values( \array_map( 'strval', \array_keys( $custom ) ) ) : array();

			\sort( $grouped['google'], SORT_NATURAL | SORT_FLAG_CASE );
			\sort( $grouped['system'], SORT_NATURAL | SORT_FLAG_CASE );
			\sort( $grouped['custom'], SORT_NATURAL | SORT_FLAG_CASE );

			return $grouped;
		}

		$grouped['google'] = array(
			'Inter',
			'Lato',
			'Merriweather',
			'Montserrat',
			'Open Sans',
			'Playfair Display',
			'Poppins',
			'Roboto',
			'Source Sans 3',
		);
		$grouped['system'] = array(
			'Arial',
			'Georgia',
			'Helvetica',
			'Tahoma',
			'Times New Roman',
			'Trebuchet MS',
			'Verdana',
		);

		return $grouped;
	}

	/**
	 * Safely fetch the Elementor Active Kit document object.
	 *
	 * @return object|null
	 */
	private function get_active_kit() {
		if ( ! \class_exists( '\Elementor\Plugin' ) ) {
			return null;
		}

		$instance = \Elementor\Plugin::$instance ?? null;
		if ( ! \is_object( $instance ) || ! isset( $instance->kits_manager ) || ! \is_object( $instance->kits_manager ) ) {
			return null;
		}

		if ( \method_exists( $instance->kits_manager, 'get_active_id' ) ) {
			if ( (int) $instance->kits_manager->get_active_id() <= 0 ) {
				return null;
			}
		}

		if ( ! \method_exists( $instance->kits_manager, 'get_active_kit' ) ) {
			return null;
		}

		$kit = $instance->kits_manager->get_active_kit();
		if ( ! \is_object( $kit ) || ! \method_exists( $kit, 'get_settings' ) ) {
			return null;
		}

		if ( \method_exists( $kit, 'get_id' ) && (int) $kit->get_id() <= 0 ) {
			return null;
		}

		return $kit;
	}
}
