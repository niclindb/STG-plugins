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
	 * Module manager instance.
	 *
	 * @var Module_Manager
	 */
	private $module_manager;

	/**
	 * Hook suffix returned by add_menu_page().
	 *
	 * @var string
	 */
	private $hook_suffix = '';

	/**
	 * Registered tabs keyed by slug.
	 *
	 * @var array<string, array{slug: string, label: string, callback: callable, priority: int, enqueue_callback: callable|null}>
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
	 * Attach WordPress admin hooks.
	 *
	 * @return void
	 */
	public function register_hooks(): void {
		\add_action( 'admin_menu', array( $this, 'add_menu_page' ) );
		\add_action( 'admin_init', array( $this, 'handle_modules_save' ) );
		\add_action( 'admin_enqueue_scripts', array( $this, 'enqueue_active_tab_assets' ) );
	}

	/**
	 * Register a tab on the STG Toolkit admin page.
	 *
	 * Lower priority numbers appear first and become the default tab.
	 *
	 * @param string        $slug             Unique tab slug.
	 * @param string        $label            Human-readable tab label.
	 * @param callable      $render_callback  Callback outputting the tab content.
	 * @param int           $priority         Sort order priority (default 20).
	 * @param callable|null $enqueue_callback Optional callback enqueuing assets strictly when this tab is active.
	 * @return void
	 */
	public function register_tab(
		string $slug,
		string $label,
		callable $render_callback,
		int $priority = 20,
		?callable $enqueue_callback = null
	): void {
		$clean_slug                = $this->sanitize_tab_slug( $slug );
		$this->tabs[ $clean_slug ] = array(
			'slug'             => $clean_slug,
			'label'            => $label,
			'callback'         => $render_callback,
			'priority'         => $priority,
			'enqueue_callback' => $enqueue_callback,
		);
	}

	/**
	 * Return all registered tabs ordered by priority ascending, then slug ascending.
	 *
	 * @return array<int, array{slug: string, label: string, callback: callable, priority: int, enqueue_callback: callable|null}>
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
	 * Resolve the active tab slug from an explicit value or $_GET['tab'].
	 *
	 * Falls back to the lowest-priority registered tab, or 'modules' when none exist.
	 *
	 * @param string|null $requested_tab Optional requested tab slug (defaults to $_GET['tab']).
	 * @return string
	 */
	public function resolve_active_tab( ?string $requested_tab = null ): string {
		$tabs         = $this->get_registered_tabs();
		$tabs_by_slug = array();
		foreach ( $tabs as $tab ) {
			$tabs_by_slug[ $tab['slug'] ] = $tab;
		}

		$default_slug = ! empty( $tabs ) ? $tabs[0]['slug'] : self::MODULES_TAB_SLUG;

		if ( null === $requested_tab ) {
			// phpcs:ignore WordPress.Security.NonceVerification.Recommended
			if ( isset( $_GET['tab'] ) && \is_scalar( $_GET['tab'] ) ) {
				// phpcs:ignore WordPress.Security.NonceVerification.Recommended
				$raw_tab       = \function_exists( 'wp_unslash' ) ? \wp_unslash( $_GET['tab'] ) : $_GET['tab'];
				$requested_tab = (string) $raw_tab;
			} else {
				return $default_slug;
			}
		}

		$clean_requested = $this->sanitize_tab_slug( $requested_tab );
		if ( '' !== $clean_requested && isset( $tabs_by_slug[ $clean_requested ] ) ) {
			return $clean_requested;
		}

		return $default_slug;
	}

	/**
	 * Invoke only the active tab's asset enqueue callback on the STG Toolkit admin screen.
	 *
	 * @param string      $hook_suffix   Current WP Admin screen hook suffix.
	 * @param string|null $requested_tab Optional requested tab slug (defaults to $_GET['tab']).
	 * @return bool True if an enqueue callback was invoked, false otherwise.
	 */
	public function enqueue_active_tab_assets( string $hook_suffix, ?string $requested_tab = null ): bool {
		if ( '' === $hook_suffix || $hook_suffix !== $this->hook_suffix ) {
			return false;
		}

		$active_slug = $this->resolve_active_tab( $requested_tab );
		$callback    = isset( $this->tabs[ $active_slug ]['enqueue_callback'] )
			? $this->tabs[ $active_slug ]['enqueue_callback']
			: null;

		if ( null === $callback ) {
			return false;
		}

		\call_user_func( $callback, $hook_suffix );
		return true;
	}

	/**
	 * Register the single top-level STG Toolkit WP Admin menu.
	 *
	 * @return void
	 */
	public function add_menu_page(): void {
		$hook = \add_menu_page(
			\__( 'STG Toolkit', 'stg-toolkit' ),
			\__( 'STG Toolkit', 'stg-toolkit' ),
			'manage_options',
			self::PAGE_SLUG,
			array( $this, 'render_page' ),
			'dashicons-admin-tools'
		);

		$this->hook_suffix = \is_string( $hook ) ? $hook : '';
	}

	/**
	 * Sanitize submitted module checkbox data and persist updated enabled states.
	 *
	 * @param array<string, mixed> $post_data Submitted stgtk_modules checkbox map keyed by module slug.
	 * @return array<string, bool> Updated enabled state map for registered modules.
	 */
	public function process_modules_submission( array $post_data ): array {
		$sanitized = array();
		foreach ( $post_data as $raw_slug => $raw_value ) {
			$clean_slug = $this->sanitize_tab_slug( (string) $raw_slug );
			if ( '' !== $clean_slug ) {
				$sanitized[ $clean_slug ] = $raw_value;
			}
		}

		$states = array();
		foreach ( \array_keys( $this->module_manager->get_modules() ) as $slug ) {
			$states[ $slug ] = isset( $sanitized[ $slug ] )
				&& \is_scalar( $sanitized[ $slug ] )
				&& '1' === (string) $sanitized[ $slug ];
		}

		$this->module_manager->set_states( $states );

		return $states;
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

		$this->process_modules_submission( $raw_submitted );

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

		$tabs         = $this->get_registered_tabs();
		$tabs_by_slug = array();
		foreach ( $tabs as $tab ) {
			$tabs_by_slug[ $tab['slug'] ] = $tab;
		}

		$active_slug = $this->resolve_active_tab();
		$active_tab  = $tabs_by_slug[ $active_slug ];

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
