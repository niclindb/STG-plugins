<?php
/**
 * Contract tests for Elementor_Kit_Adapter Active Kit detection and full-replacement persistence.
 *
 * @package STG_Toolkit
 */

declare( strict_types=1 );

namespace Elementor {
	if ( ! class_exists( __NAMESPACE__ . '\\Plugin', false ) ) {
		/**
		 * Minimal Elementor\Plugin stub for contract testing.
		 */
		class Plugin {
			/**
			 * @var object|null
			 */
			public static $instance = null;
		}
	}
}

namespace {
	$brand_dir = dirname( __DIR__, 2 ) . '/stg-toolkit/modules/brand-styles';
	require_once $brand_dir . '/includes/interface-kit-adapter.php';
	require_once $brand_dir . '/includes/class-elementor-kit-adapter.php';

	use STG_Toolkit\Brand_Styles\Elementor_Kit_Adapter;

	/**
	 * Fake Elementor Kit document mirroring real update_settings() recursive-merge hazard.
	 */
	class STGTK_Fake_Elementor_Kit_Document {
		/**
		 * @var int
		 */
		private $id;

		/**
		 * @var array<string, mixed>
		 */
		public $settings;

		/**
		 * @var bool
		 */
		public $fail_save = false;

		/**
		 * @var int
		 */
		public $save_calls = 0;

		/**
		 * @var int
		 */
		public $update_settings_calls = 0;

		/**
		 * @param int                  $id       Kit post ID.
		 * @param array<string, mixed> $settings Initial kit settings.
		 */
		public function __construct( int $id, array $settings ) {
			$this->id       = $id;
			$this->settings = $settings;
		}

		/**
		 * @return int
		 */
		public function get_id(): int {
			return $this->id;
		}

		/**
		 * @return array<string, mixed>
		 */
		public function get_settings(): array {
			return $this->settings;
		}

		/**
		 * Mirrors Elementor's array_replace_recursive() hazard and fails the test if ever called.
		 *
		 * @param array<string, mixed> $new_settings Partial settings update.
		 * @return void
		 */
		public function update_settings( array $new_settings ): void {
			$this->update_settings_calls++;
			$this->settings = array_replace_recursive( $this->settings, $new_settings );
			throw new RuntimeException( 'Elementor_Kit_Adapter must never call $kit->update_settings().' );
		}

		/**
		 * Mirrors Elementor's full-settings save(['settings' => ...]) contract.
		 *
		 * @param array<string, mixed> $data Document save payload.
		 * @return bool
		 */
		public function save( array $data ): bool {
			$this->save_calls++;
			if ( $this->fail_save ) {
				return false;
			}
			if ( isset( $data['settings'] ) && is_array( $data['settings'] ) ) {
				$this->settings = $data['settings'];
			}
			return true;
		}
	}

	/**
	 * Helper to run a test callback with a scoped \Elementor\Plugin::$instance stub.
	 *
	 * @param int                                 $active_id Kit active ID reported by kits_manager.
	 * @param STGTK_Fake_Elementor_Kit_Document   $kit       Fake Kit document.
	 * @param callable                            $fn        Callback receiving Elementor_Kit_Adapter.
	 * @return void
	 */
	function stgtk_with_fake_elementor( int $active_id, STGTK_Fake_Elementor_Kit_Document $kit, callable $fn ): void {
		$previous = \Elementor\Plugin::$instance;

		$kits_manager = new class( $active_id, $kit ) {
			/**
			 * @var int
			 */
			private $active_id;

			/**
			 * @var STGTK_Fake_Elementor_Kit_Document
			 */
			private $kit;

			public function __construct( int $active_id, STGTK_Fake_Elementor_Kit_Document $kit ) {
				$this->active_id = $active_id;
				$this->kit       = $kit;
			}

			public function get_active_id(): int {
				return $this->active_id;
			}

			public function get_active_kit(): STGTK_Fake_Elementor_Kit_Document {
				return $this->kit;
			}
		};

		\Elementor\Plugin::$instance = (object) array(
			'kits_manager' => $kits_manager,
		);

		try {
			$fn( new Elementor_Kit_Adapter() );
		} finally {
			\Elementor\Plugin::$instance = $previous;
		}
	}

	stgtk_test(
		'Elementor_Kit_Adapter reports unavailable when kits_manager active ID or kit ID is 0',
		function (): void {
			$zero_kit = new STGTK_Fake_Elementor_Kit_Document( 0, array() );
			stgtk_with_fake_elementor(
				12,
				$zero_kit,
				function ( Elementor_Kit_Adapter $adapter ): void {
					stgtk_assert_false( $adapter->is_available(), 'Kit with get_id() === 0 must be unavailable.' );
					stgtk_assert_same( null, $adapter->get_kit_settings() );
				}
			);

			$valid_kit = new STGTK_Fake_Elementor_Kit_Document( 12, array() );
			stgtk_with_fake_elementor(
				0,
				$valid_kit,
				function ( Elementor_Kit_Adapter $adapter ): void {
					stgtk_assert_false( $adapter->is_available(), 'kits_manager->get_active_id() === 0 must be unavailable.' );
					stgtk_assert_same( null, $adapter->get_kit_settings() );
				}
			);
		}
	);

	stgtk_test(
		'Elementor_Kit_Adapter uses save() full replacement so reverted keys and appended items are removed while preserving unmanaged keys',
		function (): void {
			$kit = new STGTK_Fake_Elementor_Kit_Document(
				42,
				array(
					'container_width'   => array(
						'unit' => 'px',
						'size' => 1240,
					),
					'system_colors'     => array(
						array( '_id' => 'primary', 'title' => 'Primary', 'color' => '#111111' ),
					),
					'custom_colors'     => array(
						array( '_id' => 'c1', 'title' => 'C1', 'color' => '#222222' ),
						array( '_id' => 'c2', 'title' => 'Appended', 'color' => '#333333' ),
					),
					'system_typography' => array(
						array(
							'_id'                    => 'primary',
							'title'                  => 'Primary',
							'typography_typography'  => 'custom',
							'typography_font_family' => 'Playfair Display',
							'typography_font_weight' => '900',
							'typography_font_size'   => array(
								'unit'  => 'px',
								'size'  => 64,
								'sizes' => array(),
							),
						),
					),
					'custom_typography' => array(),
				)
			);

			stgtk_with_fake_elementor(
				42,
				$kit,
				function ( Elementor_Kit_Adapter $adapter ) use ( $kit ): void {
					stgtk_assert_true( $adapter->is_available() );

					$reverted = array(
						'system_colors'     => array(
							array( '_id' => 'primary', 'title' => 'Primary', 'color' => '#0F1724' ),
						),
						'custom_colors'     => array(
							array( '_id' => 'c1', 'title' => 'C1', 'color' => '#222222' ),
						),
						'system_typography' => array(
							array(
								'_id'                    => 'primary',
								'title'                  => 'Primary',
								'typography_font_family' => 'Montserrat',
							),
						),
						'custom_typography' => array(),
					);

					$ok = $adapter->save_kit_settings( $reverted );
					stgtk_assert_true( $ok );
					stgtk_assert_same( 0, $kit->update_settings_calls );
					stgtk_assert_same( 1, $kit->save_calls );

					// Unmanaged setting preserved.
					stgtk_assert_same(
						array(
							'unit' => 'px',
							'size' => 1240,
						),
						$kit->settings['container_width']
					);

					// Appended color removed.
					stgtk_assert_same( 1, count( $kit->settings['custom_colors'] ) );

					// Keys added after snapshot removed cleanly.
					$saved_typo = $kit->settings['system_typography'][0];
					stgtk_assert_same( 'Montserrat', $saved_typo['typography_font_family'] );
					stgtk_assert_false( array_key_exists( 'typography_typography', $saved_typo ) );
					stgtk_assert_false( array_key_exists( 'typography_font_weight', $saved_typo ) );
					stgtk_assert_false( array_key_exists( 'typography_font_size', $saved_typo ) );
				}
			);
		}
	);

	stgtk_test(
		'Elementor_Kit_Adapter returns false when $kit->save() returns false',
		function (): void {
			$kit            = new STGTK_Fake_Elementor_Kit_Document( 42, array( 'system_colors' => array() ) );
			$kit->fail_save = true;

			stgtk_with_fake_elementor(
				42,
				$kit,
				function ( Elementor_Kit_Adapter $adapter ) use ( $kit ): void {
					$ok = $adapter->save_kit_settings( array( 'system_colors' => array() ) );
					stgtk_assert_false( $ok );
					stgtk_assert_same( 0, $kit->update_settings_calls );
					stgtk_assert_same( 1, $kit->save_calls );
				}
			);
		}
	);
}
