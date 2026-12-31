<?php
/**
 * Unit tests for the Minutes Uploader module contract, editor-only hooks,
 * dependency-ordered asset enqueuing, and i18n literal hygiene.
 *
 * @package STG_Toolkit
 */

declare( strict_types=1 );

if ( ! defined( 'ABSPATH' ) ) {
	define( 'ABSPATH', dirname( __DIR__, 2 ) . '/' );
}

$GLOBALS['stgtk_minutes_wp'] = array(
	'can_upload' => true,
	'actions'    => array(),
	'media'      => 0,
	'styles'     => array(),
	'scripts'    => array(),
	'localized'  => array(),
);

if ( ! function_exists( 'add_action' ) ) {
	/**
	 * Stub add_action for CLI unit tests.
	 *
	 * @param string   $hook     Hook name.
	 * @param callable $callback Callback.
	 * @param int      $priority Priority.
	 * @return bool
	 */
	function add_action( string $hook, $callback, int $priority = 10 ): bool {
		$GLOBALS['stgtk_minutes_wp']['actions'][] = array(
			'hook'     => $hook,
			'callback' => $callback,
			'priority' => $priority,
		);
		return true;
	}
}

if ( ! function_exists( 'current_user_can' ) ) {
	/**
	 * Stub current_user_can for CLI unit tests.
	 *
	 * @param string $capability Capability slug.
	 * @return bool
	 */
	function current_user_can( string $capability ): bool {
		if ( 'upload_files' === $capability ) {
			return (bool) $GLOBALS['stgtk_minutes_wp']['can_upload'];
		}
		return false;
	}
}

if ( ! function_exists( 'wp_enqueue_media' ) ) {
	/**
	 * Stub wp_enqueue_media for CLI unit tests.
	 *
	 * @return void
	 */
	function wp_enqueue_media(): void {
		$GLOBALS['stgtk_minutes_wp']['media']++;
	}
}

if ( ! function_exists( 'wp_enqueue_style' ) ) {
	/**
	 * Stub wp_enqueue_style for CLI unit tests.
	 *
	 * @param string       $handle Style handle.
	 * @param string       $src    Style URL.
	 * @param array<int,string> $deps Dependencies.
	 * @param string|false $ver    Version.
	 * @return void
	 */
	function wp_enqueue_style( string $handle, string $src = '', array $deps = array(), $ver = false ): void {
		$GLOBALS['stgtk_minutes_wp']['styles'][] = array(
			'handle' => $handle,
			'src'    => $src,
			'deps'   => $deps,
			'ver'    => $ver,
		);
	}
}

if ( ! function_exists( 'wp_enqueue_script' ) ) {
	/**
	 * Stub wp_enqueue_script for CLI unit tests.
	 *
	 * @param string       $handle    Script handle.
	 * @param string       $src       Script URL.
	 * @param array<int,string> $deps Dependencies.
	 * @param string|false $ver       Version.
	 * @param bool         $in_footer Whether to load in footer.
	 * @return void
	 */
	function wp_enqueue_script( string $handle, string $src = '', array $deps = array(), $ver = false, bool $in_footer = false ): void {
		$GLOBALS['stgtk_minutes_wp']['scripts'][] = array(
			'handle'    => $handle,
			'src'       => $src,
			'deps'      => $deps,
			'ver'       => $ver,
			'in_footer' => $in_footer,
		);
	}
}

if ( ! function_exists( 'wp_localize_script' ) ) {
	/**
	 * Stub wp_localize_script for CLI unit tests.
	 *
	 * @param string              $handle Script handle.
	 * @param string              $object Global JS object name.
	 * @param array<string,mixed> $l10n   Localized data.
	 * @return bool
	 */
	function wp_localize_script( string $handle, string $object, array $l10n ): bool {
		$GLOBALS['stgtk_minutes_wp']['localized'][] = array(
			'handle' => $handle,
			'object' => $object,
			'data'   => $l10n,
		);
		return true;
	}
}

if ( ! function_exists( 'plugin_dir_url' ) ) {
	/**
	 * Stub plugin_dir_url for CLI unit tests.
	 *
	 * @param string $file File path.
	 * @return string
	 */
	function plugin_dir_url( string $file ): string {
		return 'https://example.org/wp-content/plugins/stg-toolkit/modules/' . basename( dirname( $file ) ) . '/';
	}
}

if ( ! function_exists( '__' ) ) {
	/**
	 * Stub __ translation helper for CLI unit tests.
	 *
	 * @param string $text   Source string.
	 * @param string $domain Text domain.
	 * @return string
	 */
	function __( string $text, string $domain = 'default' ): string {
		unset( $domain );
		return $text;
	}
}

$plugin_dir  = dirname( __DIR__, 2 ) . '/stg-toolkit';
$module_path = $plugin_dir . '/modules/minutes-uploader/module.php';

require_once $plugin_dir . '/includes/interface-module.php';
$stgtk_minutes_module = require $module_path;

stgtk_test(
	'Minutes Uploader implements Module_Interface with expected metadata',
	function () use ( $stgtk_minutes_module ): void {
		stgtk_assert_true(
			$stgtk_minutes_module instanceof \STG_Toolkit\Module_Interface,
			'module.php must return a Module_Interface instance'
		);
		stgtk_assert_same( 'minutes-uploader', $stgtk_minutes_module->get_slug() );
		stgtk_assert_true( $stgtk_minutes_module->is_default_enabled() );
		stgtk_assert_same( 'Minutes Uploader', $stgtk_minutes_module->get_title() );
		stgtk_assert_true( '' !== $stgtk_minutes_module->get_description() );
	}
);

stgtk_test(
	'Minutes Uploader boot() registers only the Elementor editor hook',
	function () use ( $stgtk_minutes_module ): void {
		$GLOBALS['stgtk_minutes_wp']['actions'] = array();
		$stgtk_minutes_module->boot();

		stgtk_assert_same( 1, count( $GLOBALS['stgtk_minutes_wp']['actions'] ) );
		$action = $GLOBALS['stgtk_minutes_wp']['actions'][0];
		stgtk_assert_same( 'elementor/editor/after_enqueue_scripts', $action['hook'] );
		stgtk_assert_same( array( $stgtk_minutes_module, 'enqueue_editor_assets' ), $action['callback'] );
	}
);

stgtk_test(
	'Minutes Uploader enqueue_editor_assets gates on upload_files capability',
	function () use ( $stgtk_minutes_module ): void {
		$GLOBALS['stgtk_minutes_wp']['can_upload'] = false;
		$GLOBALS['stgtk_minutes_wp']['media']      = 0;
		$GLOBALS['stgtk_minutes_wp']['styles']     = array();
		$GLOBALS['stgtk_minutes_wp']['scripts']    = array();
		$GLOBALS['stgtk_minutes_wp']['localized']  = array();

		$stgtk_minutes_module->enqueue_editor_assets();

		stgtk_assert_same( 0, $GLOBALS['stgtk_minutes_wp']['media'] );
		stgtk_assert_same( array(), $GLOBALS['stgtk_minutes_wp']['styles'] );
		stgtk_assert_same( array(), $GLOBALS['stgtk_minutes_wp']['scripts'] );
		stgtk_assert_same( array(), $GLOBALS['stgtk_minutes_wp']['localized'] );
	}
);

stgtk_test(
	'Minutes Uploader enqueues media frame, CSS, and 4 JS assets in dependency order without accordion-helper-ui.js',
	function () use ( $stgtk_minutes_module, $plugin_dir ): void {
		$GLOBALS['stgtk_minutes_wp']['can_upload'] = true;
		$GLOBALS['stgtk_minutes_wp']['media']      = 0;
		$GLOBALS['stgtk_minutes_wp']['styles']     = array();
		$GLOBALS['stgtk_minutes_wp']['scripts']    = array();
		$GLOBALS['stgtk_minutes_wp']['localized']  = array();

		$stgtk_minutes_module->enqueue_editor_assets();

		stgtk_assert_same( 1, $GLOBALS['stgtk_minutes_wp']['media'] );
		stgtk_assert_same( 1, count( $GLOBALS['stgtk_minutes_wp']['styles'] ) );
		stgtk_assert_same( 'stgtk-minutes-uploader', $GLOBALS['stgtk_minutes_wp']['styles'][0]['handle'] );
		stgtk_assert_contains( 'assets/minutes-uploader.css', $GLOBALS['stgtk_minutes_wp']['styles'][0]['src'] );

		$scripts = $GLOBALS['stgtk_minutes_wp']['scripts'];
		stgtk_assert_same( 4, count( $scripts ), 'Expected exactly 4 enqueued JS assets' );

		$handles = array_map(
			function ( array $script ): string {
				return $script['handle'];
			},
			$scripts
		);
		stgtk_assert_same(
			array(
				'stgtk-minutes-formatter-core',
				'stgtk-accordion-helper-core',
				'stgtk-minutes-formatter-ui',
				'stgtk-minutes-uploader',
			),
			$handles
		);

		stgtk_assert_same( array(), $scripts[0]['deps'] );
		stgtk_assert_same( array(), $scripts[1]['deps'] );
		stgtk_assert_same( array( 'stgtk-minutes-formatter-core' ), $scripts[2]['deps'] );
		stgtk_assert_same(
			array(
				'jquery',
				'media-editor',
				'stgtk-minutes-formatter-core',
				'stgtk-accordion-helper-core',
				'stgtk-minutes-formatter-ui',
			),
			$scripts[3]['deps']
		);

		foreach ( $scripts as $script ) {
			stgtk_assert_true( $script['in_footer'], $script['handle'] . ' should load in footer' );
			stgtk_assert_false(
				false !== strpos( $script['src'], 'accordion-helper-ui.js' ),
				'accordion-helper-ui.js must not be enqueued'
			);
		}

		stgtk_assert_false(
			file_exists( $plugin_dir . '/modules/minutes-uploader/assets/accordion-helper-ui.js' ),
			'accordion-helper-ui.js must be deleted from disk'
		);

		stgtk_assert_same( 1, count( $GLOBALS['stgtk_minutes_wp']['localized'] ) );
		$localized = $GLOBALS['stgtk_minutes_wp']['localized'][0];
		stgtk_assert_same( 'stgtk-minutes-uploader', $localized['handle'] );
		stgtk_assert_same( 'STGTK_MINUTES_I18N', $localized['object'] );
		stgtk_assert_same( 'Copy Accordion Snippet', $localized['data']['copySnippetButton'] );
		stgtk_assert_contains( 'minutes-accordion', $localized['data']['copySnippetNote'] );
		stgtk_assert_true( '' !== $localized['data']['copySnippetToast'] );
		stgtk_assert_true( '' !== $localized['data']['copyFailedToast'] );

		foreach ( array( 'formatterIntro', 'formatterPickBtn', 'formatterSelected', 'formatterEmpty' ) as $dead_key ) {
			stgtk_assert_false(
				array_key_exists( $dead_key, $localized['data'] ),
				'Dead fallback key ' . $dead_key . ' must be removed from STGTK_MINUTES_I18N'
			);
		}
	}
);

stgtk_test(
	'Minutes Uploader module.php passes only string literals to __()',
	function () use ( $module_path ): void {
		$source = file_get_contents( $module_path );
		stgtk_assert_true( is_string( $source ) && '' !== $source );
		stgtk_assert_contains( "defined( 'ABSPATH' )", $source );

		$tokens = token_get_all( $source );
		$count  = count( $tokens );
		$calls  = 0;

		for ( $i = 0; $i < $count; $i++ ) {
			$token = $tokens[ $i ];
			if ( ! is_array( $token ) ) {
				continue;
			}
			$is_gettext_call = ( T_STRING === $token[0] && '__' === $token[1] )
				|| ( defined( 'T_NAME_FULLY_QUALIFIED' ) && T_NAME_FULLY_QUALIFIED === $token[0] && '\__' === $token[1] );
			if ( ! $is_gettext_call ) {
				continue;
			}

			// Skip non-call occurrences (shouldn't exist, defensive).
			$j = $i + 1;
			while ( $j < $count && is_array( $tokens[ $j ] ) && in_array( $tokens[ $j ][0], array( T_WHITESPACE, T_COMMENT, T_DOC_COMMENT ), true ) ) {
				$j++;
			}
			if ( $j >= $count || '(' !== $tokens[ $j ] ) {
				continue;
			}

			// Skip definition/method-call context if any.
			$prev = $i - 1;
			while ( $prev >= 0 && is_array( $tokens[ $prev ] ) && in_array( $tokens[ $prev ][0], array( T_WHITESPACE, T_COMMENT, T_DOC_COMMENT ), true ) ) {
				$prev--;
			}
			if ( $prev >= 0 && is_array( $tokens[ $prev ] ) && in_array( $tokens[ $prev ][0], array( T_FUNCTION, T_OBJECT_OPERATOR, T_DOUBLE_COLON ), true ) ) {
				continue;
			}

			$k = $j + 1;
			while ( $k < $count && is_array( $tokens[ $k ] ) && in_array( $tokens[ $k ][0], array( T_WHITESPACE, T_COMMENT, T_DOC_COMMENT ), true ) ) {
				$k++;
			}

			$calls++;
			stgtk_assert_true(
				$k < $count && is_array( $tokens[ $k ] ) && T_CONSTANT_ENCAPSED_STRING === $tokens[ $k ][0],
				'__() on line ' . $token[2] . ' must receive a string literal as its first argument'
			);
		}

		stgtk_assert_true( $calls > 0, 'Expected module.php to contain literal __() calls' );
	}
);
