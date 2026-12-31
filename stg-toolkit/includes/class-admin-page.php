<?php
/**
 * Top-level WP Admin page and tabbed navigation shell for STG Toolkit.
 *
 * @package STG_Toolkit
 */

namespace STG_Toolkit;

/**
 * Registers the single STG Toolkit WP Admin menu and renders module tabs plus the Modules tab.
 */
class Admin_Page {
	/**
	 * Top-level admin menu slug.
	 *
	 * @var string
	 */
	public const PAGE_SLUG = 'stg-toolkit';

	/**
	 * Slug for the built-in Modules toggle tab.
	 *
	 * @var string
	 */
	public const MODULES_TAB_SLUG = 'modules';

	/**
	 * Priority for the built-in Modules toggle tab.
	 *
	 * @var int
	 */
	public const MODULES_TAB_PRIORITY = 100;

	/**
	 * Nonce action for saving module toggles.
	 *
	 * @var string
	 */
	public const NONCE_ACTION = 'stgtk_save_modules';

	/**
	 * Nonce field name for saving module toggles.
	 *
	 * @var string
	 */
	public const NONCE_FIELD = 'stgtk_modules_nonce';

	/**
	 * Optional singleton reference for module access.
	 *
	 * @var Admin_Page|null
	 */
	private static $instance = null;

	/**
	 * Module manager instance.
	 *
	 * @var Module_Manager
	 */
	private $module_manager;

	/**
	 * Registered tabs keyed by slug.
	 *
	 * @var array<string, array{slug: string, label: string, callback: callable, priority: int}>
	 */
	private $tabs = array();

	/**
	 * Tracks whether the stgtk_register_admin_tabs hook has fired.
	 *
	 * @var bool
	 */
	private $tabs_collected = false;

	/**
	 * Constructor.
	 *
	 * @param Module_Manager $module_manager Module manager instance.
	 */
	public function __construct( Module_Manager $module_manager ) {
		$this->module_manager = $module_manager;
		$this->register_tab(
			self::MODULES_TAB_SLUG,
			\function_exists( '__' ) ? \__( 'Modules', 'stg-toolkit' ) : 'Modules',
			array( $this, 'render_modules_tab' ),
			self::MODULES_TAB_PRIORITY
		);
	}

	/**
	 * Store the active Admin_Page instance.
	 *
	 * @param Admin_Page $instance Admin page instance.
	 * @return void
	 */
	public static function set_instance( Admin_Page $instance ): void {
		self::$instance = $instance;
	}

	/**
	 * Retrieve the active Admin_Page instance, if set.
	 *
	 * @return Admin_Page|null
	 */
	public static function get_instance(): ?self {
		return self::$instance;
	}

	/**
	 * Attach WordPress admin hooks.
	 *
	 * @return void
	 */
	public function register_hooks(): void {
		\add_action( 'admin_menu', array( $this, 'add_menu_page' ) );
		\add_action( 'admin_init', array( $this, 'handle_modules_save' ) );
	}

	/**
	 * Register a tab on the STG Toolkit admin page.
	 *
	 * Lower priority numbers appear first and become the default tab.
	 *
	 * @param string   $slug            Unique tab slug.
	 * @param string   $label           Human-readable tab label.
	 * @param callable $render_callback Callback outputting the tab content.
	 * @param int      $priority        Sort order priority (default 20).
	 * @return void
	 */
	public function register_tab( string $slug, string $label, callable $render_callback, int $priority = 20 ): void {
		$clean_slug                = $this->sanitize_tab_slug( $slug );
		$this->tabs[ $clean_slug ] = array(
			'slug'     => $clean_slug,
			'label'    => $label,
			'callback' => $render_callback,
			'priority' => $priority,
		);
	}

	/**
	 * Return all registered tabs ordered by priority ascending, then slug ascending.
	 *
	 * @return array<int, array{slug: string, label: string, callback: callable, priority: int}>
	 */
	public function get_registered_tabs(): array {
		$this->collect_tabs();

		$tabs = \array_values( $this->tabs );
		\usort(
			$tabs,
			function ( array $a, array $b ): int {
				if ( $a['priority'] !== $b['priority'] ) {
					return $a['priority'] <=> $b['priority'];
				}
				return \strcmp( $a['slug'], $b['slug'] );
			}
		);

		return $tabs;
	}

	/**
	 * Determine the default active tab slug.
	 *
	 * @return string
	 */
	public function get_default_tab_slug(): string {
		$tabs = $this->get_registered_tabs();
		if ( ! empty( $tabs ) ) {
			return $tabs[0]['slug'];
		}

		return self::MODULES_TAB_SLUG;
	}

	/**
	 * Register the single top-level STG Toolkit WP Admin menu.
	 *
	 * @return void
	 */
	public function add_menu_page(): void {
		\add_menu_page(
			\__( 'STG Toolkit', 'stg-toolkit' ),
			\__( 'STG Toolkit', 'stg-toolkit' ),
			'manage_options',
			self::PAGE_SLUG,
			array( $this, 'render_page' ),
			'dashicons-admin-tools'
		);
	}

	/**
	 * Handle nonce-protected Modules tab form submissions.
	 *
	 * @return void
	 */
	public function handle_modules_save(): void {
		if ( ! isset( $_SERVER['REQUEST_METHOD'] ) || 'POST' !== $_SERVER['REQUEST_METHOD'] ) {
			return;
		}

		if ( ! isset( $_POST['stgtk_action'] ) || 'save_modules' !== $_POST['stgtk_action'] ) {
			return;
		}

		if ( ! \current_user_can( 'manage_options' ) ) {
			\wp_die( \esc_html__( 'You do not have permission to manage STG Toolkit modules.', 'stg-toolkit' ) );
		}

		\check_admin_referer( self::NONCE_ACTION, self::NONCE_FIELD );

		$raw_submitted = isset( $_POST['stgtk_modules'] ) && \is_array( $_POST['stgtk_modules'] )
			// phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized
			? \wp_unslash( $_POST['stgtk_modules'] )
			: array();

		$states = array();
		foreach ( \array_keys( $this->module_manager->get_modules() ) as $slug ) {
			$states[ $slug ] = isset( $raw_submitted[ $slug ] ) && '1' === (string) $raw_submitted[ $slug ];
		}

		$this->module_manager->set_states( $states );

		$redirect_url = \add_query_arg(
			array(
				'page'                => self::PAGE_SLUG,
				'tab'                 => self::MODULES_TAB_SLUG,
				'stgtk_modules_saved' => '1',
			),
			\admin_url( 'admin.php' )
		);

		\wp_safe_redirect( $redirect_url );
		exit;
	}

	/**
	 * Render the STG Toolkit admin page shell and active tab.
	 *
	 * @return void
	 */
	public function render_page(): void {
		if ( ! \current_user_can( 'manage_options' ) ) {
			return;
		}

		$tabs          = $this->get_registered_tabs();
		$tabs_by_slug  = array();
		foreach ( $tabs as $tab ) {
			$tabs_by_slug[ $tab['slug'] ] = $tab;
		}

		$default_slug = $this->get_default_tab_slug();
		$requested    = isset( $_GET['tab'] ) ? $this->sanitize_tab_slug( (string) \wp_unslash( $_GET['tab'] ) ) : $default_slug; // phpcs:ignore WordPress.Security.NonceVerification.Recommended
		$active_slug  = isset( $tabs_by_slug[ $requested ] ) ? $requested : $default_slug;
		$active_tab   = $tabs_by_slug[ $active_slug ];

		echo '<div class="wrap">';
		echo '<h1>' . \esc_html__( 'STG Toolkit', 'stg-toolkit' ) . '</h1>';

		echo '<nav class="nav-tab-wrapper" aria-label="' . \esc_attr__( 'STG Toolkit sections', 'stg-toolkit' ) . '">';
		foreach ( $tabs as $tab ) {
			$url     = \add_query_arg(
				array(
					'page' => self::PAGE_SLUG,
					'tab'  => $tab['slug'],
				),
				\admin_url( 'admin.php' )
			);
			$classes = 'nav-tab' . ( $tab['slug'] === $active_slug ? ' nav-tab-active' : '' );
			echo '<a href="' . \esc_url( $url ) . '" class="' . \esc_attr( $classes ) . '">' . \esc_html( $tab['label'] ) . '</a>';
		}
		echo '</nav>';

		\call_user_func( $active_tab['callback'] );

		echo '</div>';
	}

	/**
	 * Render the built-in Modules enable/disable tab.
	 *
	 * @return void
	 */
	public function render_modules_tab(): void {
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended
		if ( isset( $_GET['stgtk_modules_saved'] ) && '1' === (string) $_GET['stgtk_modules_saved'] ) {
			echo '<div class="notice notice-success is-dismissible"><p>'
				. \esc_html__( 'Module settings saved.', 'stg-toolkit' )
				. '</p></div>';
		}

		$modules  = $this->module_manager->get_modules();
		$form_url = \add_query_arg(
			array(
				'page' => self::PAGE_SLUG,
				'tab'  => self::MODULES_TAB_SLUG,
			),
			\admin_url( 'admin.php' )
		);

		echo '<h2>' . \esc_html__( 'Modules', 'stg-toolkit' ) . '</h2>';
		echo '<p>' . \esc_html__( 'Enable or disable STG Toolkit modules for this site. Disabling a module stops it from loading without deleting any saved data, Kit snapshots, or media.', 'stg-toolkit' ) . '</p>';

		if ( empty( $modules ) ) {
			echo '<p><em>' . \esc_html__( 'No modules are currently installed.', 'stg-toolkit' ) . '</em></p>';
			return;
		}

		echo '<form method="post" action="' . \esc_url( $form_url ) . '">';
		\wp_nonce_field( self::NONCE_ACTION, self::NONCE_FIELD );
		echo '<input type="hidden" name="stgtk_action" value="save_modules" />';

		echo '<table class="form-table" role="presentation"><tbody>';
		foreach ( $modules as $slug => $module ) {
			$checked  = $this->module_manager->is_enabled( $slug );
			$field_id = 'stgtk-module-' . $slug;
			echo '<tr>';
			echo '<th scope="row"><label for="' . \esc_attr( $field_id ) . '">' . \esc_html( $module->get_title() ) . '</label></th>';
			echo '<td>';
			echo '<label for="' . \esc_attr( $field_id ) . '">';
			echo '<input type="checkbox" id="' . \esc_attr( $field_id ) . '" name="stgtk_modules[' . \esc_attr( $slug ) . ']" value="1" ' . \checked( $checked, true, false ) . ' /> ';
			echo \esc_html( $module->get_description() );
			echo '</label>';
			echo '</td>';
			echo '</tr>';
		}
		echo '</tbody></table>';

		\submit_button( \__( 'Save Modules', 'stg-toolkit' ) );
		echo '</form>';
	}

	/**
	 * Allow enabled modules to register tabs via the stgtk_register_admin_tabs action once.
	 *
	 * @return void
	 */
	private function collect_tabs(): void {
		if ( $this->tabs_collected ) {
			return;
		}

		$this->tabs_collected = true;
		if ( \function_exists( 'do_action' ) ) {
			\do_action( 'stgtk_register_admin_tabs', $this );
		}
	}

	/**
	 * Sanitize a tab slug cleanly with or without WordPress loaded.
	 *
	 * @param string $slug Raw slug.
	 * @return string
	 */
	private function sanitize_tab_slug( string $slug ): string {
		if ( \function_exists( 'sanitize_key' ) ) {
			return \sanitize_key( $slug );
		}

		return (string) \preg_replace( '/[^a-z0-9_-]/', '', \strtolower( $slug ) );
	}
}
