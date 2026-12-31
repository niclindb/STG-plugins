<?php
/**
 * Adapter contract for reading and updating the Elementor Active Kit and Kit Snapshots.
 *
 * @package STG_Toolkit
 */

namespace STG_Toolkit\Brand_Styles;

/**
 * Abstracts Elementor Active Kit access so Brand_Styles_Service stays unit-testable.
 */
interface Kit_Adapter_Interface {
	/**
	 * Whether Elementor and an Active Kit are available on this site.
	 *
	 * @return bool
	 */
	public function is_available(): bool;

	/**
	 * Read the Active Kit settings array, or null if unavailable.
	 *
	 * @return array<string, mixed>|null
	 */
	public function get_kit_settings(): ?array;

	/**
	 * Persist updated settings to the Active Kit.
	 *
	 * @param array<string, mixed> $settings Kit settings payload.
	 * @return bool
	 */
	public function save_kit_settings( array $settings ): bool;

	/**
	 * Retrieve the stored Kit Snapshot, or null if none exists.
	 *
	 * @return array<string, mixed>|null
	 */
	public function get_snapshot(): ?array;

	/**
	 * Persist a Kit Snapshot before modifying the Active Kit.
	 *
	 * @param array<string, mixed> $snapshot Snapshot payload with colors, typography, and created_at.
	 * @return bool
	 */
	public function save_snapshot( array $snapshot ): bool;

	/**
	 * Clear Elementor's generated CSS cache after Kit mutations.
	 *
	 * @return void
	 */
	public function clear_css_cache(): void;

	/**
	 * Return available fonts grouped into google, system, and custom arrays.
	 *
	 * @return array<string, array<int, string>>
	 */
	public function get_available_fonts(): array;
}
