<?php
/**
 * Shared in-memory Kit adapter fake for Brand Styles PHP unit tests.
 *
 * @package STG_Toolkit
 */

declare( strict_types=1 );

use STG_Toolkit\Brand_Styles\Kit_Adapter_Interface;

if ( ! class_exists( 'STGTK_Fake_Kit_Adapter', false ) ) {
	/**
	 * In-memory Kit_Adapter_Interface fake with call counters and call-order logging.
	 */
	class STGTK_Fake_Kit_Adapter implements Kit_Adapter_Interface {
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
		 * @var array<string, array<int, string>>
		 */
		public $available_fonts = array(
			'google' => array( 'Inter', 'Merriweather', 'Playfair Display', 'Roboto' ),
			'system' => array( 'Arial', 'Georgia' ),
			'custom' => array( 'STG Custom Sans' ),
		);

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
		 * @var array<int, string>
		 */
		public $call_log = array();

		/**
		 * @param array<string, mixed>|null             $settings Initial kit settings.
		 * @param array<string, array<int, string>>|null $fonts    Optional grouped fonts list.
		 */
		public function __construct( ?array $settings = null, ?array $fonts = null ) {
			$this->settings = $settings;
			if ( null !== $fonts ) {
				$this->available_fonts = $fonts;
			}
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
			$this->call_log[] = 'save_kit_settings';
			$this->settings   = $settings;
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
			$this->call_log[] = 'save_snapshot';
			$this->snapshot   = $snapshot;
			return true;
		}

		/**
		 * @return void
		 */
		public function clear_css_cache(): void {
			$this->clear_cache_calls++;
			$this->call_log[] = 'clear_css_cache';
		}

		/**
		 * @return array<string, array<int, string>>
		 */
		public function get_available_fonts(): array {
			return $this->available_fonts;
		}
	}
}
