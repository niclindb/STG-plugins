<?php
/**
 * Module contract for STG Toolkit.
 *
 * @package STG_Toolkit
 */

namespace STG_Toolkit;

/**
 * Interface implemented by every self-contained module in stg-toolkit/modules/{slug}/module.php.
 */
interface Module_Interface {
	/**
	 * Unique machine-readable slug for the module.
	 *
	 * @return string
	 */
	public function get_slug(): string;

	/**
	 * Human-readable title displayed in WP Admin.
	 *
	 * @return string
	 */
	public function get_title(): string;

	/**
	 * Short description displayed on the Modules admin tab.
	 *
	 * @return string
	 */
	public function get_description(): string;

	/**
	 * Whether the module is enabled when no saved toggle exists yet.
	 *
	 * @return bool
	 */
	public function is_default_enabled(): bool;

	/**
	 * Register the module's admin/editor hooks.
	 *
	 * @return void
	 */
	public function boot(): void;
}
