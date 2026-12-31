/*
 * STG Toolkit — Minutes Uploader Editor Modal Shell & Quick Media URL Mode
 *
 * Distinct action ID ('stgtk-minutes-uploader') and class prefix ('stgtk-')
 * prevent collisions with the legacy elementor-upload-icon v1.2.1 plugin.
 */
(function (window, document) {
	'use strict';

	var ACTION_ID = 'stgtk-minutes-uploader';
	var REGISTER_POLL_MS = 250;
	var REGISTER_MAX_TRIES = 40;
	var FALLBACK_DELAY_MS = 3000;

	var rawI18n = window.STGTK_MINUTES_I18N || {};
	var i18n = {
		actionTitle: rawI18n.actionTitle || 'Minutes Uploader',
		modalTitle: rawI18n.modalTitle || 'Minutes Uploader',
		closeLabel: rawI18n.closeLabel || 'Close',
		closeAriaLabel: rawI18n.closeAriaLabel || 'Close Minutes Uploader modal',
		tabListLabel: rawI18n.tabListLabel || 'Uploader modes',
		tabFormatter: rawI18n.tabFormatter || 'Minutes Formatter',
		tabQuickUrl: rawI18n.tabQuickUrl || 'Quick Media URL',
		mediaTitle: rawI18n.mediaTitle || 'Upload or Select Files',
		mediaButton: rawI18n.mediaButton || 'Use Selected Files',
		formatterIntro: rawI18n.formatterIntro || 'Upload or select Minutes and Agenda files from the Media Library.',
		formatterPickBtn: rawI18n.formatterPickBtn || 'Upload / Select Files',
		formatterSelected: rawI18n.formatterSelected || 'Selected files',
		formatterEmpty: rawI18n.formatterEmpty || 'No files selected yet.',
		quickUrlIntro: rawI18n.quickUrlIntro || 'Upload or select one or more files to immediately copy their URLs (one per line) to your clipboard.',
		quickUrlPickBtn: rawI18n.quickUrlPickBtn || 'Upload / Select & Copy URLs',
		quickUrlLastCopied: rawI18n.quickUrlLastCopied || 'Last copied URLs',
		quickUrlRecopyBtn: rawI18n.quickUrlRecopyBtn || 'Copy URLs Again',
		copiedOneUrl: rawI18n.copiedOneUrl || 'Copied 1 URL to clipboard.',
		copiedManyUrls: rawI18n.copiedManyUrls || 'Copied %d URLs to clipboard.',
		copySuccess: rawI18n.copySuccess || 'Copied to clipboard.',
		copyFailed: rawI18n.copyFailed || 'Could not copy automatically. Select the text below and copy manually.',
		mediaUnavailable: rawI18n.mediaUnavailable || 'WordPress media uploader is not available on this screen.',
		noUrlsSelected: rawI18n.noUrlsSelected || 'No file URLs were found in the selection.'
	};

	var state = {
		modalBuilt: false,
		isOpen: false,
		activeTab: 'formatter',
		lastFocusedElement: null,
		lastCopiedUrls: '',
		formatterMounted: false,
		formatterCallbacks: [],
		footerHelperCallbacks: [],
		actionRegistered: false,
		fallbackScheduled: false,
		registerTimer: null,
		registerTries: 0,
		toastTimer: null
	};

	var els = {
		backdrop: null,
		dialog: null,
		status: null,
		tabFormatter: null,
		tabQuickUrl: null,
		panelFormatter: null,
		panelQuickUrl: null,
		formatterRoot: null,
		fallbackEmpty: null,
		fallbackList: null,
		quickUrlResults: null,
		quickUrlOutput: null,
		footerHelpers: null,
		fallbackBtn: null,
		toast: null
	};

	function normalizeTabSlug(tabSlug) {
		if (!tabSlug) {
			return 'formatter';
		}
		var slug = String(tabSlug).toLowerCase();
		if (slug === 'quick-url' || slug === 'quick-media-url' || slug === 'quickurl') {
			return 'quick-url';
		}
		return 'formatter';
	}

	function createSvgIcon(size) {
		var ns = 'http://www.w3.org/2000/svg';
		var svg = document.createElementNS(ns, 'svg');
		svg.setAttribute('class', 'stgtk-fallback-icon');
		svg.setAttribute('width', String(size || 18));
		svg.setAttribute('height', String(size || 18));
		svg.setAttribute('viewBox', '0 0 24 24');
		svg.setAttribute('fill', 'none');
		svg.setAttribute('stroke', 'currentColor');
		svg.setAttribute('stroke-width', '2');
		svg.setAttribute('stroke-linecap', 'round');
		svg.setAttribute('stroke-linejoin', 'round');
		svg.setAttribute('aria-hidden', 'true');

		var paths = [
			'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4',
			'M17 8l-5-5-5 5',
			'M12 3v12'
		];
		for (var i = 0; i < paths.length; i++) {
			var path = document.createElementNS(ns, 'path');
			path.setAttribute('d', paths[i]);
			svg.appendChild(path);
		}
		return svg;
	}

	function makeReactIcon(ReactLib) {
		return function StgtkMinutesUploadIcon() {
			if (
				window.elementorV2 &&
				window.elementorV2.icons &&
				window.elementorV2.icons.UploadIcon
			) {
				return ReactLib.createElement(window.elementorV2.icons.UploadIcon, {
					className: 'stgtk-appbar-icon',
					fontSize: 'small'
				});
			}

			return ReactLib.createElement(
				'svg',
				{
					className: 'stgtk-appbar-icon',
					width: 18,
					height: 18,
					viewBox: '0 0 24 24',
					fill: 'none',
					stroke: 'currentColor',
					strokeWidth: 2,
					strokeLinecap: 'round',
					strokeLinejoin: 'round',
					'aria-hidden': 'true'
				},
				ReactLib.createElement('path', { d: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4' }),
				ReactLib.createElement('path', { d: 'M17 8l-5-5-5 5' }),
				ReactLib.createElement('path', { d: 'M12 3v12' })
			);
		};
	}

	function isMediaModalOpen() {
		var modals = document.querySelectorAll('.media-modal');
		for (var i = 0; i < modals.length; i++) {
			var modal = modals[i];
			var style = window.getComputedStyle(modal);
			if (style.display === 'none' || style.visibility === 'hidden') {
				continue;
			}
			var node = modal.parentNode;
			var hiddenAncestor = false;
			while (node && node.nodeType === 1) {
				if (window.getComputedStyle(node).display === 'none') {
					hiddenAncestor = true;
					break;
				}
				node = node.parentNode;
			}
			if (!hiddenAncestor && modal.getClientRects().length > 0) {
				return true;
			}
		}
		return false;
	}

	function showInlineStatus(message, type) {
		if (!els.status) {
			return;
		}
		if (!message) {
			els.status.textContent = '';
			els.status.hidden = true;
			els.status.className = 'stgtk-modal-status';
			return;
		}
		var variant = type === 'error' ? ' stgtk-is-error' : (type === 'success' ? ' stgtk-is-success' : '');
		els.status.className = 'stgtk-modal-status' + variant;
		els.status.textContent = String(message);
		els.status.hidden = false;
	}

	function showFallbackToast(message) {
		if (!els.toast) {
			els.toast = document.createElement('div');
			els.toast.className = 'stgtk-toast';
			els.toast.setAttribute('role', 'status');
			els.toast.setAttribute('aria-live', 'polite');
			els.toast.hidden = true;
			document.body.appendChild(els.toast);
		}
		els.toast.textContent = String(message);
		els.toast.hidden = false;
		if (state.toastTimer) {
			window.clearTimeout(state.toastTimer);
		}
		state.toastTimer = window.setTimeout(function () {
			if (els.toast) {
				els.toast.hidden = true;
			}
		}, 3500);
	}

	function showToast(message) {
		var text = message == null ? '' : String(message);
		if (!text) {
			return;
		}

		var notified = false;
		try {
			if (
				window.elementor &&
				window.elementor.notifications &&
				typeof window.elementor.notifications.showToast === 'function'
			) {
				window.elementor.notifications.showToast({ message: text });
				notified = true;
			}
		} catch (e) {
			notified = false;
		}

		if (!notified) {
			if (state.isOpen && els.status) {
				showInlineStatus(text, 'success');
			} else {
				showFallbackToast(text);
			}
		}
	}

	function legacyExecCommandCopy(value) {
		var textarea = document.createElement('textarea');
		textarea.value = value;
		textarea.setAttribute('readonly', 'readonly');
		textarea.style.position = 'fixed';
		textarea.style.top = '-9999px';
		textarea.style.left = '-9999px';
		textarea.style.opacity = '0';

		var host = (state.isOpen && els.dialog) ? els.dialog : document.body;
		var previousFocus = document.activeElement;
		var copied = false;

		host.appendChild(textarea);
		try {
			textarea.focus();
			textarea.select();
			textarea.setSelectionRange(0, value.length);
			copied = Boolean(document.execCommand('copy'));
		} catch (e) {
			copied = false;
		} finally {
			if (textarea.parentNode) {
				textarea.parentNode.removeChild(textarea);
			}
			if (previousFocus && typeof previousFocus.focus === 'function') {
				try {
					previousFocus.focus();
				} catch (e) {
					// Ignore focus restoration failures.
				}
			}
		}

		return copied;
	}

	function copyText(text, toastMessage) {
		var value = text == null ? '' : String(text);

		var finish = function (success) {
			if (success && toastMessage) {
				showToast(toastMessage);
			}
			return success;
		};

		if (
			window.navigator &&
			window.navigator.clipboard &&
			typeof window.navigator.clipboard.writeText === 'function'
		) {
			return window.navigator.clipboard.writeText(value).then(
				function () {
					return finish(true);
				},
				function () {
					return finish(legacyExecCommandCopy(value));
				}
			);
		}

		return Promise.resolve(finish(legacyExecCommandCopy(value)));
	}

	function extractBasename(url) {
		if (!url) {
			return '';
		}
		var cleanPath = String(url).split(/[?#]/)[0];
		var segments = cleanPath.split('/');
		var last = segments[segments.length - 1] || '';
		try {
			return decodeURIComponent(last);
		} catch (e) {
			return last;
		}
	}

	function normalizeAttachment(raw) {
		var data = raw && typeof raw.toJSON === 'function' ? raw.toJSON() : (raw || {});
		var url = typeof data.url === 'string' ? data.url : '';
		var filename = '';
		if (typeof data.filename === 'string' && data.filename.trim() !== '') {
			filename = data.filename.trim();
		} else {
			filename = extractBasename(url);
		}
		var title = typeof data.title === 'string' ? data.title : '';
		var id = typeof data.id === 'number' ? data.id : (parseInt(data.id, 10) || 0);

		return {
			id: id,
			filename: filename,
			title: title,
			url: url
		};
	}

	function openMediaPicker(onSelect) {
		if (!window.wp || typeof window.wp.media !== 'function') {
			showInlineStatus(i18n.mediaUnavailable, 'error');
			showToast(i18n.mediaUnavailable);
			return null;
		}

		var frame = window.wp.media({
			title: i18n.mediaTitle,
			button: { text: i18n.mediaButton },
			multiple: true
		});

		frame.on('open', function () {
			try {
				if (frame.content && typeof frame.content.mode === 'function') {
					frame.content.mode('upload');
				}
			} catch (e) {
				// Leave default tab if frame mode switching is unsupported.
			}
		});

		frame.on('select', function () {
			var selection = frame.state().get('selection');
			var items = [];
			if (selection && typeof selection.toJSON === 'function') {
				items = selection.toJSON();
			} else if (selection && Array.isArray(selection.models)) {
				items = selection.models;
			}

			var normalized = [];
			for (var i = 0; i < items.length; i++) {
				var record = normalizeAttachment(items[i]);
				if (record.url) {
					normalized.push(record);
				}
			}

			if (typeof onSelect === 'function') {
				onSelect(normalized);
			}
		});

		frame.open();
		return frame;
	}

	function renderFallbackFiles(files) {
		if (!els.fallbackList || !els.fallbackEmpty) {
			return;
		}

		while (els.fallbackList.firstChild) {
			els.fallbackList.removeChild(els.fallbackList.firstChild);
		}

		if (!files || !files.length) {
			els.fallbackList.hidden = true;
			els.fallbackEmpty.hidden = false;
			return;
		}

		els.fallbackEmpty.hidden = true;
		els.fallbackList.hidden = false;

		for (var i = 0; i < files.length; i++) {
			var file = files[i];
			var li = document.createElement('li');
			li.className = 'stgtk-fallback-item';

			var nameEl = document.createElement('span');
			nameEl.className = 'stgtk-fallback-filename';
			nameEl.textContent = file.filename || file.title || file.url;
			li.appendChild(nameEl);

			var linkEl = document.createElement('a');
			linkEl.className = 'stgtk-fallback-url';
			linkEl.href = file.url;
			linkEl.target = '_blank';
			linkEl.rel = 'noopener noreferrer';
			linkEl.textContent = file.url;
			li.appendChild(linkEl);

			els.fallbackList.appendChild(li);
		}
	}

	function buildFormatterFallback() {
		if (!els.formatterRoot) {
			return;
		}

		var intro = document.createElement('p');
		intro.className = 'stgtk-panel-intro';
		intro.textContent = i18n.formatterIntro;
		els.formatterRoot.appendChild(intro);

		var actions = document.createElement('div');
		actions.className = 'stgtk-panel-actions';

		var pickBtn = document.createElement('button');
		pickBtn.type = 'button';
		pickBtn.id = 'stgtk-formatter-pick-btn';
		pickBtn.className = 'stgtk-btn stgtk-btn-primary';
		pickBtn.textContent = i18n.formatterPickBtn;
		pickBtn.addEventListener('click', function () {
			openMediaPicker(function (files) {
				renderFallbackFiles(files);
				if (files.length) {
					showInlineStatus(files.length === 1 ? '1 file selected.' : files.length + ' files selected.', 'success');
				}
			});
		});
		actions.appendChild(pickBtn);
		els.formatterRoot.appendChild(actions);

		var heading = document.createElement('p');
		heading.className = 'stgtk-fallback-heading';
		heading.textContent = i18n.formatterSelected;
		els.formatterRoot.appendChild(heading);

		var empty = document.createElement('p');
		empty.className = 'stgtk-fallback-empty';
		empty.textContent = i18n.formatterEmpty;
		els.formatterEmpty = empty;
		els.formatterRoot.appendChild(empty);

		var list = document.createElement('ul');
		list.className = 'stgtk-fallback-list';
		list.hidden = true;
		els.fallbackList = list;
		els.formatterRoot.appendChild(list);
	}

	function formatCopiedMessage(count) {
		if (count === 1) {
			return i18n.copiedOneUrl;
		}
		return i18n.copiedManyUrls.replace('%d', String(count));
	}

	function handleQuickUrlSelection(files) {
		var urls = [];
		for (var i = 0; i < files.length; i++) {
			if (files[i].url) {
				urls.push(files[i].url);
			}
		}

		if (!urls.length) {
			showInlineStatus(i18n.noUrlsSelected, 'error');
			return;
		}

		var joined = urls.join('\n');
		state.lastCopiedUrls = joined;
		if (els.quickUrlOutput) {
			els.quickUrlOutput.value = joined;
		}
		if (els.quickUrlResults) {
			els.quickUrlResults.hidden = false;
		}

		var message = formatCopiedMessage(urls.length);
		copyText(joined, message).then(function (copied) {
			if (copied) {
				showInlineStatus(message, 'success');
			} else {
				showInlineStatus(i18n.copyFailed, 'error');
				if (els.quickUrlOutput) {
					els.quickUrlOutput.focus();
					els.quickUrlOutput.select();
				}
			}
		});
	}

	function invokeFormatterCallback(mountFn) {
		if (!els.formatterRoot || typeof mountFn !== 'function') {
			return;
		}
		if (!state.formatterMounted) {
			while (els.formatterRoot.firstChild) {
				els.formatterRoot.removeChild(els.formatterRoot.firstChild);
			}
			els.fallbackEmpty = null;
			els.fallbackList = null;
			state.formatterMounted = true;
		}
		mountFn({
			container: els.formatterRoot,
			openMediaPicker: openMediaPicker,
			copyText: copyText,
			showToast: showToast
		});
	}

	function invokeFooterHelperCallback(mountFn) {
		if (!els.footerHelpers || typeof mountFn !== 'function') {
			return;
		}
		mountFn({
			container: els.footerHelpers,
			copyText: copyText,
			showToast: showToast
		});
	}

	function switchTab(tabSlug, moveFocus) {
		var slug = normalizeTabSlug(tabSlug);
		state.activeTab = slug;

		var isFormatter = slug === 'formatter';

		if (els.tabFormatter && els.panelFormatter) {
			els.tabFormatter.setAttribute('aria-selected', isFormatter ? 'true' : 'false');
			els.tabFormatter.tabIndex = isFormatter ? 0 : -1;
			els.panelFormatter.hidden = !isFormatter;
		}

		if (els.tabQuickUrl && els.panelQuickUrl) {
			els.tabQuickUrl.setAttribute('aria-selected', isFormatter ? 'false' : 'true');
			els.tabQuickUrl.tabIndex = isFormatter ? -1 : 0;
			els.panelQuickUrl.hidden = isFormatter;
		}

		if (moveFocus) {
			var target = isFormatter ? els.tabFormatter : els.tabQuickUrl;
			if (target && typeof target.focus === 'function') {
				target.focus();
			}
		}
	}

	function getFocusableElements() {
		if (!els.dialog) {
			return [];
		}
		var selector = [
			'a[href]',
			'button:not([disabled])',
			'input:not([disabled]):not([type="hidden"])',
			'select:not([disabled])',
			'textarea:not([disabled])',
			'[tabindex]:not([tabindex="-1"])'
		].join(',');
		var nodes = els.dialog.querySelectorAll(selector);
		var result = [];
		for (var i = 0; i < nodes.length; i++) {
			var node = nodes[i];
			if (node.offsetParent !== null && !node.closest('[hidden]')) {
				result.push(node);
			}
		}
		return result;
	}

	function onDocumentKeydown(event) {
		if (!state.isOpen || isMediaModalOpen()) {
			return;
		}

		if (event.key === 'Escape' || event.key === 'Esc') {
			event.preventDefault();
			closeModal();
			return;
		}

		if (event.key === 'Tab') {
			var focusable = getFocusableElements();
			if (!focusable.length) {
				event.preventDefault();
				return;
			}
			var first = focusable[0];
			var last = focusable[focusable.length - 1];
			if (event.shiftKey) {
				if (document.activeElement === first || !els.dialog.contains(document.activeElement)) {
					event.preventDefault();
					last.focus();
				}
			} else if (document.activeElement === last || !els.dialog.contains(document.activeElement)) {
				event.preventDefault();
				first.focus();
			}
		}
	}

	function onTabKeydown(event) {
		if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
			event.preventDefault();
			var next = state.activeTab === 'formatter' ? 'quick-url' : 'formatter';
			switchTab(next, true);
		} else if (event.key === 'Home') {
			event.preventDefault();
			switchTab('formatter', true);
		} else if (event.key === 'End') {
			event.preventDefault();
			switchTab('quick-url', true);
		}
	}

	function ensureModalDom() {
		if (state.modalBuilt) {
			return;
		}

		var backdrop = document.createElement('div');
		backdrop.id = 'stgtk-modal-backdrop';
		backdrop.className = 'stgtk-modal-backdrop';
		backdrop.hidden = true;
		backdrop.addEventListener('click', function (event) {
			if (event.target === backdrop) {
				closeModal();
			}
		});

		var dialog = document.createElement('div');
		dialog.id = 'stgtk-modal';
		dialog.className = 'stgtk-modal';
		dialog.setAttribute('role', 'dialog');
		dialog.setAttribute('aria-modal', 'true');
		dialog.setAttribute('aria-labelledby', 'stgtk-modal-title');
		dialog.tabIndex = -1;

		/* Header */
		var header = document.createElement('div');
		header.className = 'stgtk-modal-header';

		var title = document.createElement('h2');
		title.id = 'stgtk-modal-title';
		title.className = 'stgtk-modal-title';
		title.textContent = i18n.modalTitle;
		header.appendChild(title);

		var closeBtn = document.createElement('button');
		closeBtn.type = 'button';
		closeBtn.className = 'stgtk-modal-close';
		closeBtn.setAttribute('aria-label', i18n.closeAriaLabel);
		closeBtn.textContent = '\u00D7';
		closeBtn.addEventListener('click', closeModal);
		header.appendChild(closeBtn);
		dialog.appendChild(header);

		/* Tabs */
		var tabList = document.createElement('div');
		tabList.className = 'stgtk-tabs';
		tabList.setAttribute('role', 'tablist');
		tabList.setAttribute('aria-label', i18n.tabListLabel);

		var tabFormatter = document.createElement('button');
		tabFormatter.type = 'button';
		tabFormatter.id = 'stgtk-tab-formatter';
		tabFormatter.className = 'stgtk-tab';
		tabFormatter.setAttribute('role', 'tab');
		tabFormatter.setAttribute('aria-controls', 'stgtk-panel-formatter');
		tabFormatter.setAttribute('aria-selected', 'true');
		tabFormatter.setAttribute('data-stgtk-tab', 'formatter');
		tabFormatter.tabIndex = 0;
		tabFormatter.textContent = i18n.tabFormatter;
		tabFormatter.addEventListener('click', function () {
			switchTab('formatter', false);
		});
		tabFormatter.addEventListener('keydown', onTabKeydown);
		tabList.appendChild(tabFormatter);

		var tabQuickUrl = document.createElement('button');
		tabQuickUrl.type = 'button';
		tabQuickUrl.id = 'stgtk-tab-quick-url';
		tabQuickUrl.className = 'stgtk-tab';
		tabQuickUrl.setAttribute('role', 'tab');
		tabQuickUrl.setAttribute('aria-controls', 'stgtk-panel-quick-url');
		tabQuickUrl.setAttribute('aria-selected', 'false');
		tabQuickUrl.setAttribute('data-stgtk-tab', 'quick-url');
		tabQuickUrl.tabIndex = -1;
		tabQuickUrl.textContent = i18n.tabQuickUrl;
		tabQuickUrl.addEventListener('click', function () {
			switchTab('quick-url', false);
		});
		tabQuickUrl.addEventListener('keydown', onTabKeydown);
		tabList.appendChild(tabQuickUrl);
		dialog.appendChild(tabList);

		/* Body */
		var body = document.createElement('div');
		body.className = 'stgtk-modal-body';

		var status = document.createElement('div');
		status.id = 'stgtk-modal-status';
		status.className = 'stgtk-modal-status';
		status.setAttribute('role', 'status');
		status.setAttribute('aria-live', 'polite');
		status.hidden = true;
		body.appendChild(status);

		/* Panel 1: Minutes Formatter */
		var panelFormatter = document.createElement('div');
		panelFormatter.id = 'stgtk-panel-formatter';
		panelFormatter.className = 'stgtk-tab-panel';
		panelFormatter.setAttribute('role', 'tabpanel');
		panelFormatter.setAttribute('aria-labelledby', 'stgtk-tab-formatter');

		var formatterRoot = document.createElement('div');
		formatterRoot.id = 'stgtk-formatter-root';
		panelFormatter.appendChild(formatterRoot);
		body.appendChild(panelFormatter);

		/* Panel 2: Quick Media URL */
		var panelQuickUrl = document.createElement('div');
		panelQuickUrl.id = 'stgtk-panel-quick-url';
		panelQuickUrl.className = 'stgtk-tab-panel';
		panelQuickUrl.setAttribute('role', 'tabpanel');
		panelQuickUrl.setAttribute('aria-labelledby', 'stgtk-tab-quick-url');
		panelQuickUrl.hidden = true;

		var quickIntro = document.createElement('p');
		quickIntro.className = 'stgtk-panel-intro';
		quickIntro.textContent = i18n.quickUrlIntro;
		panelQuickUrl.appendChild(quickIntro);

		var quickActions = document.createElement('div');
		quickActions.className = 'stgtk-panel-actions';

		var quickPickBtn = document.createElement('button');
		quickPickBtn.type = 'button';
		quickPickBtn.id = 'stgtk-quick-url-pick-btn';
		quickPickBtn.className = 'stgtk-btn stgtk-btn-primary';
		quickPickBtn.textContent = i18n.quickUrlPickBtn;
		quickPickBtn.addEventListener('click', function () {
			openMediaPicker(handleQuickUrlSelection);
		});
		quickActions.appendChild(quickPickBtn);
		panelQuickUrl.appendChild(quickActions);

		var quickResults = document.createElement('div');
		quickResults.className = 'stgtk-quick-url-results';
		quickResults.hidden = true;

		var quickLabel = document.createElement('label');
		quickLabel.className = 'stgtk-quick-url-label';
		quickLabel.setAttribute('for', 'stgtk-quick-url-output');
		quickLabel.textContent = i18n.quickUrlLastCopied;
		quickResults.appendChild(quickLabel);

		var quickOutput = document.createElement('textarea');
		quickOutput.id = 'stgtk-quick-url-output';
		quickOutput.className = 'stgtk-quick-url-output';
		quickOutput.readOnly = true;
		quickResults.appendChild(quickOutput);

		var recopyRow = document.createElement('div');
		recopyRow.className = 'stgtk-quick-url-recopy-row';

		var recopyBtn = document.createElement('button');
		recopyBtn.type = 'button';
		recopyBtn.className = 'stgtk-btn stgtk-btn-secondary stgtk-quick-url-recopy-btn';
		recopyBtn.textContent = i18n.quickUrlRecopyBtn;
		recopyBtn.addEventListener('click', function () {
			if (!state.lastCopiedUrls) {
				return;
			}
			var count = state.lastCopiedUrls.split('\n').filter(Boolean).length;
			var msg = formatCopiedMessage(count);
			copyText(state.lastCopiedUrls, msg).then(function (copied) {
				showInlineStatus(copied ? msg : i18n.copyFailed, copied ? 'success' : 'error');
			});
		});
		recopyRow.appendChild(recopyBtn);
		quickResults.appendChild(recopyRow);
		panelQuickUrl.appendChild(quickResults);
		body.appendChild(panelQuickUrl);
		dialog.appendChild(body);

		/* Footer */
		var footer = document.createElement('div');
		footer.className = 'stgtk-modal-footer';

		var footerHelpers = document.createElement('div');
		footerHelpers.id = 'stgtk-modal-footer-helpers';
		footerHelpers.className = 'stgtk-modal-footer-helpers';
		footer.appendChild(footerHelpers);

		var footerCloseBtn = document.createElement('button');
		footerCloseBtn.type = 'button';
		footerCloseBtn.className = 'stgtk-btn stgtk-btn-secondary';
		footerCloseBtn.textContent = i18n.closeLabel;
		footerCloseBtn.addEventListener('click', closeModal);
		footer.appendChild(footerCloseBtn);

		dialog.appendChild(footer);
		backdrop.appendChild(dialog);
		document.body.appendChild(backdrop);

		els.backdrop = backdrop;
		els.dialog = dialog;
		els.status = status;
		els.tabFormatter = tabFormatter;
		els.tabQuickUrl = tabQuickUrl;
		els.panelFormatter = panelFormatter;
		els.panelQuickUrl = panelQuickUrl;
		els.formatterRoot = formatterRoot;
		els.quickUrlResults = quickResults;
		els.quickUrlOutput = quickOutput;
		els.footerHelpers = footerHelpers;
		state.modalBuilt = true;

		if (state.formatterCallbacks.length) {
			var pendingFormatters = state.formatterCallbacks.slice();
			state.formatterCallbacks = [];
			for (var i = 0; i < pendingFormatters.length; i++) {
				invokeFormatterCallback(pendingFormatters[i]);
			}
		} else {
			buildFormatterFallback();
		}

		if (state.footerHelperCallbacks.length) {
			var pendingHelpers = state.footerHelperCallbacks.slice();
			state.footerHelperCallbacks = [];
			for (var j = 0; j < pendingHelpers.length; j++) {
				invokeFooterHelperCallback(pendingHelpers[j]);
			}
		}
	}

	function openModal(tabSlug) {
		ensureModalDom();

		if (!state.isOpen) {
			state.lastFocusedElement = document.activeElement;
			document.addEventListener('keydown', onDocumentKeydown, true);
		}

		showInlineStatus('', '');
		switchTab(tabSlug || state.activeTab || 'formatter', false);

		els.backdrop.hidden = false;
		state.isOpen = true;

		var activeTabEl = state.activeTab === 'quick-url' ? els.tabQuickUrl : els.tabFormatter;
		if (activeTabEl && typeof activeTabEl.focus === 'function') {
			activeTabEl.focus();
		} else if (els.dialog) {
			els.dialog.focus();
		}
	}

	function closeModal() {
		if (!state.isOpen || !els.backdrop) {
			return;
		}

		els.backdrop.hidden = true;
		state.isOpen = false;
		document.removeEventListener('keydown', onDocumentKeydown, true);

		var toRestore = state.lastFocusedElement;
		state.lastFocusedElement = null;
		if (toRestore && typeof toRestore.focus === 'function' && document.contains(toRestore)) {
			try {
				toRestore.focus();
			} catch (e) {
				// Ignore focus restoration errors.
			}
		}
	}

	function registerFormatter(mountFn) {
		if (typeof mountFn !== 'function') {
			return;
		}
		if (state.modalBuilt) {
			invokeFormatterCallback(mountFn);
		} else {
			state.formatterCallbacks.push(mountFn);
		}
	}

	function registerFooterHelper(mountFn) {
		if (typeof mountFn !== 'function') {
			return;
		}
		if (state.modalBuilt) {
			invokeFooterHelperCallback(mountFn);
		} else {
			state.footerHelperCallbacks.push(mountFn);
		}
	}

	/* Public API */
	window.STGTK_MinutesModal = {
		openModal: openModal,
		closeModal: closeModal,
		openMediaPicker: openMediaPicker,
		copyText: copyText,
		showToast: showToast,
		registerFormatter: registerFormatter,
		registerFooterHelper: registerFooterHelper
	};

	/* Elementor V2 top-bar action registration + fallback button */
	function isTopBarButtonRendered() {
		return Boolean(document.querySelector('.stgtk-appbar-icon'));
	}

	function removeFallbackButton() {
		if (els.fallbackBtn && els.fallbackBtn.parentNode) {
			els.fallbackBtn.parentNode.removeChild(els.fallbackBtn);
		}
		els.fallbackBtn = null;
	}

	function renderFallbackButton() {
		if (isTopBarButtonRendered() || els.fallbackBtn || !document.body) {
			return;
		}
		var btn = document.createElement('button');
		btn.type = 'button';
		btn.className = 'stgtk-fallback-btn';
		btn.title = i18n.actionTitle;
		btn.setAttribute('aria-label', i18n.actionTitle);
		btn.appendChild(createSvgIcon(18));
		btn.addEventListener('click', function () {
			openModal('formatter');
		});
		document.body.appendChild(btn);
		els.fallbackBtn = btn;
	}

	function scheduleFallbackCheck() {
		if (state.fallbackScheduled) {
			return;
		}
		state.fallbackScheduled = true;
		window.setTimeout(renderFallbackButton, FALLBACK_DELAY_MS);
	}

	function tryRegisterTopBarAction() {
		if (state.actionRegistered) {
			return true;
		}

		var ReactLib = window.React || (window.wp && window.wp.element);
		var toolsMenu =
			window.elementorV2 &&
			window.elementorV2.editorAppBar &&
			window.elementorV2.editorAppBar.toolsMenu;

		if (!toolsMenu || typeof toolsMenu.registerAction !== 'function' || !ReactLib) {
			return false;
		}

		try {
			toolsMenu.registerAction({
				id: ACTION_ID,
				priority: 1000,
				props: {
					title: i18n.actionTitle,
					icon: makeReactIcon(ReactLib),
					onClick: function () {
						openModal('formatter');
					}
				}
			});
			state.actionRegistered = true;
			if (state.registerTimer) {
				window.clearInterval(state.registerTimer);
				state.registerTimer = null;
			}
			window.setTimeout(function () {
				if (isTopBarButtonRendered()) {
					removeFallbackButton();
				}
			}, 500);
			return true;
		} catch (e) {
			return false;
		}
	}

	function init() {
		if (!tryRegisterTopBarAction()) {
			state.registerTimer = window.setInterval(function () {
				state.registerTries += 1;
				if (tryRegisterTopBarAction() || state.registerTries >= REGISTER_MAX_TRIES) {
					window.clearInterval(state.registerTimer);
					state.registerTimer = null;
				}
			}, REGISTER_POLL_MS);
		}

		if (window.elementor && typeof window.elementor.on === 'function') {
			window.elementor.on('preview:loaded', scheduleFallbackCheck);
		}

		if (document.readyState === 'complete') {
			scheduleFallbackCheck();
		} else {
			window.addEventListener('load', scheduleFallbackCheck);
		}
	}

	if (document.readyState === 'loading') {
		document.addEventListener('DOMContentLoaded', init);
	} else {
		init();
	}
})(window, document);
