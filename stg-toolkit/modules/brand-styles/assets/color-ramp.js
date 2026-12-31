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

	return {
		STEPS: STEPS.slice(),
		normalizeHex: normalizeHex,
		generateRamp: generateRamp,
		applyOverrides: applyOverrides,
	};
}));
