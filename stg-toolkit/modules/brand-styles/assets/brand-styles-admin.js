/**
 * Interactive admin wiring for the STG Toolkit Brand Styles Color Ramp and Quick Font Editor.
 *
 * All color generation, override state, contrast tone, and font preview derivation live in
 * window.STGTK_ColorRamp (assets/color-ramp.js).
 */
(function () {
	'use strict';

	function initColorRampEditor() {
		const rampSelect = document.getElementById('stgtk-ramp-select');
		if (rampSelect) {
			rampSelect.addEventListener('change', function () {
				const baseUrl = rampSelect.getAttribute('data-base-url');
				if (baseUrl) {
					const sep = baseUrl.indexOf('?') === -1 ? '?' : '&';
					window.location.href = baseUrl + sep + 'ramp=' + encodeURIComponent(rampSelect.value);
				}
			});
		}

		const form = document.getElementById('stgtk-color-ramp-form');
		const picker = document.getElementById('stgtk-base-color-picker');
		const baseHexInput = document.getElementById('stgtk-base-color-hex');
		const resetBtn = document.getElementById('stgtk-reset-overrides');
		const colorRamp = window.STGTK_ColorRamp;

		if (!form || !picker || !baseHexInput || !colorRamp) {
			return;
		}

		const stepInputs = {};
		const stepPreviews = {};
		const stepCards = {};
		const initialColors = {};

		colorRamp.STEPS.forEach(function (step) {
			const key = String(step);
			const input = form.querySelector('.stgtk-step-hex[data-step="' + key + '"]');
			const preview = form.querySelector('[data-swatch-preview="' + key + '"]');
			const card = form.querySelector('.stgtk-swatch-card[data-step="' + key + '"]');
			if (input) {
				stepInputs[key] = input;
				initialColors[key] = input.value;
			}
			if (preview) {
				stepPreviews[key] = preview;
			}
			if (card) {
				stepCards[key] = card;
			}
		});

		const session = colorRamp.createRampSession(initialColors);

		function paintPreview(stepKey, hex, tone) {
			const preview = stepPreviews[stepKey];
			if (!preview) {
				return;
			}
			preview.style.backgroundColor = hex;
			if (tone === 'light') {
				preview.classList.add('is-light-step');
				preview.classList.remove('is-dark-step');
			} else {
				preview.classList.add('is-dark-step');
				preview.classList.remove('is-light-step');
			}
		}

		function applyState(state, options) {
			const opts = options || {};
			if (opts.syncBase !== false) {
				picker.value = state.baseHex;
				baseHexInput.value = state.baseHex;
				baseHexInput.classList.remove('is-invalid');
			}

			colorRamp.STEPS.forEach(function (step) {
				const key = String(step);
				const hex = state.values[key];
				if (stepInputs[key] && opts.skipInputKey !== key) {
					stepInputs[key].value = hex;
					stepInputs[key].classList.remove('is-invalid');
				}
				paintPreview(key, hex, state.tones[key]);
				if (stepCards[key]) {
					if (Object.prototype.hasOwnProperty.call(state.overrides, key)) {
						stepCards[key].classList.add('is-overridden');
					} else {
						stepCards[key].classList.remove('is-overridden');
					}
				}
			});
		}

		// Sync initial swatch contrast tones with STGTK_ColorRamp.getContrastTone().
		applyState(session.getState());

		picker.addEventListener('input', function () {
			const res = session.setBaseHex(picker.value);
			if (res.ok) {
				applyState(res.state);
			}
		});

		baseHexInput.addEventListener('input', function () {
			const res = session.setBaseHex(baseHexInput.value);
			if (!res.ok) {
				baseHexInput.classList.add('is-invalid');
				return;
			}
			baseHexInput.classList.remove('is-invalid');
			picker.value = res.state.baseHex;
			applyState(res.state, { syncBase: false });
		});

		baseHexInput.addEventListener('blur', function () {
			const normalized = colorRamp.normalizeHex(baseHexInput.value);
			if (normalized) {
				baseHexInput.value = normalized;
				baseHexInput.classList.remove('is-invalid');
			}
		});

		colorRamp.STEPS.forEach(function (step) {
			const key = String(step);
			const input = stepInputs[key];
			if (!input) {
				return;
			}

			input.addEventListener('input', function () {
				const raw = input.value.trim();
				const res = session.setStepOverride(key, raw);
				if (!res.ok) {
					input.classList.add('is-invalid');
					return;
				}

				input.classList.remove('is-invalid');
				if (key === '10') {
					applyState(res.state, { skipInputKey: '10' });
					return;
				}

				// When blanked, restore the generated value on the input immediately.
				applyState(res.state, {
					syncBase: false,
					skipInputKey: raw === '' ? null : key,
				});
			});

			input.addEventListener('blur', function () {
				const normalized = colorRamp.normalizeHex(input.value);
				if (normalized) {
					input.value = normalized;
					input.classList.remove('is-invalid');
				}
			});
		});

		if (resetBtn) {
			resetBtn.addEventListener('click', function () {
				applyState(session.resetOverrides());
			});
		}

		form.addEventListener('submit', function (event) {
			let firstInvalid = null;

			colorRamp.STEPS.forEach(function (step) {
				const key = String(step);
				const input = stepInputs[key];
				if (!input) {
					return;
				}
				const normalized = colorRamp.normalizeHex(input.value);
				if (!normalized) {
					input.classList.add('is-invalid');
					if (!firstInvalid) {
						firstInvalid = input;
					}
				} else {
					input.value = normalized;
					input.classList.remove('is-invalid');
				}
			});

			if (firstInvalid) {
				event.preventDefault();
				firstInvalid.focus();
			}
		});
	}

	function initQuickFontEditor() {
		const form = document.getElementById('stgtk-quick-fonts-form');
		const colorRamp = window.STGTK_ColorRamp;
		if (!form || !colorRamp || typeof colorRamp.deriveFontRowPreview !== 'function') {
			return;
		}

		const headingSelect = document.getElementById('stgtk-heading-font');
		const bodySelect = document.getElementById('stgtk-body-font');
		const rows = Array.prototype.slice.call(form.querySelectorAll('.stgtk-font-row'));

		function updateRowPreview(row) {
			const roleSelect = row.querySelector('.stgtk-font-role-select');
			const familyOverride = row.querySelector('.stgtk-font-family-override');
			const weightOverride = row.querySelector('.stgtk-font-weight-override');
			const sizeOverride = row.querySelector('.stgtk-font-size-override');
			const unitOverride = row.querySelector('.stgtk-font-unit-override');
			const preview = row.querySelector('.stgtk-font-preview-next');
			const countBadge = row.querySelector('.stgtk-override-count');

			if (!roleSelect || !preview) {
				return;
			}

			const derived = colorRamp.deriveFontRowPreview(
				{
					role: roleSelect.value,
					currentFont: row.getAttribute('data-current-font') || '',
					currentWeight: row.getAttribute('data-current-weight') || '',
					currentSize: row.getAttribute('data-current-size') || '',
					currentUnit: row.getAttribute('data-current-unit') || 'px',
					customFamily: familyOverride ? familyOverride.value : '',
					customWeight: weightOverride ? weightOverride.value : '',
					customSize: sizeOverride ? sizeOverride.value : '',
					customUnit: unitOverride ? unitOverride.value : '',
				},
				{
					heading: headingSelect ? headingSelect.value : '',
					body: bodySelect ? bodySelect.value : '',
				}
			);

			if (countBadge) {
				if (derived.overrideCount > 0) {
					countBadge.textContent = String(derived.overrideCount);
					countBadge.hidden = false;
				} else {
					countBadge.textContent = '';
					countBadge.hidden = true;
				}
			}

			row.classList.toggle('is-unchanged', derived.isUnchanged);
			row.classList.toggle('is-pending-change', derived.hasPendingChange);
			preview.textContent = derived.previewText;
			preview.setAttribute('data-preview-font', derived.previewFont);
		}

		function updateAllRows() {
			rows.forEach(updateRowPreview);
		}

		if (headingSelect) {
			headingSelect.addEventListener('change', updateAllRows);
		}
		if (bodySelect) {
			bodySelect.addEventListener('change', updateAllRows);
		}

		rows.forEach(function (row) {
			const controls = row.querySelectorAll(
				'.stgtk-font-role-select, .stgtk-font-family-override, .stgtk-font-weight-override, .stgtk-font-size-override, .stgtk-font-unit-override'
			);
			Array.prototype.forEach.call(controls, function (control) {
				control.addEventListener('change', function () {
					updateRowPreview(row);
				});
				if (control.tagName === 'INPUT') {
					control.addEventListener('input', function () {
						updateRowPreview(row);
					});
				}
			});
		});

		updateAllRows();
	}

	document.addEventListener('DOMContentLoaded', function () {
		initColorRampEditor();
		initQuickFontEditor();
	});
}());
