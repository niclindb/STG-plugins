<?php
/**
 * Zero-dependency PHP CLI test runner for STG Toolkit.
 *
 * Usage: php tests/php/run.php
 *
 * @package STG_Toolkit
 */

declare( strict_types=1 );

$GLOBALS['stgtk_test_results'] = array(
	'passed'   => 0,
	'failed'   => 0,
	'failures' => array(),
);

/**
 * Register and execute a single test case.
 *
 * @param string   $name Human-readable test name.
 * @param callable $fn   Test callback.
 * @return void
 */
function stgtk_test( string $name, callable $fn ): void {
	try {
		$fn();
		$GLOBALS['stgtk_test_results']['passed']++;
		echo 'PASS: ' . $name . PHP_EOL;
	} catch ( Throwable $e ) {
		$GLOBALS['stgtk_test_results']['failed']++;
		$GLOBALS['stgtk_test_results']['failures'][] = array(
			'name'    => $name,
			'message' => $e->getMessage(),
		);
		echo 'FAIL: ' . $name . ' - ' . $e->getMessage() . PHP_EOL;
	}
}

/**
 * Assert that a value is strictly true.
 *
 * @param mixed  $value   Actual value.
 * @param string $message Optional failure message.
 * @return void
 */
function stgtk_assert_true( $value, string $message = '' ): void {
	if ( true !== $value ) {
		$detail = '' !== $message ? $message : 'Expected true, got ' . var_export( $value, true );
		throw new RuntimeException( $detail );
	}
}

/**
 * Assert that a value is strictly false.
 *
 * @param mixed  $value   Actual value.
 * @param string $message Optional failure message.
 * @return void
 */
function stgtk_assert_false( $value, string $message = '' ): void {
	if ( false !== $value ) {
		$detail = '' !== $message ? $message : 'Expected false, got ' . var_export( $value, true );
		throw new RuntimeException( $detail );
	}
}

/**
 * Assert strict equality (===).
 *
 * @param mixed  $expected Expected value.
 * @param mixed  $actual   Actual value.
 * @param string $message  Optional failure message.
 * @return void
 */
function stgtk_assert_same( $expected, $actual, string $message = '' ): void {
	if ( $expected !== $actual ) {
		$detail = '' !== $message
			? $message
			: 'Expected ' . var_export( $expected, true ) . ', got ' . var_export( $actual, true );
		throw new RuntimeException( $detail );
	}
}

/**
 * Assert loose equality (==).
 *
 * @param mixed  $expected Expected value.
 * @param mixed  $actual   Actual value.
 * @param string $message  Optional failure message.
 * @return void
 */
function stgtk_assert_equals( $expected, $actual, string $message = '' ): void {
	// phpcs:ignore Universal.Operators.StrictComparisons.LooseEqual
	if ( $expected != $actual ) {
		$detail = '' !== $message
			? $message
			: 'Expected ' . var_export( $expected, true ) . ', got ' . var_export( $actual, true );
		throw new RuntimeException( $detail );
	}
}

/**
 * Assert that a needle is contained within a string or array haystack.
 *
 * @param mixed  $needle   Value or substring to search for.
 * @param mixed  $haystack String or array to search inside.
 * @param string $message  Optional failure message.
 * @return void
 */
function stgtk_assert_contains( $needle, $haystack, string $message = '' ): void {
	$found = false;
	if ( is_string( $haystack ) && is_string( $needle ) ) {
		$found = false !== strpos( $haystack, $needle );
	} elseif ( is_array( $haystack ) ) {
		$found = in_array( $needle, $haystack, true );
	}

	if ( ! $found ) {
		$detail = '' !== $message
			? $message
			: 'Expected haystack to contain ' . var_export( $needle, true );
		throw new RuntimeException( $detail );
	}
}

$tests_dir = __DIR__;
$files     = glob( $tests_dir . '/test-*.php' );
if ( ! is_array( $files ) ) {
	$files = array();
}
sort( $files, SORT_STRING );

if ( 0 === count( $files ) ) {
	echo 'No test files found.' . PHP_EOL;
	exit( 1 );
}

foreach ( $files as $file ) {
	require $file;
}

$passed = $GLOBALS['stgtk_test_results']['passed'];
$failed = $GLOBALS['stgtk_test_results']['failed'];

echo PHP_EOL . sprintf( 'Summary: %d passed, %d failed', $passed, $failed ) . PHP_EOL;

exit( $failed > 0 ? 1 : 0 );
