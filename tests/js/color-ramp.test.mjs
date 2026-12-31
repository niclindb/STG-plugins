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
