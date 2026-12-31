<?php
/**
 * Unit tests for Module_Manager, Admin_Page tab ordering, and zero frontend hooks.
 *
 * @package STG_Toolkit
 */

declare( strict_types=1 );

$plugin_dir = dirname( __DIR__, 2 ) . '/stg-toolkit';

require_once $plugin_dir . '/includes/interface-module.php';
require_once $plugin_dir . '/includes/class-module-manager.php';
require_once $plugin_dir . '/includes/class-admin-page.php';

use STG_Toolkit\Admin_Page;
use STG_Toolkit\Module_Interface;
use STG_Toolkit\Module_Manager;

/**
 * Simple fake module implementation for unit tests.
 */
class STGTK_Test_Module implements Module_Interface {
	/**
	 * @var string
	 */
	private $slug;

	/**
	 * @var string
	 */
	private $title;

	/**
	 * @var string
	 */
	private $description;

	/**
	 * @var bool
	 */
	private $default_enabled;

	/**
	 * @var int
	 */
	public $boot_count = 0;

	/**
	 * @param string $slug            Module slug.
	 * @param string $title           Module title.
	 * @param string $description     Module description.
	 * @param bool   $default_enabled Default enabled state.
	 */
	public function __construct(
		string $slug,
		string $title = 'Test Module',
		string $description = 'Test description',
		bool $default_enabled = true
	) {
		$this->slug            = $slug;
		$this->title           = $title;
		$this->description     = $description;
		$this->default_enabled = $default_enabled;
	}

	/**
	 * @return string
	 */
	public function get_slug(): string {
		return $this->slug;
	}

	/**
	 * @return string
	 */
	public function get_title(): string {
		return $this->title;
	}

	/**
	 * @return string
	 */
	public function get_description(): string {
		return $this->description;
	}

	/**
	 * @return bool
	 */
	public function is_default_enabled(): bool {
		return $this->default_enabled;
	}

	/**
	 * @return void
	 */
	public function boot(): void {
		$this->boot_count++;
	}
}

/**
 * Recursively remove a temporary directory.
 *
 * @param string $dir Directory path.
 * @return void
 */
function stgtk_test_rmdir( string $dir ): void {
	if ( ! is_dir( $dir ) ) {
		return;
	}
	$items = scandir( $dir );
	if ( ! is_array( $items ) ) {
		return;
	}
	foreach ( $items as $item ) {
		if ( '.' === $item || '..' === $item ) {
			continue;
		}
		$path = $dir . '/' . $item;
		if ( is_dir( $path ) ) {
			stgtk_test_rmdir( $path );
		} else {
			unlink( $path );
		}
	}
	rmdir( $dir );
}

stgtk_test(
	'auto-discovers */module.php returning Module_Interface sorted alphabetically',
	function (): void {
		$tmp = sys_get_temp_dir() . '/stgtk_test_' . uniqid( '', true );
		mkdir( $tmp . '/zeta', 0755, true );
		mkdir( $tmp . '/alpha', 0755, true );
		mkdir( $tmp . '/invalid', 0755, true );
		mkdir( $tmp . '/empty', 0755, true );

		file_put_contents(
			$tmp . '/zeta/module.php',
			"<?php\nreturn new STGTK_Test_Module('zeta', 'Zeta');\n"
		);
		file_put_contents(
			$tmp . '/alpha/module.php',
			"<?php\nreturn new STGTK_Test_Module('alpha', 'Alpha');\n"
		);
		file_put_contents(
			$tmp . '/invalid/module.php',
			"<?php\nreturn new stdClass();\n"
		);

		try {
			$store   = array();
			$get     = function ( string $key, $default = array() ) use ( &$store ) {
				return array_key_exists( $key, $store ) ? $store[ $key ] : $default;
			};
			$update  = function ( string $key, $value ) use ( &$store ): bool {
				$store[ $key ] = $value;
				return true;
			};
			$manager = new Module_Manager( $get, $update );
			$manager->discover_from_directory( $tmp );

			$modules = $manager->get_modules();
			stgtk_assert_same( array( 'alpha', 'zeta' ), array_keys( $modules ) );
			stgtk_assert_same( 'Alpha', $modules['alpha']->get_title() );
			stgtk_assert_same( 'Zeta', $modules['zeta']->get_title() );
		} finally {
			stgtk_test_rmdir( $tmp );
		}
	}
);

stgtk_test(
	'uses module default enabled state when option is empty',
	function (): void {
		$store  = array();
		$get    = function ( string $key, $default = array() ) use ( &$store ) {
			return array_key_exists( $key, $store ) ? $store[ $key ] : $default;
		};
		$update = function ( string $key, $value ) use ( &$store ): bool {
			$store[ $key ] = $value;
			return true;
		};

		$manager = new Module_Manager( $get, $update );
		$manager->register( new STGTK_Test_Module( 'brand-styles', 'Brand Styles', 'Desc', true ) );
		$manager->register( new STGTK_Test_Module( 'optional-mod', 'Optional', 'Desc', false ) );

		stgtk_assert_true( $manager->is_enabled( 'brand-styles' ) );
		stgtk_assert_false( $manager->is_enabled( 'optional-mod' ) );
	}
);

stgtk_test(
	'persists per-site toggles via injected option callbacks',
	function (): void {
		$store  = array();
		$get    = function ( string $key, $default = array() ) use ( &$store ) {
			return array_key_exists( $key, $store ) ? $store[ $key ] : $default;
		};
		$update = function ( string $key, $value ) use ( &$store ): bool {
			$store[ $key ] = $value;
			return true;
		};

		$manager = new Module_Manager( $get, $update );
		$manager->register( new STGTK_Test_Module( 'brand-styles' ) );
		$manager->register( new STGTK_Test_Module( 'minutes' ) );

		$manager->set_states( array( 'minutes' => false ) );
		stgtk_assert_true( $manager->is_enabled( 'brand-styles' ) );
		stgtk_assert_false( $manager->is_enabled( 'minutes' ) );
		stgtk_assert_same( array( 'minutes' => false ), $store['stgtk_enabled_modules'] );

		$manager->set_states(
			array(
				'brand-styles' => false,
				'minutes'      => true,
			)
		);
		stgtk_assert_false( $manager->is_enabled( 'brand-styles' ) );
		stgtk_assert_true( $manager->is_enabled( 'minutes' ) );
		stgtk_assert_same(
			array(
				'minutes'      => true,
				'brand-styles' => false,
			),
			$store['stgtk_enabled_modules']
		);
	}
);

stgtk_test(
	'disabling a module prevents boot without deleting other options or data',
	function (): void {
		$store  = array(
			'stgtk_enabled_modules' => array(
				'brand-styles' => true,
				'minutes'      => false,
			),
			'stgtk_kit_snapshots'   => array(
				array( 'id' => 'snap-1', 'colors' => array( '#112233' ) ),
			),
			'other_plugin_option'   => 'keep-me',
		);
		$get    = function ( string $key, $default = array() ) use ( &$store ) {
			return array_key_exists( $key, $store ) ? $store[ $key ] : $default;
		};
		$update = function ( string $key, $value ) use ( &$store ): bool {
			$store[ $key ] = $value;
			return true;
		};

		$brand   = new STGTK_Test_Module( 'brand-styles' );
		$minutes = new STGTK_Test_Module( 'minutes' );

		$manager = new Module_Manager( $get, $update );
		$manager->register( $brand );
		$manager->register( $minutes );

		$booted = $manager->boot_enabled_modules();

		stgtk_assert_same( array( 'brand-styles' ), $booted );
		stgtk_assert_same( 1, $brand->boot_count );
		stgtk_assert_same( 0, $minutes->boot_count );

		$manager->set_states( array( 'brand-styles' => false ) );
		stgtk_assert_false( $manager->is_enabled( 'brand-styles' ) );
		stgtk_assert_same(
			array( array( 'id' => 'snap-1', 'colors' => array( '#112233' ) ) ),
			$store['stgtk_kit_snapshots']
		);
		stgtk_assert_same( 'keep-me', $store['other_plugin_option'] );
	}
);

stgtk_test(
	'no PHP file under stg-toolkit contains frontend hooks',
	function () use ( $plugin_dir ): void {
		$forbidden = array(
			'wp_enqueue_scripts',
			'wp_head',
			'wp_footer',
			'template_redirect',
			'elementor/frontend/',
		);

		$iterator = new RecursiveIteratorIterator(
			new RecursiveDirectoryIterator( $plugin_dir, FilesystemIterator::SKIP_DOTS )
		);

		$scanned = 0;
		foreach ( $iterator as $file ) {
			if ( ! $file->isFile() || 'php' !== strtolower( $file->getExtension() ) ) {
				continue;
			}
			$scanned++;
			$path    = $file->getPathname();
			$content = file_get_contents( $path );
			stgtk_assert_true( is_string( $content ), 'Failed to read PHP file: ' . $path );

			foreach ( $forbidden as $hook ) {
				stgtk_assert_false(
					false !== strpos( $content, $hook ),
					'Forbidden frontend hook "' . $hook . '" found in ' . $path
				);
			}
		}

		stgtk_assert_true( $scanned > 0, 'Expected to scan at least one PHP file under stg-toolkit/' );
	}
);

stgtk_test(
	'unknown or invalid module slugs in saved state do not crash discovery or boot',
	function (): void {
		$store  = array(
			'stgtk_enabled_modules' => array(
				'ghost-module' => true,
				'legacy-mod'   => false,
				'brand-styles' => 'not-a-bool',
				'minutes'      => false,
			),
		);
		$get    = function ( string $key, $default = array() ) use ( &$store ) {
			return array_key_exists( $key, $store ) ? $store[ $key ] : $default;
		};
		$update = function ( string $key, $value ) use ( &$store ): bool {
			$store[ $key ] = $value;
			return true;
		};

		$brand   = new STGTK_Test_Module( 'brand-styles', 'Brand Styles', 'Desc', true );
		$minutes = new STGTK_Test_Module( 'minutes', 'Minutes', 'Desc', true );

		$manager = new Module_Manager( $get, $update );
		$manager->register( $brand );
		$manager->register( $minutes );

		$booted = $manager->boot_enabled_modules();
		stgtk_assert_same( array( 'brand-styles' ), $booted );
		stgtk_assert_same( 1, $brand->boot_count );
		stgtk_assert_same( 0, $minutes->boot_count );
		stgtk_assert_false( $manager->is_enabled( 'ghost-module' ) );

		$manager->set_states(
			array(
				'ghost-module' => true,
				'minutes'      => true,
			)
		);
		stgtk_assert_true( $manager->is_enabled( 'minutes' ) );
		stgtk_assert_true( $store['stgtk_enabled_modules']['ghost-module'] );
	}
);

stgtk_test(
	'Admin_Page orders tabs by priority with Modules last at 100',
	function (): void {
		$store   = array();
		$get     = function ( string $key, $default = array() ) use ( &$store ) {
			return array_key_exists( $key, $store ) ? $store[ $key ] : $default;
		};
		$update  = function ( string $key, $value ) use ( &$store ): bool {
			$store[ $key ] = $value;
			return true;
		};
		$manager = new Module_Manager( $get, $update );
		$page    = new Admin_Page( $manager );

		$initial_tabs = $page->get_registered_tabs();
		stgtk_assert_same( 1, count( $initial_tabs ) );
		stgtk_assert_same( 'modules', $initial_tabs[0]['slug'] );
		stgtk_assert_same( 100, $initial_tabs[0]['priority'] );

		$page->register_tab( 'minutes', 'Minutes', function (): void {}, 20 );
		$page->register_tab( 'brand-styles', 'Brand Styles', function (): void {}, 10 );

		$ordered = $page->get_registered_tabs();
		stgtk_assert_same(
			array( 'brand-styles', 'minutes', 'modules' ),
			array_column( $ordered, 'slug' )
		);
	}
);

stgtk_test(
	'Admin_Page::resolve_active_tab picks valid tab, falls back to lowest priority, or modules when none exist',
	function (): void {
		$store   = array();
		$get     = function ( string $key, $default = array() ) use ( &$store ) {
			return array_key_exists( $key, $store ) ? $store[ $key ] : $default;
		};
		$update  = function ( string $key, $value ) use ( &$store ): bool {
			$store[ $key ] = $value;
			return true;
		};
		$manager = new Module_Manager( $get, $update );

		$empty_page = new Admin_Page( $manager );
		stgtk_assert_same( 'modules', $empty_page->resolve_active_tab() );
		stgtk_assert_same( 'modules', $empty_page->resolve_active_tab( 'nonexistent' ) );

		$page = new Admin_Page( $manager );
		$page->register_tab( 'minutes', 'Minutes', function (): void {}, 20 );
		$page->register_tab( 'brand-styles', 'Brand Styles', function (): void {}, 10 );

		stgtk_assert_same( 'minutes', $page->resolve_active_tab( 'minutes' ) );
		stgtk_assert_same( 'modules', $page->resolve_active_tab( 'modules' ) );
		stgtk_assert_same( 'brand-styles', $page->resolve_active_tab( 'unknown-tab' ) );
		stgtk_assert_same( 'brand-styles', $page->resolve_active_tab( '' ) );

		$previous_get = $_GET;
		try {
			unset( $_GET['tab'] );
			stgtk_assert_same( 'brand-styles', $page->resolve_active_tab() );

			$_GET['tab'] = 'MINUTES!';
			stgtk_assert_same( 'minutes', $page->resolve_active_tab() );

			$_GET['tab'] = 'does-not-exist';
			stgtk_assert_same( 'brand-styles', $page->resolve_active_tab() );
		} finally {
			$_GET = $previous_get;
		}
	}
);

stgtk_test(
	'Admin_Page::enqueue_active_tab_assets invokes only active tab callback on matching hook',
	function (): void {
		$store   = array();
		$get     = function ( string $key, $default = array() ) use ( &$store ) {
			return array_key_exists( $key, $store ) ? $store[ $key ] : $default;
		};
		$update  = function ( string $key, $value ) use ( &$store ): bool {
			$store[ $key ] = $value;
			return true;
		};
		$manager = new Module_Manager( $get, $update );
		$page    = new Admin_Page( $manager );

		$calls = array();
		$page->register_tab(
			'brand-styles',
			'Brand Styles',
			function (): void {},
			10,
			function ( string $hook ) use ( &$calls ): void {
				$calls[] = 'brand-styles:' . $hook;
			}
		);
		$page->register_tab(
			'minutes',
			'Minutes',
			function (): void {},
			20,
			function ( string $hook ) use ( &$calls ): void {
				$calls[] = 'minutes:' . $hook;
			}
		);
		$page->register_tab( 'no-assets', 'No Assets', function (): void {}, 30 );

		$prop = new ReflectionProperty( Admin_Page::class, 'hook_suffix' );
		if ( PHP_VERSION_ID < 80100 ) {
			$prop->setAccessible( true );
		}
		$prop->setValue( $page, 'toplevel_page_stg-toolkit' );

		stgtk_assert_false( $page->enqueue_active_tab_assets( '', 'brand-styles' ) );
		stgtk_assert_false( $page->enqueue_active_tab_assets( 'edit.php', 'brand-styles' ) );
		stgtk_assert_same( array(), $calls );

		stgtk_assert_true( $page->enqueue_active_tab_assets( 'toplevel_page_stg-toolkit', 'minutes' ) );
		stgtk_assert_same( array( 'minutes:toplevel_page_stg-toolkit' ), $calls );

		stgtk_assert_false( $page->enqueue_active_tab_assets( 'toplevel_page_stg-toolkit', 'modules' ) );
		stgtk_assert_false( $page->enqueue_active_tab_assets( 'toplevel_page_stg-toolkit', 'no-assets' ) );
		stgtk_assert_same( array( 'minutes:toplevel_page_stg-toolkit' ), $calls );

		stgtk_assert_true( $page->enqueue_active_tab_assets( 'toplevel_page_stg-toolkit' ) );
		stgtk_assert_same(
			array(
				'minutes:toplevel_page_stg-toolkit',
				'brand-styles:toplevel_page_stg-toolkit',
			),
			$calls
		);
	}
);

stgtk_test(
	'Admin_Page::process_modules_submission sanitizes slugs and persists states without touching unrelated options',
	function (): void {
		$store   = array(
			'stgtk_enabled_modules' => array(
				'legacy-module' => true,
				'brand-styles'  => true,
				'minutes'       => false,
			),
			'stgtk_kit_snapshots'   => array( 'snap-1' ),
			'unrelated_option'      => 'preserve',
		);
		$get     = function ( string $key, $default = array() ) use ( &$store ) {
			return array_key_exists( $key, $store ) ? $store[ $key ] : $default;
		};
		$update  = function ( string $key, $value ) use ( &$store ): bool {
			$store[ $key ] = $value;
			return true;
		};
		$manager = new Module_Manager( $get, $update );
		$manager->register( new STGTK_Test_Module( 'brand-styles' ) );
		$manager->register( new STGTK_Test_Module( 'minutes' ) );

		$page    = new Admin_Page( $manager );
		$updated = $page->process_modules_submission(
			array(
				'MINUTES!' => '1',
				'unknown'  => '1',
				'brand-styles' => array( 'invalid' ),
			)
		);

		stgtk_assert_same(
			array(
				'brand-styles' => false,
				'minutes'      => true,
			),
			$updated
		);
		stgtk_assert_false( $manager->is_enabled( 'brand-styles' ) );
		stgtk_assert_true( $manager->is_enabled( 'minutes' ) );
		stgtk_assert_same(
			array(
				'legacy-module' => true,
				'brand-styles'  => false,
				'minutes'       => true,
			),
			$store['stgtk_enabled_modules']
		);
		stgtk_assert_same( array( 'snap-1' ), $store['stgtk_kit_snapshots'] );
		stgtk_assert_same( 'preserve', $store['unrelated_option'] );
	}
);
