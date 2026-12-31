<?php
/**
 * Plugin Name:       STG Toolkit
 * Description:       Modular Elementor site-branding and meeting minutes plugin.
 * Version:           1.0.0
 * Requires at least: 6.0
 * Requires PHP:      7.4
 * Requires Plugins:  elementor
 * Author:            STG
 * License:           GPL-2.0-or-later
 * Text Domain:       stg-toolkit
 *
 * @package STG_Toolkit
 */

namespace STG_Toolkit;

if ( ! \defined( 'ABSPATH' ) ) {
	exit;
}

\define( 'STGTK_VERSION', '1.0.0' );
\define( 'STGTK_PLUGIN_FILE', __FILE__ );
\define( 'STGTK_PLUGIN_DIR', \plugin_dir_path( __FILE__ ) );
\define( 'STGTK_PLUGIN_URL', \plugin_dir_url( __FILE__ ) );

require_once STGTK_PLUGIN_DIR . 'includes/interface-module.php';
require_once STGTK_PLUGIN_DIR . 'includes/class-module-manager.php';
require_once STGTK_PLUGIN_DIR . 'includes/class-admin-page.php';

/**
 * Retrieve the shared Module_Manager instance.
 *
 * @return Module_Manager
 */
function stgtk_module_manager(): Module_Manager {
	static $manager = null;
	if ( null === $manager ) {
		$manager = new Module_Manager();
	}

	return $manager;
}

/**
 * Retrieve the shared Admin_Page instance.
 *
 * @return Admin_Page
 */
function stgtk_admin_page(): Admin_Page {
	static $admin_page = null;
	if ( null === $admin_page ) {
		$admin_page = new Admin_Page( stgtk_module_manager() );
		Admin_Page::set_instance( $admin_page );
	}

	return $admin_page;
}

/**
 * Discover modules, boot enabled ones, and attach admin hooks.
 *
 * STG Toolkit operates strictly in WP Admin and the Elementor editor with zero frontend assets.
 *
 * @return void
 */
function stgtk_bootstrap(): void {
	$manager = stgtk_module_manager();
	$manager->discover_from_directory( STGTK_PLUGIN_DIR . 'modules' );
	$manager->boot_enabled_modules();

	if ( \is_admin() ) {
		stgtk_admin_page()->register_hooks();
	}
}

/**
 * Check whether the legacy STG Elementor Upload Icon plugin is active.
 *
 * @return bool
 */
function stgtk_is_legacy_plugin_active(): bool {
	if ( \defined( 'EUI_VERSION' ) ) {
		return true;
	}

	if ( ! \function_exists( 'is_plugin_active' ) && \defined( 'ABSPATH' ) ) {
		$plugin_file = ABSPATH . 'wp-admin/includes/plugin.php';
		if ( \file_exists( $plugin_file ) ) {
			require_once $plugin_file;
		}
	}

	return \function_exists( 'is_plugin_active' )
		&& \is_plugin_active( 'elementor-upload-icon/elementor-upload-icon.php' );
}

/**
 * Persist dismissal of the legacy coexistence admin notice for the current user.
 *
 * @return void
 */
function stgtk_handle_legacy_notice_dismiss(): void {
	// phpcs:ignore WordPress.Security.NonceVerification.Recommended
	if ( ! isset( $_GET['stgtk_dismiss_legacy_notice'] ) || '1' !== (string) $_GET['stgtk_dismiss_legacy_notice'] ) {
		return;
	}

	if ( ! \current_user_can( 'manage_options' ) ) {
		return;
	}

	$nonce = isset( $_GET['_wpnonce'] ) ? (string) \wp_unslash( $_GET['_wpnonce'] ) : '';
	if ( ! \wp_verify_nonce( $nonce, 'stgtk_dismiss_legacy_notice' ) ) {
		return;
	}

	\update_user_meta( \get_current_user_id(), 'stgtk_dismissed_legacy_notice', '1' );

	$redirect_url = \remove_query_arg( array( 'stgtk_dismiss_legacy_notice', '_wpnonce' ) );
	\wp_safe_redirect( $redirect_url );
	exit;
}

/**
 * Render a dismissible WP Admin notice when the legacy plugin is still active.
 *
 * @return void
 */
function stgtk_render_legacy_coexistence_notice(): void {
	if ( ! \current_user_can( 'manage_options' ) ) {
		return;
	}

	if ( ! stgtk_is_legacy_plugin_active() ) {
		return;
	}

	if ( \get_user_meta( \get_current_user_id(), 'stgtk_dismissed_legacy_notice', true ) ) {
		return;
	}

	$dismiss_url = \wp_nonce_url(
		\add_query_arg( 'stgtk_dismiss_legacy_notice', '1' ),
		'stgtk_dismiss_legacy_notice'
	);

	echo '<div class="notice notice-warning">';
	echo '<p>';
	echo \esc_html__( 'STG Toolkit replaces the legacy Elementor Upload Icon plugin (elementor-upload-icon). We recommend deactivating the legacy plugin to avoid duplicate tooling.', 'stg-toolkit' );
	echo ' <a href="' . \esc_url( $dismiss_url ) . '">' . \esc_html__( 'Dismiss notice', 'stg-toolkit' ) . '</a>';
	echo '</p>';
	echo '</div>';
}

\add_action( 'plugins_loaded', __NAMESPACE__ . '\\stgtk_bootstrap' );
\add_action( 'admin_init', __NAMESPACE__ . '\\stgtk_handle_legacy_notice_dismiss' );
\add_action( 'admin_notices', __NAMESPACE__ . '\\stgtk_render_legacy_coexistence_notice' );
