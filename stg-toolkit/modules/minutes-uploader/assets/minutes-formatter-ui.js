/*
 * STG Toolkit — Minutes Formatter UI (existing-site flat HTML flow)
 *
 * Mounts inside the Minutes Uploader modal via window.STGTK_MinutesModal.registerFormatter
 * and uses window.STGTK_MinutesFormatter for parsing, pairing, and HTML generation.
 */
(function (window, document) {
	'use strict';

	function ensureScopedStyles() {
		if (document.getElementById('stgtk-formatter-inline-styles')) {
			return;
		}
		var style = document.createElement('style');
		style.id = 'stgtk-formatter-inline-styles';
		style.textContent = [
			'.stgtk-formatter-list{margin:0 0 16px;padding:0;list-style:none;border:1px solid var(--stgtk-border);border-radius:6px;background:var(--stgtk-surface-subtle);overflow:hidden;}',
			'.stgtk-formatter-row{display:flex;flex-wrap:wrap;align-items:center;gap:10px;padding:10px 12px;border-top:1px solid var(--stgtk-border);font-size:13px;}',
			'.stgtk-formatter-row:first-child{border-top:0;}',
			'.stgtk-formatter-meta{flex:1 1 220px;min-width:0;display:flex;flex-direction:column;gap:2px;}',
			'.stgtk-formatter-filename{font-weight:600;color:var(--stgtk-text);word-break:break-word;}',
			'.stgtk-formatter-date{font-size:12px;color:var(--stgtk-text-muted);}',
			'.stgtk-formatter-date.stgtk-is-missing{color:var(--stgtk-error-text);font-weight:600;}',
			'.stgtk-formatter-controls{display:flex;align-items:center;gap:8px;flex:0 0 auto;}',
			'.stgtk-formatter-type-select{min-height:32px;padding:4px 8px;border:1px solid var(--stgtk-border);border-radius:6px;background:var(--stgtk-surface);color:var(--stgtk-text);font-family:var(--stgtk-font);font-size:13px;}',
			'.stgtk-formatter-type-select:focus-visible{outline:2px solid var(--stgtk-accent);outline-offset:1px;}',
			'.stgtk-formatter-remove-btn{min-height:32px;padding:4px 10px;}',
			'.stgtk-formatter-preview-header{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:0 0 6px;}',
			'.stgtk-formatter-empty{margin:0 0 16px;}',
			'.stgtk-formatter-preview-section{margin-top:4px;}',
			'.stgtk-formatter-preview-section[hidden],.stgtk-formatter-list[hidden],.stgtk-formatter-empty[hidden]{display:none !important;}'
		].join('\n');
		document.head.appendChild(style);
	}

	function getDedupeKey(item) {
		if (item && item.id) {
			return 'id:' + String(item.id);
		}
		return 'url:' + String(item && item.url ? item.url : '');
	}

	function mountFormatter(ctx) {
		var container = ctx && ctx.container;
		var openMediaPicker = ctx && ctx.openMediaPicker;
		var copyText = ctx && ctx.copyText;
		var showToast = ctx && ctx.showToast;
		var core = window.STGTK_MinutesFormatter;

		if (!container) {
			return;
		}

		if (!core) {
			var missingMsg = document.createElement('p');
			missingMsg.className = 'stgtk-modal-status stgtk-is-error';
			missingMsg.textContent = 'Minutes Formatter core script is not loaded.';
			container.appendChild(missingMsg);
			return;
		}

		ensureScopedStyles();

		var items = [];
		var itemKeys = Object.create(null);

		/* Intro */
		var intro = document.createElement('p');
		intro.className = 'stgtk-panel-intro';
		intro.textContent = 'Upload or select Minutes and Agenda files to detect dates, pair same-date links, and copy accessible flat HTML.';
		container.appendChild(intro);

		/* Actions */
		var actions = document.createElement('div');
		actions.className = 'stgtk-panel-actions';

		var pickBtn = document.createElement('button');
		pickBtn.type = 'button';
		pickBtn.id = 'stgtk-formatter-pick-btn';
		pickBtn.className = 'stgtk-btn stgtk-btn-primary';
		pickBtn.textContent = 'Upload / Select Minutes Files';
		actions.appendChild(pickBtn);

		var clearBtn = document.createElement('button');
		clearBtn.type = 'button';
		clearBtn.className = 'stgtk-btn stgtk-btn-secondary';
		clearBtn.textContent = 'Clear';
		clearBtn.disabled = true;
		actions.appendChild(clearBtn);

		container.appendChild(actions);

		/* File list section */
		var listHeading = document.createElement('p');
		listHeading.className = 'stgtk-fallback-heading';
		listHeading.textContent = 'Selected files';
		container.appendChild(listHeading);

		var emptyState = document.createElement('p');
		emptyState.className = 'stgtk-fallback-empty stgtk-formatter-empty';
		emptyState.textContent = 'No files selected yet.';
		container.appendChild(emptyState);

		var listEl = document.createElement('ul');
		listEl.className = 'stgtk-formatter-list';
		listEl.hidden = true;
		container.appendChild(listEl);

		/* Preview section */
		var previewSection = document.createElement('div');
		previewSection.className = 'stgtk-formatter-preview-section';
		previewSection.hidden = true;

		var previewHeader = document.createElement('div');
		previewHeader.className = 'stgtk-formatter-preview-header';

		var previewLabel = document.createElement('label');
		previewLabel.className = 'stgtk-quick-url-label';
		previewLabel.setAttribute('for', 'stgtk-formatter-html-output');
		previewLabel.style.margin = '0';
		previewLabel.textContent = 'Formatted HTML preview';
		previewHeader.appendChild(previewLabel);

		var copyBtn = document.createElement('button');
		copyBtn.type = 'button';
		copyBtn.className = 'stgtk-btn stgtk-btn-primary';
		copyBtn.textContent = 'Copy HTML';
		previewHeader.appendChild(copyBtn);

		previewSection.appendChild(previewHeader);

		var previewOutput = document.createElement('textarea');
		previewOutput.id = 'stgtk-formatter-html-output';
		previewOutput.className = 'stgtk-quick-url-output';
		previewOutput.readOnly = true;
		previewSection.appendChild(previewOutput);

		container.appendChild(previewSection);

		function updatePreview() {
			var html = core.formatMinutesHtml(items);
			previewOutput.value = html;
			previewSection.hidden = items.length === 0;
			copyBtn.disabled = !html;
		}

		function removeItemAt(index) {
			var removed = items.splice(index, 1)[0];
			if (removed) {
				delete itemKeys[getDedupeKey(removed)];
			}
			render();
		}

		function render() {
			while (listEl.firstChild) {
				listEl.removeChild(listEl.firstChild);
			}

			clearBtn.disabled = items.length === 0;

			if (items.length === 0) {
				emptyState.hidden = false;
				listEl.hidden = true;
				updatePreview();
				return;
			}

			emptyState.hidden = true;
			listEl.hidden = false;

			for (var i = 0; i < items.length; i++) {
				(function (index) {
					var item = items[index];
					var row = document.createElement('li');
					row.className = 'stgtk-formatter-row';

					var meta = document.createElement('div');
					meta.className = 'stgtk-formatter-meta';

					var filenameEl = document.createElement('span');
					filenameEl.className = 'stgtk-formatter-filename';
					filenameEl.textContent = item.filename || item.title || item.url;
					meta.appendChild(filenameEl);

					var dateEl = document.createElement('span');
					if (item.needsDate) {
						dateEl.className = 'stgtk-formatter-date stgtk-is-missing';
						dateEl.textContent = 'No date detected';
					} else {
						dateEl.className = 'stgtk-formatter-date';
						dateEl.textContent = core.formatFullDate(item.year, item.month, item.day, item.label);
					}
					meta.appendChild(dateEl);

					row.appendChild(meta);

					var controls = document.createElement('div');
					controls.className = 'stgtk-formatter-controls';

					var typeSelect = document.createElement('select');
					typeSelect.className = 'stgtk-formatter-type-select';
					typeSelect.setAttribute('aria-label', 'Document type for ' + (item.filename || 'file'));

					var optMinutes = document.createElement('option');
					optMinutes.value = 'Minutes';
					optMinutes.textContent = 'Minutes';
					typeSelect.appendChild(optMinutes);

					var optAgenda = document.createElement('option');
					optAgenda.value = 'Agenda';
					optAgenda.textContent = 'Agenda';
					typeSelect.appendChild(optAgenda);

					typeSelect.value = item.type === 'Agenda' ? 'Agenda' : 'Minutes';
					typeSelect.addEventListener('change', function () {
						item.type = typeSelect.value === 'Agenda' ? 'Agenda' : 'Minutes';
						updatePreview();
					});
					controls.appendChild(typeSelect);

					var removeBtn = document.createElement('button');
					removeBtn.type = 'button';
					removeBtn.className = 'stgtk-btn stgtk-btn-secondary stgtk-formatter-remove-btn';
					removeBtn.textContent = 'Remove';
					removeBtn.setAttribute('aria-label', 'Remove ' + (item.filename || 'file'));
					removeBtn.addEventListener('click', function () {
						removeItemAt(index);
					});
					controls.appendChild(removeBtn);

					row.appendChild(controls);
					listEl.appendChild(row);
				}(i));
			}

			updatePreview();
		}

		pickBtn.addEventListener('click', function () {
			if (typeof openMediaPicker !== 'function') {
				return;
			}
			openMediaPicker(function (selected) {
				if (!Array.isArray(selected) || selected.length === 0) {
					return;
				}
				var added = 0;
				for (var i = 0; i < selected.length; i++) {
					var parsed = core.parseAttachment(selected[i]);
					var key = getDedupeKey(parsed);
					if (itemKeys[key]) {
						continue;
					}
					itemKeys[key] = true;
					items.push(parsed);
					added += 1;
				}
				render();
				if (added > 0 && typeof showToast === 'function') {
					showToast(added === 1 ? 'Added 1 file.' : 'Added ' + added + ' files.');
				}
			});
		});

		clearBtn.addEventListener('click', function () {
			items = [];
			itemKeys = Object.create(null);
			render();
		});

		copyBtn.addEventListener('click', function () {
			var html = core.formatMinutesHtml(items);
			if (!html) {
				return;
			}
			if (typeof copyText === 'function') {
				copyText(html, 'Formatted minutes HTML copied to clipboard').then(function (copied) {
					if (!copied) {
						previewOutput.focus();
						previewOutput.select();
					}
				});
			}
		});

		render();
	}

	if (window.STGTK_MinutesModal && typeof window.STGTK_MinutesModal.registerFormatter === 'function') {
		window.STGTK_MinutesModal.registerFormatter(mountFormatter);
	}
}(window, document));
