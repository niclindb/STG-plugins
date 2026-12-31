<?php
/**
 * Module discovery, persistence, and bootstrapping manager.
 *
 * @package STG_Toolkit
 */

namespace STG_Toolkit;

/**
 * Manages STG Toolkit modules and their per-site enabled states.
 */
class Module_Manager {
	/**
	 * WordPress option name storing per-module boolean flags.
	 *
	 * @var string
	 */
	public const OPTION_KEY = 'stgtk_enabled_modules';

	/**
	 * Callback to read an option value.
	 *
	 * @var callable
	 */
	private $get_option;

	/**
	 * Callback to persist an option value.
	 *
	 * @var callable
	 */
	private $update_option;

	/**
	 * Registered modules keyed by slug.
	 *
	 * @var array<string, Module_Interface>
	 */
	private $modules = array();

	/**
	 * Constructor.
	 *
	 * @param callable|null $get_option    Optional option getter callback (defaults to WP get_option).
	 * @param callable|null $update_option Optional option setter callback (defaults to WP update_option).
	 */
	public function __construct( ?callable $get_option = null, ?callable $update_option = null ) {
		if ( null === $get_option ) {
			$this->get_option = function ( string $key, $default = array() ) {
				return \function_exists( 'get_option' ) ? \get_option( $key, $default ) : $default;
			};
		} else {
			$this->get_option = $get_option;
		}

		if ( null === $update_option ) {
			$this->update_option = function ( string $key, $value ) {
				return \function_exists( 'update_option' ) ? \update_option( $key, $value ) : false;
			};
		} else {
			$this->update_option = $update_option;
		}
	}

	/**
	 * Auto-discover modules matching {modules_dir}/{slug}/module.php sorted alphabetically.
	 *
	 * Each module.php file must return an instance of Module_Interface.
	 *
	 * @param string $modules_dir Absolute path to the modules directory.
	 * @return void
	 */
	public function discover_from_directory( string $modules_dir ): void {
		if ( ! \is_dir( $modules_dir ) ) {
			return;
		}

		$pattern = \rtrim( $modules_dir, '/\\' ) . '/*/module.php';
		$files   = \glob( $pattern );
		if ( ! \is_array( $files ) ) {
			return;
		}

		\sort( $files, SORT_STRING );

		foreach ( $files as $file ) {
			$module = require $file;
			if ( $module instanceof Module_Interface ) {
				$this->register( $module );
			}
		}
	}

	/**
	 * Register a module instance directly.
	 *
	 * @param Module_Interface $module Module instance.
	 * @return void
	 */
	public function register( Module_Interface $module ): void {
		$this->modules[ $module->get_slug() ] = $module;
	}

	/**
	 * Return all registered modules keyed by slug.
	 *
	 * @return array<string, Module_Interface>
	 */
	public function get_modules(): array {
		return $this->modules;
	}

	/**
	 * Check whether a registered module is currently enabled for this site.
	 *
	 * @param string $slug Module slug.
	 * @return bool
	 */
	public function is_enabled( string $slug ): bool {
		if ( ! isset( $this->modules[ $slug ] ) ) {
			return false;
		}

		$states = $this->get_saved_states();
		if ( \array_key_exists( $slug, $states ) && \is_bool( $states[ $slug ] ) ) {
			return $states[ $slug ];
		}

		return $this->modules[ $slug ]->is_default_enabled();
	}

	/**
	 * Persist the enabled state for a single registered module without touching other data.
	 *
	 * @param string $slug    Module slug.
	 * @param bool   $enabled Whether the module should be enabled.
	 * @return void
	 */
	public function set_enabled( string $slug, bool $enabled ): void {
		if ( ! isset( $this->modules[ $slug ] ) ) {
			return;
		}

		$states          = $this->get_saved_states();
		$states[ $slug ] = $enabled;
		\call_user_func( $this->update_option, self::OPTION_KEY, $states );
	}

	/**
	 * Batch-update enabled flags for known modules present in $states.
	 *
	 * Preserves any unrelated keys stored in the option array (e.g. temporarily removed modules)
	 * and leaves all other site options, Kit data, snapshots, and media untouched.
	 *
	 * @param array<string, mixed> $states Map of module slug to desired enabled state.
	 * @return void
	 */
	public function set_states( array $states ): void {
		$current = $this->get_saved_states();

		foreach ( \array_keys( $this->modules ) as $slug ) {
			if ( \array_key_exists( $slug, $states ) ) {
				$current[ $slug ] = (bool) $states[ $slug ];
			}
		}

		\call_user_func( $this->update_option, self::OPTION_KEY, $current );
	}

	/**
	 * Boot every enabled registered module and return the list of booted slugs.
	 *
	 * @return string[]
	 */
	public function boot_enabled_modules(): array {
		$booted = array();

		foreach ( $this->modules as $slug => $module ) {
			if ( $this->is_enabled( $slug ) ) {
				$module->boot();
				$booted[] = $slug;
			}
		}

		return $booted;
	}

	/**
	 * Load saved module toggle states safely as an array.
	 *
	 * @return array<string, mixed>
	 */
	private function get_saved_states(): array {
		$saved = \call_user_func( $this->get_option, self::OPTION_KEY, array() );
		return \is_array( $saved ) ? $saved : array();
	}
}
