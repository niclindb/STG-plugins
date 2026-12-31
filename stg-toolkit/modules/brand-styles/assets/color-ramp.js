/**
 * Pure 11-step HSL Color Ramp generator for STG Toolkit Brand Styles.
 *
 * Works both in the browser (window.STGTK_ColorRamp) and in Node.js (module.exports).
 */
(function (root, factory) {
	if (typeof module === 'object' && module.exports) {
		module.exports = factory();
	} else {
		root.STGTK_ColorRamp = factory();
	}
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
	'use strict';

	const STEPS = [10, 20, 30, 40, 50, 60, 70, 80, 90, 95, 98];
	const HIGH_SAT_THRESHOLD = 0.45;
	const STEP_60_SAT_CAP = 0.58;
	const LIGHT_TINT_SAT_CAP = 0.42;

	/**
	 * Normalize a 3- or 6-digit hex color string to uppercase #RRGGBB.
	 * Returns null when the input is not a valid hex color.
	 *
	 * @param {string} hex Raw color string.
	 * @returns {string|null}
	 */
	function normalizeHex(hex) {
		if (typeof hex !== 'string') {
			return null;
		}

		let clean = hex.trim().replace(/^#/, '');
		if (/^[0-9A-Fa-f]{3}$/.test(clean)) {
			clean = clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2];
		}

		if (!/^[0-9A-Fa-f]{6}$/.test(clean)) {
			return null;
		}

		return '#' + clean.toUpperCase();
	}

	/**
	 * Convert a normalized #RRGGBB hex string to HSL (h in [0, 360), s & l in [0, 1]).
	 *
	 * @param {string} hex Normalized #RRGGBB hex string.
	 * @returns {{h: number, s: number, l: number}}
	 */
	function hexToHsl(hex) {
		const r = parseInt(hex.slice(1, 3), 16) / 255;
		const g = parseInt(hex.slice(3, 5), 16) / 255;
		const b = parseInt(hex.slice(5, 7), 16) / 255;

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

	/**
	 * Convert HSL (h in [0, 360), s & l in [0, 1]) to uppercase #RRGGBB.
	 *
	 * @param {number} h Hue in degrees.
	 * @param {number} s Saturation in [0, 1].
	 * @param {number} l Lightness in [0, 1].
	 * @returns {string}
	 */
	function hslToHex(h, s, l) {
		const hue = ((h % 360) + 360) % 360;
		const c = (1 - Math.abs(2 * l - 1)) * s;
		const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
		const m = l - c / 2;

		let r = 0;
		let g = 0;
		let b = 0;

		if (hue < 60) {
			r = c;
			g = x;
		} else if (hue < 120) {
			r = x;
			g = c;
		} else if (hue < 180) {
			g = c;
			b = x;
		} else if (hue < 240) {
			g = x;
			b = c;
		} else if (hue < 300) {
			r = x;
			b = c;
		} else {
			r = c;
			b = x;
		}

		const toByte = function (channel) {
			const val = Math.max(0, Math.min(255, Math.round((channel + m) * 255)));
			return val.toString(16).padStart(2, '0').toUpperCase();
		};

		return '#' + toByte(r) + toByte(g) + toByte(b);
	}

	/**
	 * Compute the 11-step Color Ramp from the darkest (10) shade hex.
	 *
	 * Moderate-saturation bases (S <= 0.45) preserve saturation across all steps.
	 * High-saturation bases (S > 0.45) preserve saturation for steps 10-50, taper
	 * step 60 to 0.58, and soften light tints 70-98 to 0.42 so pale backgrounds
	 * remain calm and legible.
	 *
	 * @param {string} baseHex10 Darkest shade hex input.
	 * @returns {Record<string, string>|null}
	 */
	function generateRamp(baseHex10) {
		const normalized = normalizeHex(baseHex10);
		if (!normalized) {
			return null;
		}

		const hsl = hexToHsl(normalized);
		const isHighSat = hsl.s > HIGH_SAT_THRESHOLD;
		const ramp = {};

		for (let i = 0; i < STEPS.length; i++) {
			const step = STEPS[i];
			const key = String(step);

			if (step === 10) {
				ramp[key] = normalized;
				continue;
			}

			let sat = hsl.s;
			if (isHighSat) {
				if (step === 60) {
					sat = Math.min(hsl.s, STEP_60_SAT_CAP);
				} else if (step >= 70) {
					sat = Math.min(hsl.s, LIGHT_TINT_SAT_CAP);
				}
			}

			ramp[key] = hslToHex(hsl.h, sat, step / 100);
		}

		return ramp;
	}

	/**
	 * Return a new ramp map with valid manual hex overrides applied.
	 * Invalid, blank, or unknown-step override entries are ignored.
	 *
	 * @param {Record<string, string>} ramp      Generated ramp object keyed by '10'..'98'.
	 * @param {Record<string, string>} overrides Manual override map keyed by step.
	 * @returns {Record<string, string>}
	 */
	function applyOverrides(ramp, overrides) {
		const result = {};

		for (let i = 0; i < STEPS.length; i++) {
			const key = String(STEPS[i]);
			if (ramp && Object.prototype.hasOwnProperty.call(ramp, key)) {
				result[key] = ramp[key];
			}
		}

		if (!overrides || typeof overrides !== 'object') {
			return result;
		}

		for (let i = 0; i < STEPS.length; i++) {
			const key = String(STEPS[i]);
			if (!Object.prototype.hasOwnProperty.call(overrides, key)) {
				continue;
			}

			const normalized = normalizeHex(overrides[key]);
			if (normalized) {
				result[key] = normalized;
			}
		}

		return result;
	}

	const LIGHT_SWATCH_LUMINANCE_THRESHOLD = 0.58;
	const DEFAULT_BASE_HEX = '#0F1724';

	/**
	 * Determine whether a hex swatch background needs 'light' or 'dark' contrast styling.
	 *
	 * Uses the exact same sRGB luminance threshold (> 0.58) as PHP
	 * Brand_Styles_Service::get_contrast_tone().
	 *
	 * @param {string} hex Hex color string (3- or 6-digit, optional '#').
	 * @returns {'light'|'dark'}
	 */
	function getContrastTone(hex) {
		const normalized = normalizeHex(hex);
		if (!normalized) {
			return 'dark';
		}

		const r = parseInt(normalized.slice(1, 3), 16);
		const g = parseInt(normalized.slice(3, 5), 16);
		const b = parseInt(normalized.slice(5, 7), 16);
		const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
		return luminance > LIGHT_SWATCH_LUMINANCE_THRESHOLD ? 'light' : 'dark';
	}

	/**
	 * Create a stateful Color Ramp editing session managing base generation,
	 * persistent manual per-step overrides, resets, and contrast tones.
	 *
	 * @param {Record<string, string>} initialColors Initial step hex map keyed by '10'..'98'.
	 */
	function createRampSession(initialColors) {
		const seed = initialColors && typeof initialColors === 'object' ? initialColors : {};
		let baseHex = normalizeHex(seed['10']) || DEFAULT_BASE_HEX;
		let generated = generateRamp(baseHex);
		const overrides = {};
		const values = {};

		for (let i = 0; i < STEPS.length; i++) {
			const key = String(STEPS[i]);
			values[key] = normalizeHex(seed[key]) || generated[key];
		}

		function getState() {
			const valuesCopy = {};
			const tones = {};
			const overridesCopy = {};
			const overriddenSteps = [];

			for (let i = 0; i < STEPS.length; i++) {
				const key = String(STEPS[i]);
				valuesCopy[key] = values[key];
				tones[key] = getContrastTone(values[key]);
				if (Object.prototype.hasOwnProperty.call(overrides, key)) {
					overridesCopy[key] = overrides[key];
					overriddenSteps.push(key);
				}
			}

			return {
				baseHex: baseHex,
				values: valuesCopy,
				tones: tones,
				overrides: overridesCopy,
				overriddenSteps: overriddenSteps,
			};
		}

		function setBaseHex(rawHex) {
			const normalized = normalizeHex(rawHex);
			if (!normalized) {
				return { ok: false, state: getState() };
			}

			baseHex = normalized;
			generated = generateRamp(baseHex);
			delete overrides['10'];

			const next = applyOverrides(generated, overrides);
			for (let i = 0; i < STEPS.length; i++) {
				const key = String(STEPS[i]);
				values[key] = next[key];
			}

			return { ok: true, state: getState() };
		}

		function setStepOverride(step, rawValue) {
			const key = String(step);
			if (STEPS.indexOf(Number(key)) === -1 || !Object.prototype.hasOwnProperty.call(generated, key)) {
				return { ok: false, state: getState() };
			}

			if (key === '10') {
				return setBaseHex(rawValue);
			}

			const trimmed = typeof rawValue === 'string' ? rawValue.trim() : '';
			if (trimmed === '') {
				delete overrides[key];
				values[key] = generated[key];
				return { ok: true, state: getState() };
			}

			const normalized = normalizeHex(trimmed);
			if (!normalized) {
				return { ok: false, state: getState() };
			}

			overrides[key] = normalized;
			values[key] = normalized;
			return { ok: true, state: getState() };
		}

		function resetOverrides() {
			Object.keys(overrides).forEach(function (key) {
				delete overrides[key];
			});

			generated = generateRamp(baseHex);
			const next = applyOverrides(generated, overrides);
			for (let i = 0; i < STEPS.length; i++) {
				const key = String(STEPS[i]);
				values[key] = next[key];
			}

			return getState();
		}

		return {
			setBaseHex: setBaseHex,
			setStepOverride: setStepOverride,
			resetOverrides: resetOverrides,
			getState: getState,
		};
	}

	/**
	 * Compare two font sizes numerically when both are non-empty numeric strings,
	 * matching PHP Brand_Styles_Service numeric comparison ('42.0' === '42').
	 *
	 * @param {string} valA
	 * @param {string} unitA
	 * @param {string} valB
	 * @param {string} unitB
	 * @returns {boolean}
	 */
	function fontSizesDiffer(valA, unitA, valB, unitB) {
		if (unitA !== unitB) {
			return true;
		}

		if (valA !== '' && valB !== '') {
			const numA = Number(valA);
			const numB = Number(valB);
			if (Number.isFinite(numA) && Number.isFinite(numB)) {
				return numA !== numB;
			}
		}

		return valA !== valB;
	}

	/**
	 * Derive the Quick Font Editor row preview state from row values and bulk fonts.
	 *
	 * For role === 'unchanged', bulk fonts are ignored while explicit per-row overrides
	 * still apply. Untouched 'unchanged' rows produce no pending preview.
	 *
	 * @param {object} row       Row state fields.
	 * @param {object} bulkFonts Bulk { heading, body } font selections.
	 */
	function deriveFontRowPreview(row, bulkFonts) {
		const data = row && typeof row === 'object' ? row : {};
		const bulk = bulkFonts && typeof bulkFonts === 'object' ? bulkFonts : {};

		const role = String(data.role || 'unchanged').trim().toLowerCase();
		const currentFont = String(data.currentFont || '').trim();
		const currentWeight = String(data.currentWeight || '').trim();
		const currentSize = String(data.currentSize || '').trim();
		const currentUnit = String(data.currentUnit || 'px').trim() || 'px';

		const customFamily = String(data.customFamily || '').trim();
		const customWeight = String(data.customWeight || '').trim();
		const customSize = String(data.customSize || '').trim();
		const customUnit = String(data.customUnit || currentUnit).trim() || currentUnit;

		let overrideCount = 0;
		if (customFamily !== '') {
			overrideCount++;
		}
		if (customWeight !== '') {
			overrideCount++;
		}
		if (customSize !== '') {
			overrideCount++;
		}

		const isUnchanged = role === 'unchanged';
		let bulkFont = '';
		if (role === 'heading') {
			bulkFont = String(bulk.heading || '').trim();
		} else if (role === 'body') {
			bulkFont = String(bulk.body || '').trim();
		}

		const nextFont = customFamily !== '' ? customFamily : bulkFont;
		const changes = [];

		if (nextFont !== '' && nextFont !== currentFont) {
			changes.push(nextFont);
		}
		if (customWeight !== '' && customWeight !== currentWeight) {
			changes.push('w' + customWeight);
		}
		if (customSize !== '' && fontSizesDiffer(customSize, customUnit, currentSize, currentUnit)) {
			changes.push(customSize + customUnit);
		}

		const hasPendingChange = changes.length > 0;

		return {
			isUnchanged: isUnchanged,
			overrideCount: overrideCount,
			changes: changes,
			hasPendingChange: hasPendingChange,
			previewText: hasPendingChange ? '\u2192 ' + changes.join(', ') : '',
			previewFont: hasPendingChange ? (nextFont !== '' ? nextFont : currentFont) : '',
		};
	}

	/**
	 * Filter grouped font lists by a case-insensitive search query.
	 * Prefix matches are placed ahead of mid-string matches while preserving
	 * original order within each bucket. Empty groups are omitted.
	 *
	 * @param Array<{label: string, fonts: string[]}> $fontGroups Grouped font arrays.
	 * @param string                                  $query      Raw search string.
	 * @returns Array<{label: string, fonts: string[]}>
	 */
	function filterFontGroups(fontGroups, query) {
		if (!Array.isArray(fontGroups) || fontGroups.length === 0) {
			return [];
		}

		const needle = typeof query === 'string' ? query.trim().toLowerCase() : '';
		const filtered = [];

		for (let i = 0; i < fontGroups.length; i++) {
			const group = fontGroups[i];
			if (!group || !Array.isArray(group.fonts) || group.fonts.length === 0) {
				continue;
			}

			const prefixMatches = [];
			const containsMatches = [];

			for (let j = 0; j < group.fonts.length; j++) {
				const font = typeof group.fonts[j] === 'string' ? group.fonts[j].trim() : '';
				if (!font) {
					continue;
				}
				if (needle === '') {
					prefixMatches.push(font);
					continue;
				}
				const idx = font.toLowerCase().indexOf(needle);
				if (idx === 0) {
					prefixMatches.push(font);
				} else if (idx > 0) {
					containsMatches.push(font);
				}
			}

			const matches = prefixMatches.concat(containsMatches);
			if (matches.length > 0) {
				filtered.push({
					label: typeof group.label === 'string' ? group.label : '',
					fonts: matches,
				});
			}
		}

		return filtered;
	}

	return {
		STEPS: STEPS.slice(),
		normalizeHex: normalizeHex,
		generateRamp: generateRamp,
		applyOverrides: applyOverrides,
		getContrastTone: getContrastTone,
		createRampSession: createRampSession,
		deriveFontRowPreview: deriveFontRowPreview,
		filterFontGroups: filterFontGroups,
	};
}));
