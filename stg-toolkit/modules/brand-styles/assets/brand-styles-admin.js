/**
 * Interactive admin wiring for the STG Toolkit Brand Styles Color Ramp and Quick Font Editor.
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
	}

	function initQuickFontEditor() {
		const form = document.getElementById('stgtk-quick-fonts-form');
		if (!form) {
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

			const role = roleSelect.value;
			const currentFont = (row.getAttribute('data-current-font') || '').trim();
			const currentWeight = (row.getAttribute('data-current-weight') || '').trim();
			const currentSize = (row.getAttribute('data-current-size') || '').trim();
			const currentUnit = (row.getAttribute('data-current-unit') || 'px').trim();

			const customFamily = familyOverride ? familyOverride.value.trim() : '';
			const customWeight = weightOverride ? weightOverride.value.trim() : '';
			const customSize = sizeOverride ? sizeOverride.value.trim() : '';
			const customUnit = unitOverride ? unitOverride.value.trim() : currentUnit;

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

			if (countBadge) {
				if (overrideCount > 0) {
					countBadge.textContent = String(overrideCount);
					countBadge.hidden = false;
				} else {
					countBadge.textContent = '';
					countBadge.hidden = true;
				}
			}

			if (role === 'unchanged') {
				row.classList.add('is-unchanged');
				row.classList.remove('is-pending-change');
				preview.textContent = '';
				preview.setAttribute('data-preview-font', '');
				return;
			}

			row.classList.remove('is-unchanged');

			const bulkFont = role === 'heading'
				? (headingSelect ? headingSelect.value.trim() : '')
				: (bodySelect ? bodySelect.value.trim() : '');
			const nextFont = customFamily !== '' ? customFamily : bulkFont;

			const changes = [];
			if (nextFont !== '' && nextFont !== currentFont) {
				changes.push(nextFont);
			}
			if (customWeight !== '' && customWeight !== currentWeight) {
				changes.push('w' + customWeight);
			}
			if (customSize !== '' && (customSize !== currentSize || customUnit !== currentUnit)) {
				changes.push(customSize + customUnit);
			}

			if (changes.length > 0) {
				row.classList.add('is-pending-change');
				preview.textContent = '\u2192 ' + changes.join(', ');
				preview.setAttribute('data-preview-font', nextFont !== '' ? nextFont : currentFont);
			} else {
				row.classList.remove('is-pending-change');
				preview.textContent = '';
				preview.setAttribute('data-preview-font', '');
			}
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
