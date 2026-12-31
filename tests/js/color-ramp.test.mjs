import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ColorRamp = require('../../stg-toolkit/modules/brand-styles/assets/color-ramp.js');

const EXPECTED_STEPS = ['10', '20', '30', '40', '50', '60', '70', '80', '90', '95', '98'];

function hexToRgb(hex) {
	return [
		parseInt(hex.slice(1, 3), 16),
		parseInt(hex.slice(3, 5), 16),
		parseInt(hex.slice(5, 7), 16),
	];
}

function hexToHsl(hex) {
	const [r, g, b] = hexToRgb(hex).map((v) => v / 255);
	const max = Math.max(r, g, b);
	const min = Math.min(r, g, b);
	let h = 0;
	let s = 0;
	const l = (max + min) / 2;

	if (max !== min) {
		const d = max - min;
		s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
		if (max === r) {
			h = (g - b) / d + (g < b ? 6 : 0);
		} else if (max === g) {
			h = (b - r) / d + 2;
		} else {
			h = (r - g) / d + 4;
		}
		h *= 60;
	}

	return { h, s, l };
}

function maxChannelDiff(hexA, hexB) {
	const a = hexToRgb(hexA);
	const b = hexToRgb(hexB);
	return Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2]));
}

test('STEPS exports the exact 11 ordered Color Ramp steps', () => {
	assert.deepEqual(ColorRamp.STEPS, [10, 20, 30, 40, 50, 60, 70, 80, 90, 95, 98]);
});

test('generateRamp returns all 11 step keys formatted as uppercase #RRGGBB', () => {
	const ramp = ColorRamp.generateRamp('#0f1724');
	assert.deepEqual(Object.keys(ramp), EXPECTED_STEPS);
	for (const step of EXPECTED_STEPS) {
		assert.match(ramp[step], /^#[0-9A-F]{6}$/, `Step ${step} should be uppercase #RRGGBB`);
	}
});

test('Cornflower reference palette (#0F1724) matches all 11 reference hexes within ΔRGB <= 4', () => {
	const reference = {
		'10': '#0F1724',
		'20': '#1F2D47',
		'30': '#2E436B',
		'40': '#3E5A8E',
		'50': '#4D71B1',
		'60': '#718DC1',
		'70': '#94A9D0',
		'80': '#B8C6E0',
		'90': '#DBE2EF',
		'95': '#EDF1F7',
		'98': '#F8F9FC',
	};

	const ramp = ColorRamp.generateRamp('#0F1724');
	for (const step of EXPECTED_STEPS) {
		const diff = maxChannelDiff(ramp[step], reference[step]);
		assert.ok(
			diff <= 4,
			`Cornflower step ${step}: expected ${reference[step]}, got ${ramp[step]} (max ΔRGB=${diff})`
		);
	}
});

test('Vivid blue reference palette (#031D30) matches steps 10-50 and 70-98 closely and softens light tints', () => {
	const reference = {
		'10': '#031D30',
		'20': '#063B60',
		'30': '#095890',
		'40': '#0C75C0',
		'50': '#0F93F0',
		'60': '#85BADF', // Note: hand-picked STG reference uses L≈70%, S≈58%; formula uses L=60%, S=58%.
		'70': '#95B8D0',
		'80': '#B7D0E1',
		'90': '#DAE7F1',
		'95': '#ECF3F8',
		'98': '#F8FAFC',
	};

	const ramp = ColorRamp.generateRamp('#031D30');
	const baseHsl = hexToHsl('#031D30');

	for (const step of ['10', '20', '30', '40', '50']) {
		const diff = maxChannelDiff(ramp[step], reference[step]);
		assert.ok(
			diff <= 4,
			`Vivid step ${step}: expected ${reference[step]}, got ${ramp[step]} (max ΔRGB=${diff})`
		);
	}

	const step50Hsl = hexToHsl(ramp['50']);
	const step60Hsl = hexToHsl(ramp['60']);
	const step70Hsl = hexToHsl(ramp['70']);
	assert.ok(
		step60Hsl.s < baseHsl.s && step60Hsl.s <= 0.62,
		`Step 60 saturation should soften from ${(baseHsl.s * 100).toFixed(1)}%, got ${(step60Hsl.s * 100).toFixed(1)}%`
	);
	assert.ok(
		step60Hsl.l > step50Hsl.l && step60Hsl.l < step70Hsl.l,
		`Step 60 lightness (${step60Hsl.l.toFixed(2)}) should stay strictly between step 50 (${step50Hsl.l.toFixed(2)}) and step 70 (${step70Hsl.l.toFixed(2)})`
	);

	for (const step of ['70', '80', '90', '95', '98']) {
		const diff = maxChannelDiff(ramp[step], reference[step]);
		const hsl = hexToHsl(ramp[step]);
		assert.ok(
			diff <= 4,
			`Vivid step ${step}: expected ${reference[step]}, got ${ramp[step]} (max ΔRGB=${diff})`
		);
		assert.ok(
			hsl.s <= 0.48,
			`Vivid tint step ${step} saturation should be softened (<= 48%), got ${(hsl.s * 100).toFixed(1)}%`
		);
	}
});

test('normalizeHex handles 3-digit hex, lowercase, missing # and rejects invalid input', () => {
	assert.equal(ColorRamp.normalizeHex('#0f1724'), '#0F1724');
	assert.equal(ColorRamp.normalizeHex('0f1724'), '#0F1724');
	assert.equal(ColorRamp.normalizeHex('  #abc  '), '#AABBCC');
	assert.equal(ColorRamp.normalizeHex('f09'), '#FF0099');
	assert.equal(ColorRamp.normalizeHex(''), null);
	assert.equal(ColorRamp.normalizeHex('#12345'), null);
	assert.equal(ColorRamp.normalizeHex('#zzzzzz'), null);
	assert.equal(ColorRamp.normalizeHex(null), null);
	assert.equal(ColorRamp.generateRamp('not-a-color'), null);
});

test('applyOverrides applies valid overrides without mutating input ramp and ignores invalid values', () => {
	const original = ColorRamp.generateRamp('#0F1724');
	const snapshot = { ...original };

	const overridden = ColorRamp.applyOverrides(original, {
		'30': '#112233',
		'60': 'abc',
		'80': '',
		'90': 'invalid',
		'95': null,
		'99': '#000000',
	});

	assert.deepEqual(original, snapshot, 'Original ramp must not be mutated');
	assert.equal(overridden['30'], '#112233');
	assert.equal(overridden['60'], '#AABBCC');
	assert.equal(overridden['80'], original['80']);
	assert.equal(overridden['90'], original['90']);
	assert.equal(overridden['95'], original['95']);
	assert.equal('99' in overridden, false);
});

test('getContrastTone matches PHP sRGB luminance threshold (> 0.58)', () => {
	assert.equal(ColorRamp.getContrastTone('#0F1724'), 'dark');
	assert.equal(ColorRamp.getContrastTone('#4D71B1'), 'dark');
	assert.equal(ColorRamp.getContrastTone('#94A9D0'), 'light');
	assert.equal(ColorRamp.getContrastTone('#F8F9FC'), 'light');
	assert.equal(ColorRamp.getContrastTone('#fff'), 'light');
	assert.equal(ColorRamp.getContrastTone('#000'), 'dark');
	assert.equal(ColorRamp.getContrastTone('invalid'), 'dark');
});

test('createRampSession preserves manual overrides across base edits, clears on blank, and resets cleanly', () => {
	const initial = ColorRamp.generateRamp('#0F1724');
	const session = ColorRamp.createRampSession(initial);

	// 1. Edit base shade 10.
	const edit1 = session.setBaseHex('#031D30');
	assert.equal(edit1.ok, true);
	assert.equal(edit1.state.baseHex, '#031D30');
	assert.deepEqual(edit1.state.overriddenSteps, []);
	assert.equal(edit1.state.tones['10'], 'dark');
	assert.equal(edit1.state.tones['98'], 'light');

	// 2. Override step 40.
	const overrideRes = session.setStepOverride('40', '#aa5500');
	assert.equal(overrideRes.ok, true);
	assert.equal(overrideRes.state.values['40'], '#AA5500');
	assert.deepEqual(overrideRes.state.overriddenSteps, ['40']);

	// Invalid override leaves state unchanged.
	const badOverride = session.setStepOverride('40', 'not-hex');
	assert.equal(badOverride.ok, false);
	assert.equal(badOverride.state.values['40'], '#AA5500');

	// 3. Edit base again — step 40 stays overridden while other steps regenerate.
	const edit2 = session.setBaseHex('#223344');
	const expected2 = ColorRamp.generateRamp('#223344');
	assert.equal(edit2.ok, true);
	assert.equal(edit2.state.values['40'], '#AA5500');
	assert.equal(edit2.state.values['50'], expected2['50']);
	assert.equal(edit2.state.values['90'], expected2['90']);
	assert.deepEqual(edit2.state.overriddenSteps, ['40']);

	// 4. Blank step 40 — clears override back to generated value.
	const clearRes = session.setStepOverride('40', '   ');
	assert.equal(clearRes.ok, true);
	assert.equal(clearRes.state.values['40'], expected2['40']);
	assert.deepEqual(clearRes.state.overriddenSteps, []);

	// 5. Override multiple steps, then reset all.
	session.setStepOverride('30', '#112233');
	session.setStepOverride('70', '#AABBCC');
	const resetState = session.resetOverrides();
	assert.deepEqual(resetState.overriddenSteps, []);
	assert.deepEqual(resetState.values, expected2);
});

test('deriveFontRowPreview handles Unchanged overrides (Q1), bulk fallbacks, and numeric size comparison', () => {
	const bulk = { heading: 'Playfair Display', body: 'Inter' };

	// Untouched Unchanged row ignores bulk fonts and produces no preview.
	const untouched = ColorRamp.deriveFontRowPreview(
		{
			role: 'unchanged',
			currentFont: 'Lora',
			currentWeight: '600',
			currentSize: '42',
			currentUnit: 'px',
		},
		bulk
	);
	assert.equal(untouched.isUnchanged, true);
	assert.equal(untouched.overrideCount, 0);
	assert.equal(untouched.hasPendingChange, false);
	assert.equal(untouched.previewText, '');

	// Unchanged row WITH explicit override applies ONLY the override (ignores bulk fonts).
	const unchangedOverride = ColorRamp.deriveFontRowPreview(
		{
			role: 'unchanged',
			currentFont: 'Lora',
			currentWeight: '600',
			currentSize: '42',
			currentUnit: 'px',
			customWeight: '900',
		},
		bulk
	);
	assert.equal(unchangedOverride.isUnchanged, true);
	assert.equal(unchangedOverride.overrideCount, 1);
	assert.equal(unchangedOverride.hasPendingChange, true);
	assert.equal(unchangedOverride.previewText, '\u2192 w900');
	assert.equal(unchangedOverride.previewFont, 'Lora');

	// Numeric size comparison: "42.0" equals "42" in the same unit.
	const sameNumericSize = ColorRamp.deriveFontRowPreview(
		{
			role: 'unchanged',
			currentFont: 'Lora',
			currentWeight: '600',
			currentSize: '42',
			currentUnit: 'px',
			customSize: '42.0',
			customUnit: 'px',
		},
		bulk
	);
	assert.equal(sameNumericSize.overrideCount, 1);
	assert.equal(sameNumericSize.hasPendingChange, false);
	assert.equal(sameNumericSize.previewText, '');

	// Different unit triggers pending change even when numeric value matches.
	const diffUnit = ColorRamp.deriveFontRowPreview(
		{
			role: 'unchanged',
			currentFont: 'Lora',
			currentSize: '42',
			currentUnit: 'px',
			customSize: '42',
			customUnit: 'rem',
		},
		bulk
	);
	assert.equal(diffUnit.hasPendingChange, true);
	assert.equal(diffUnit.previewText, '\u2192 42rem');

	// Heading role falls back to bulk heading font when customFamily is blank.
	const headingBulk = ColorRamp.deriveFontRowPreview(
		{
			role: 'heading',
			currentFont: 'Montserrat',
			currentSize: '42',
			currentUnit: 'px',
		},
		bulk
	);
	assert.equal(headingBulk.isUnchanged, false);
	assert.equal(headingBulk.hasPendingChange, true);
	assert.equal(headingBulk.previewText, '\u2192 Playfair Display');
	assert.equal(headingBulk.previewFont, 'Playfair Display');
});

test('filterFontGroups filters case-insensitively, prioritizes prefix matches, and omits empty groups', () => {
	const groups = [
		{ label: 'Custom Fonts', fonts: ['STG Sans', 'Brand Serif'] },
		{ label: 'Google Fonts', fonts: ['Roboto', 'Open Sans', 'Source Sans 3', 'Sansita', 'Inter'] },
		{ label: 'System Fonts', fonts: ['Arial', 'Georgia'] },
	];

	// Empty / whitespace query preserves all groups and order.
	assert.deepEqual(ColorRamp.filterFontGroups(groups, ''), groups);
	assert.deepEqual(ColorRamp.filterFontGroups(groups, '   '), groups);

	// Substring query places prefix matches ('Sansita') before mid-string matches ('Open Sans', 'Source Sans 3').
	assert.deepEqual(ColorRamp.filterFontGroups(groups, 'sans'), [
		{ label: 'Custom Fonts', fonts: ['STG Sans'] },
		{ label: 'Google Fonts', fonts: ['Sansita', 'Open Sans', 'Source Sans 3'] },
	]);

	// Zero matches returns empty array.
	assert.deepEqual(ColorRamp.filterFontGroups(groups, 'nonexistentfont'), []);

	// Invalid / empty groups array returns empty array.
	assert.deepEqual(ColorRamp.filterFontGroups(null, 'inter'), []);
	assert.deepEqual(ColorRamp.filterFontGroups([], 'inter'), []);
});
