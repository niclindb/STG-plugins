/**
 * Interactive admin wiring for the STG Toolkit Brand Styles Color Ramp editor.
 */
(function () {
	'use strict';

	document.addEventListener('DOMContentLoaded', function () {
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
		const manualOverrides = {};

		colorRamp.STEPS.forEach(function (step) {
			const key = String(step);
			const input = form.querySelector('.stgtk-step-hex[data-step="' + key + '"]');
			const preview = form.querySelector('[data-swatch-preview="' + key + '"]');
			const card = form.querySelector('.stgtk-swatch-card[data-step="' + key + '"]');
			if (input) {
				stepInputs[key] = input;
			}
			if (preview) {
				stepPreviews[key] = preview;
			}
			if (card) {
				stepCards[key] = card;
			}
		});

		function isLightHex(hex) {
			const r = parseInt(hex.slice(1, 3), 16);
			const g = parseInt(hex.slice(3, 5), 16);
			const b = parseInt(hex.slice(5, 7), 16);
			const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
			return luminance > 0.58;
		}

		function paintPreview(stepKey, hex) {
			const preview = stepPreviews[stepKey];
			if (!preview) {
				return;
			}
			preview.style.backgroundColor = hex;
			if (isLightHex(hex)) {
				preview.classList.add('is-light-step');
				preview.classList.remove('is-dark-step');
			} else {
				preview.classList.add('is-dark-step');
				preview.classList.remove('is-light-step');
			}
		}

		function setOverriddenState(stepKey, overridden) {
			const card = stepCards[stepKey];
			if (!card) {
				return;
			}
			if (overridden) {
				card.classList.add('is-overridden');
			} else {
				card.classList.remove('is-overridden');
			}
		}

		function regenerateFromBase(baseHex) {
			const generated = colorRamp.generateRamp(baseHex);
			if (!generated) {
				return;
			}

			const finalRamp = colorRamp.applyOverrides(generated, manualOverrides);

			colorRamp.STEPS.forEach(function (step) {
				const key = String(step);
				const hex = finalRamp[key];
				if (stepInputs[key]) {
					stepInputs[key].value = hex;
					stepInputs[key].classList.remove('is-invalid');
				}
				paintPreview(key, hex);
				setOverriddenState(key, Object.prototype.hasOwnProperty.call(manualOverrides, key));
			});
		}

		picker.addEventListener('input', function () {
			const normalized = colorRamp.normalizeHex(picker.value);
			if (!normalized) {
				return;
			}
			baseHexInput.value = normalized;
			baseHexInput.classList.remove('is-invalid');
			delete manualOverrides['10'];
			regenerateFromBase(normalized);
		});

		baseHexInput.addEventListener('input', function () {
			const normalized = colorRamp.normalizeHex(baseHexInput.value);
			if (!normalized) {
				baseHexInput.classList.add('is-invalid');
				return;
			}
			baseHexInput.classList.remove('is-invalid');
			picker.value = normalized;
			delete manualOverrides['10'];
			regenerateFromBase(normalized);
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
				if (raw === '') {
					delete manualOverrides[key];
					setOverriddenState(key, false);
					return;
				}

				const normalized = colorRamp.normalizeHex(raw);
				if (!normalized) {
					input.classList.add('is-invalid');
					return;
				}

				input.classList.remove('is-invalid');
				paintPreview(key, normalized);

				if (key === '10') {
					picker.value = normalized;
					baseHexInput.value = normalized;
					baseHexInput.classList.remove('is-invalid');
					delete manualOverrides['10'];
					regenerateFromBase(normalized);
					return;
				}

				manualOverrides[key] = normalized;
				setOverriddenState(key, true);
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
				Object.keys(manualOverrides).forEach(function (key) {
					delete manualOverrides[key];
				});

				const normalized = colorRamp.normalizeHex(baseHexInput.value) || colorRamp.normalizeHex(picker.value);
				if (!normalized) {
					return;
				}

				baseHexInput.value = normalized;
				picker.value = normalized;
				regenerateFromBase(normalized);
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
	});
}());
