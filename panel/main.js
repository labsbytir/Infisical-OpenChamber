"use strict";
(() => {
	// node_modules/.pnpm/@openchamber+sdk@2.12.0/node_modules/@openchamber/sdk/dist/api-version.js
	var OPENCHAMBER_SDK_CHANNEL = "openchamber.sdk";
	var OPENCHAMBER_SDK_API_VERSION = 1;

	// node_modules/.pnpm/@openchamber+sdk@2.12.0/node_modules/@openchamber/sdk/dist/scrollbar-style.js
	var GUEST_SCROLLING_ATTRIBUTE = "data-oc-scrolling";
	var GUEST_SCROLLBAR_CSS = `
:root {
  /* Quiet at rest like the app's own thumbs; hover gives a clear grab target. */
  --oc-scrollbar-thumb: color-mix(in srgb, var(--oc-muted, currentColor) 18%, transparent);
  --oc-scrollbar-thumb-hover: color-mix(in srgb, var(--oc-muted, currentColor) 36%, transparent);
  scrollbar-gutter: stable;
}
* {
  scrollbar-width: thin;
  scrollbar-color: transparent transparent;
}
:hover, [${GUEST_SCROLLING_ATTRIBUTE}] {
  scrollbar-color: var(--oc-scrollbar-thumb) transparent;
}
/* Chromium's standard scrollbar properties otherwise override its pseudo-elements. */
@supports selector(::-webkit-scrollbar) {
  *, :hover, [${GUEST_SCROLLING_ATTRIBUTE}] { scrollbar-width: auto; scrollbar-color: auto; }
  ::-webkit-scrollbar { width: 6px; height: 6px; background: transparent; }
  ::-webkit-scrollbar-track { background: transparent; }
  ::-webkit-scrollbar-thumb {
    background: transparent;
    border-radius: 999px;
    min-width: 24px;
    min-height: 24px;
  }
  :hover::-webkit-scrollbar-thumb, [${GUEST_SCROLLING_ATTRIBUTE}]::-webkit-scrollbar-thumb { background: var(--oc-scrollbar-thumb); }
  ::-webkit-scrollbar-thumb:hover { background: var(--oc-scrollbar-thumb-hover); }
  ::-webkit-scrollbar-corner { background: transparent; }
  ::-webkit-scrollbar-button { display: none; width: 0; height: 0; }
}
@media (forced-colors: active) {
  *, :hover, [${GUEST_SCROLLING_ATTRIBUTE}] { scrollbar-color: auto; }
  ::-webkit-scrollbar-thumb, ::-webkit-scrollbar-thumb:hover { background: CanvasText; }
}
`;
	function installGuestScrollbarActivity(doc) {
		const root2 = doc.documentElement;
		if (root2.hasAttribute("data-oc-scrollbar-activity")) return;
		root2.setAttribute("data-oc-scrollbar-activity", "");
		const timers = /* @__PURE__ */ new WeakMap();
		doc.addEventListener(
			"scroll",
			(event) => {
				const target = event.target === doc ? root2 : event.target;
				if (!(target instanceof Element)) return;
				if (!target.hasAttribute("data-oc-scrolling")) target.setAttribute("data-oc-scrolling", "");
				const pending = timers.get(target);
				if (pending !== void 0) clearTimeout(pending);
				timers.set(
					target,
					setTimeout(() => {
						timers.delete(target);
						target.removeAttribute("data-oc-scrolling");
					}, 1e3)
				);
			},
			{ capture: true, passive: true }
		);
	}
	var GUEST_SCROLLBAR_SCRIPT = `(${installGuestScrollbarActivity.toString()})(document);`;

	// node_modules/.pnpm/@openchamber+sdk@2.12.0/node_modules/@openchamber/sdk/dist/workspace.js
	var GUEST_STORAGE_KEY_MAX = 128;
	var GUEST_STORAGE_VALUE_BYTES = 65536;

	// node_modules/.pnpm/@openchamber+sdk@2.12.0/node_modules/@openchamber/sdk/dist/shells.js
	var GUEST_SHELL_ID_MAX = 128;
	var GUEST_SHELL_OUTPUT_TAIL_MAX = 65536;

	// node_modules/.pnpm/@openchamber+sdk@2.12.0/node_modules/@openchamber/sdk/dist/knowledge.js
	var GUEST_KNOWLEDGE_ID_MAX = 1024;

	// node_modules/.pnpm/@openchamber+sdk@2.12.0/node_modules/@openchamber/sdk/dist/workflows.js
	var GUEST_WORKFLOW_ID_MAX = 1024;

	// node_modules/.pnpm/@openchamber+sdk@2.12.0/node_modules/@openchamber/sdk/dist/host-errors.js
	var HostRequestError = class extends Error {
		code;
		constructor(code, message) {
			super(message);
			this.name = "HostRequestError";
			this.code = code;
		}
	};
	var requireIdentity = (value, maximum = 1024) => {
		if (!value.trim() || value.length > maximum)
			throw new HostRequestError(
				"HOST_REJECTED",
				`Identity must contain 1 to ${maximum} characters.`
			);
	};

	// node_modules/.pnpm/@openchamber+sdk@2.12.0/node_modules/@openchamber/sdk/dist/microphone.js
	var GUEST_MICROPHONE_SAMPLE_RATE_MIN = 8e3;
	var GUEST_MICROPHONE_SAMPLE_RATE_MAX = 192e3;
	var GUEST_MICROPHONE_OPEN_TIMEOUT_MS = 12e4;
	var createSampleQueue = (capacity) => {
		const chunks = [];
		let offset = 0;
		let queued = 0;
		return {
			push: (samples) => {
				chunks.push(samples);
				queued += samples.length;
				while (queued - offset > capacity && chunks.length > 1) {
					const dropped = chunks.shift();
					queued -= dropped?.length ?? 0;
					offset = 0;
				}
			},
			pull: (out) => {
				let written = 0;
				while (written < out.length && chunks.length > 0) {
					const head = chunks[0];
					const count = Math.min(out.length - written, head.length - offset);
					out.set(head.subarray(offset, offset + count), written);
					written += count;
					offset += count;
					if (offset >= head.length) {
						chunks.shift();
						queued -= head.length;
						offset = 0;
					}
				}
				out.fill(0, written);
			},
			clear: () => {
				chunks.length = 0;
				offset = 0;
				queued = 0;
			},
			get size() {
				return queued - offset;
			},
		};
	};
	var createGuestMicrophoneHost = ({
		isEnabled,
		envelope: envelope4,
		nextId: nextId2,
		send,
		postClose,
	}) => {
		let microphone = null;
		const open = async () => {
			if (microphone)
				throw new HostRequestError(
					"HOST_REJECTED",
					"The microphone is already open in this frame."
				);
			if (!isEnabled()) {
				throw new HostRequestError(
					"UNSUPPORTED",
					"This OpenChamber cannot share the microphone with extensions."
				);
			}
			const AudioContextCtor = globalThis.AudioContext;
			if (!(AudioContextCtor instanceof Function))
				throw new HostRequestError("UNSUPPORTED", "This frame has no Web Audio.");
			const context = new AudioContextCtor();
			if (
				context.sampleRate < GUEST_MICROPHONE_SAMPLE_RATE_MIN ||
				context.sampleRate > GUEST_MICROPHONE_SAMPLE_RATE_MAX
			) {
				void context.close().catch(() => void 0);
				throw new HostRequestError(
					"UNSUPPORTED",
					`Audio at ${context.sampleRate} Hz is not supported.`
				);
			}
			const resumed = context.state === "suspended" ? context.resume().catch(() => void 0) : void 0;
			const queue = createSampleQueue(Math.round(context.sampleRate / 4));
			const processor = context.createScriptProcessor(1024, 1, 1);
			processor.onaudioprocess = (event) => queue.pull(event.outputBuffer.getChannelData(0));
			const destination = context.createMediaStreamDestination();
			processor.connect(destination);
			const endedListeners = /* @__PURE__ */ new Set();
			const open2 = {
				queue,
				endedListeners,
				release: () => {
					processor.onaudioprocess = null;
					processor.disconnect();
					queue.clear();
					for (const track of destination.stream.getTracks()) track.stop();
					void context.close().catch(() => void 0);
				},
			};
			microphone = open2;
			try {
				const result = await send(
					{
						...envelope4,
						type: "microphone-open",
						id: nextId2(),
						payload: { sampleRate: context.sampleRate },
					},
					GUEST_MICROPHONE_OPEN_TIMEOUT_MS
				);
				if (!result || !("opened" in result) || result.opened !== true) {
					throw new HostRequestError("HOST_REJECTED", "Host did not open the microphone.");
				}
				await resumed;
				if (microphone !== open2)
					throw new HostRequestError("DISCONNECTED", "The microphone closed while it was opening.");
			} catch (error) {
				if (microphone === open2) microphone = null;
				open2.release();
				postClose();
				throw error;
			}
			return {
				stream: destination.stream,
				close: () => {
					if (microphone !== open2) return;
					microphone = null;
					open2.release();
					postClose();
				},
				onEnded: (listener) => {
					endedListeners.add(listener);
					return () => {
						endedListeners.delete(listener);
					};
				},
			};
		};
		const handleMessage = (message) => {
			if (message.type === "microphone-audio") {
				microphone?.queue.push(message.payload.samples);
				return;
			}
			const open2 = microphone;
			if (!open2) return;
			microphone = null;
			open2.release();
			for (const listener of open2.endedListeners) {
				try {
					listener(message.payload.reason);
				} catch (error) {
					console.error(error);
				}
			}
		};
		const release = () => {
			if (!microphone) return;
			postClose();
			microphone.release();
			microphone = null;
		};
		return { open, handleMessage, release };
	};

	// node_modules/.pnpm/@openchamber+sdk@2.12.0/node_modules/@openchamber/sdk/dist/status-controls.js
	var GUEST_STATUS_CONTROLS_MAX = 4;
	var GUEST_STATUS_CONTROL_ID = /^[a-z][a-z0-9-]{0,39}$/;
	var GUEST_STATUS_CONTROL_LABEL_MAX = 60;
	var GUEST_STATUS_CONTROL_OPTIONS_MAX = 16;
	var GUEST_STATUS_CONTROL_VALUE_MAX = 80;
	var isControlObject = (value) => Object(value) === value && !Array.isArray(value);
	var hasOnlyKeys = (value, keys) => Object.keys(value).every((key) => keys.includes(key));
	var isLabel = (value) =>
		String(value) === value && value.length >= 1 && value.length <= GUEST_STATUS_CONTROL_LABEL_MAX;
	var isValue = (value) =>
		String(value) === value && value.length >= 1 && value.length <= GUEST_STATUS_CONTROL_VALUE_MAX;
	var isGuestStatusControls = (controls) => {
		if (!Array.isArray(controls) || controls.length > GUEST_STATUS_CONTROLS_MAX) return false;
		const ids = /* @__PURE__ */ new Set();
		for (const control of controls) {
			if (
				!isControlObject(control) ||
				!GUEST_STATUS_CONTROL_ID.test(control.id) ||
				!isLabel(control.label)
			)
				return false;
			if (control.disabled !== void 0 && control.disabled !== true && control.disabled !== false)
				return false;
			if (ids.has(control.id)) return false;
			ids.add(control.id);
			if (control.kind === "button") {
				if (!hasOnlyKeys(control, ["kind", "id", "label", "disabled"])) return false;
				continue;
			}
			if (
				control.kind !== "select" ||
				!hasOnlyKeys(control, ["kind", "id", "label", "value", "options", "disabled"])
			)
				return false;
			if (
				!isValue(control.value) ||
				!Array.isArray(control.options) ||
				control.options.length < 1 ||
				control.options.length > GUEST_STATUS_CONTROL_OPTIONS_MAX
			)
				return false;
			const values = /* @__PURE__ */ new Set();
			for (const option of control.options) {
				if (
					!isControlObject(option) ||
					!hasOnlyKeys(option, ["value", "label"]) ||
					!isValue(option.value) ||
					!isLabel(option.label) ||
					values.has(option.value)
				)
					return false;
				values.add(option.value);
			}
			if (!values.has(control.value)) return false;
		}
		return true;
	};

	// node_modules/.pnpm/@openchamber+sdk@2.12.0/node_modules/@openchamber/sdk/dist/status-summary.js
	var GUEST_STATUS_SUMMARY_MAX = 60;
	var normalizeGuestStatusSummary = (summary) => {
		if (summary === null || summary === void 0) {
			return { ok: true, summary: null };
		}
		if (typeof summary !== "string") {
			return {
				ok: false,
				message: `Status summary must be a string of 1 to ${GUEST_STATUS_SUMMARY_MAX} characters, or null.`,
			};
		}
		const trimmed = summary.trim();
		if (trimmed.length === 0) {
			return { ok: true, summary: null };
		}
		if (trimmed.length > GUEST_STATUS_SUMMARY_MAX) {
			return {
				ok: false,
				message: `Status summary must be at most ${GUEST_STATUS_SUMMARY_MAX} characters.`,
			};
		}
		return { ok: true, summary: trimmed };
	};
	var guestStatusSummaryCalls = (request, nextId2, refuse, currentScope) => ({
		setStatusSummary: (summary) => {
			const scope2 = currentScope();
			if (scope2 === void 0) {
				return refuse("UNSUPPORTED", "This host does not support status summaries.");
			}
			const normalized = normalizeGuestStatusSummary(summary);
			if (!normalized.ok) {
				return refuse("HOST_REJECTED", normalized.message);
			}
			return request({
				channel: OPENCHAMBER_SDK_CHANNEL,
				v: OPENCHAMBER_SDK_API_VERSION,
				type: "status-summary",
				id: nextId2(),
				payload: { summary: normalized.summary, scope: scope2 },
			});
		},
	});

	// node_modules/.pnpm/@openchamber+sdk@2.12.0/node_modules/@openchamber/sdk/dist/manifest.js
	var GUEST_PROVIDER_LOGO_BYTES_MAX = 1024 * 1024;
	var TRACKER_URL_TOKENS = ["{id}", "{segment}", "{segments+}"];
	var TRACKER_URL_TOKEN_SET = new Set(TRACKER_URL_TOKENS);

	// node_modules/.pnpm/@openchamber+sdk@2.12.0/node_modules/@openchamber/sdk/dist/session-events.js
	var GUEST_SESSION_EVENT_TYPES = [
		"turn-finished",
		"turn-failed",
		"permission-asked",
		"question-asked",
		"turn-started",
		"session-created",
		"session-archived",
		"session-deleted",
	];
	var SESSION_EVENTS_IDLE_MS = 10 * 6e4;
	var EVENT_TYPES = new Set(GUEST_SESSION_EVENT_TYPES);

	// node_modules/.pnpm/@openchamber+sdk@2.12.0/node_modules/@openchamber/sdk/dist/service-host.js
	var SERVICE_SCHEDULE_IDLE_MS = 10 * 6e4;
	var MENTIONS_IDLE_MS = 10 * 6e4;

	// node_modules/.pnpm/@openchamber+sdk@2.12.0/node_modules/@openchamber/sdk/dist/file-editor.js
	var GUEST_FILE_EDITOR_CONTENT_MAX = 2e7;
	var GUEST_FILE_EDITOR_VERSION_MAX = 256;
	var fileEditorPayloadSize = (value) =>
		"bytes" in value ? value.bytes.byteLength : value.content.length;
	var sameFileEditorDocument = (left, right) => {
		if (left.path !== right.path || left.readOnly !== right.readOnly) return false;
		if (left.encoding === "text" || right.encoding === "text") {
			return (
				left.encoding === "text" && right.encoding === "text" && left.content === right.content
			);
		}
		if (left.bytes.byteLength !== right.bytes.byteLength) return false;
		for (let index = 0; index < left.bytes.byteLength; index += 1) {
			if (left.bytes[index] !== right.bytes[index]) return false;
		}
		return true;
	};

	// node_modules/.pnpm/@openchamber+sdk@2.12.0/node_modules/@openchamber/sdk/dist/model-picker.js
	var GUEST_MODEL_PROVIDER_ID_MAX = 128;
	var GUEST_MODEL_ID_MAX = 256;
	var GUEST_MODEL_PICK_TIMEOUT_MS = 864e5;
	var isBoundedText = (value, max) =>
		String(value) === value && value.length > 0 && value.length <= max;
	var isGuestModelRef = (value) =>
		value !== null &&
		value !== void 0 &&
		Object(value) === value &&
		isBoundedText(value.providerID, GUEST_MODEL_PROVIDER_ID_MAX) &&
		isBoundedText(value.modelID, GUEST_MODEL_ID_MAX);
	var isPickModelResult = (value) =>
		Boolean(value && "model" in value && (value.model === null || isGuestModelRef(value.model)));
	var guestModelPickerCalls = (send, nextId2, refuse, hostHasPicker) => ({
		pickModel: async (request = {}) => {
			if (!hostHasPicker())
				return refuse(
					"UNSUPPORTED",
					"This OpenChamber cannot show its model picker to extensions."
				);
			const current = request.current;
			if (current !== void 0 && !isGuestModelRef(current))
				return refuse("HOST_REJECTED", "current needs a providerID and a modelID.");
			const result = await send(
				{
					channel: OPENCHAMBER_SDK_CHANNEL,
					v: OPENCHAMBER_SDK_API_VERSION,
					type: "pick-model",
					id: nextId2(),
					payload: current
						? { current: { providerID: current.providerID, modelID: current.modelID } }
						: {},
				},
				GUEST_MODEL_PICK_TIMEOUT_MS
			);
			if (!isPickModelResult(result))
				return refuse("HOST_REJECTED", "Host did not return a model choice.");
			return result.model;
		},
	});

	// node_modules/.pnpm/@openchamber+sdk@2.12.0/node_modules/@openchamber/sdk/dist/notify.js
	var GUEST_NOTIFY_TITLE_MAX = 120;
	var GUEST_NOTIFY_BODY_MAX = 500;
	var GUEST_NOTIFY_TAG_MAX = 128;
	var isGuestNotifyResult = (value) =>
		Boolean(
			value &&
			"delivered" in value &&
			(value.delivered === true ||
				(value.delivered === false && "reason" in value && value.reason === "extension-disabled"))
		);
	var guestNotifyCalls = (send, nextId2, refuse, hostSupportsNotify) => ({
		notify: async (payload) => {
			if (!hostSupportsNotify()) {
				return refuse("UNSUPPORTED", "This host does not support extension notifications.");
			}
			const title = payload.title.trim();
			if (!title || title.length > GUEST_NOTIFY_TITLE_MAX) {
				return refuse(
					"HOST_REJECTED",
					`Notification title must contain 1 to ${GUEST_NOTIFY_TITLE_MAX} characters.`
				);
			}
			const next = { title };
			if (payload.body !== void 0) {
				const body = payload.body.trim();
				if (!body || body.length > GUEST_NOTIFY_BODY_MAX) {
					return refuse(
						"HOST_REJECTED",
						`Notification body must contain 1 to ${GUEST_NOTIFY_BODY_MAX} characters.`
					);
				}
				next.body = body;
			}
			if (payload.tag !== void 0) {
				const tag = payload.tag.trim();
				if (!tag || tag.length > GUEST_NOTIFY_TAG_MAX) {
					return refuse(
						"HOST_REJECTED",
						`Notification tag must contain 1 to ${GUEST_NOTIFY_TAG_MAX} characters.`
					);
				}
				next.tag = tag;
			}
			if (payload.showWhenFocused !== void 0) {
				next.showWhenFocused = payload.showWhenFocused;
			}
			const result = await send({
				channel: OPENCHAMBER_SDK_CHANNEL,
				v: OPENCHAMBER_SDK_API_VERSION,
				type: "notify",
				id: nextId2(),
				payload: next,
			});
			if (!isGuestNotifyResult(result)) {
				return refuse("HOST_REJECTED", "Host did not return a notification result.");
			}
			return result;
		},
	});

	// node_modules/.pnpm/@openchamber+sdk@2.12.0/node_modules/@openchamber/sdk/dist/opencode-plugin.js
	var GUEST_OPENCODE_PLUGIN_OPTIONS_MAX = 32;
	var GUEST_OPENCODE_PLUGIN_OPTION_ID = /^[A-Za-z][A-Za-z0-9_.-]{0,63}$/;
	var GUEST_OPENCODE_PLUGIN_OPTIONS_BYTES_MAX = 65536;
	var RESERVED_OPTION_KEYS = /* @__PURE__ */ new Set(["prototype", "constructor"]);
	var isStringPrimitive = (value) =>
		value !== null && value !== void 0 && Object(value) !== value && String(value) === value;
	var isBooleanPrimitive = (value) => value === true || value === false;
	var isOptionValue = (value) =>
		isStringPrimitive(value) || Number.isFinite(value) || isBooleanPrimitive(value);
	var isSafePluginOptionKey = (key) =>
		isStringPrimitive(key) &&
		GUEST_OPENCODE_PLUGIN_OPTION_ID.test(key) &&
		!RESERVED_OPTION_KEYS.has(key);
	var isPlainObject = (value) => {
		if (value === null || value === void 0 || Array.isArray(value) || Object(value) !== value)
			return false;
		const prototype = Object.getPrototypeOf(value);
		return prototype === null || prototype === Object.prototype;
	};
	var isOpenCodePluginOptionsObject = (value) => {
		if (!isPlainObject(value)) return false;
		const entries = Object.entries(Object.getOwnPropertyDescriptors(value)).filter(
			([, descriptor]) => descriptor.enumerable
		);
		if (entries.length > GUEST_OPENCODE_PLUGIN_OPTIONS_MAX) return false;
		if (
			!entries.every(
				([key, descriptor]) =>
					"value" in descriptor && isSafePluginOptionKey(key) && isOptionValue(descriptor.value)
			)
		) {
			return false;
		}
		return (
			new TextEncoder().encode(JSON.stringify(value)).byteLength <=
			GUEST_OPENCODE_PLUGIN_OPTIONS_BYTES_MAX
		);
	};
	var isOpenCodePluginOptionsUpdate = (value) => {
		if (!isPlainObject(value)) return false;
		const descriptors = Object.entries(Object.getOwnPropertyDescriptors(value)).filter(
			([, descriptor]) => descriptor.enumerable
		);
		for (const [key, descriptor] of descriptors) {
			if (!("value" in descriptor)) return false;
			if (key === "options") {
				if (descriptor.value !== void 0 && !isOpenCodePluginOptionsObject(descriptor.value))
					return false;
			} else if (key === "unset") {
				if (descriptor.value !== void 0) {
					if (
						!Array.isArray(descriptor.value) ||
						descriptor.value.length > GUEST_OPENCODE_PLUGIN_OPTIONS_MAX
					)
						return false;
					if (
						!descriptor.value.every(
							(entry) => isStringPrimitive(entry) && isSafePluginOptionKey(entry)
						)
					)
						return false;
				}
			} else if (key === "replace") {
				if (descriptor.value !== void 0 && !isBooleanPrimitive(descriptor.value)) return false;
			} else {
				return false;
			}
		}
		return true;
	};
	var isSecretsSet = (value) =>
		Array.isArray(value) &&
		value.length <= GUEST_OPENCODE_PLUGIN_OPTIONS_MAX &&
		value.every((entry) => isStringPrimitive(entry) && isSafePluginOptionKey(entry));
	var isOpenCodePluginOptionsResult = (value) =>
		Boolean(
			value &&
			"kind" in value &&
			value.kind === "opencode-plugin-options" &&
			isOpenCodePluginOptionsObject(value.options) &&
			isSecretsSet(value.secretsSet) &&
			(value.applied === void 0 || isBooleanPrimitive(value.applied))
		);

	// node_modules/.pnpm/@openchamber+sdk@2.12.0/node_modules/@openchamber/sdk/dist/opencode-plugin-client.js
	var envelope = { channel: OPENCHAMBER_SDK_CHANNEL, v: OPENCHAMBER_SDK_API_VERSION };
	var toSnapshot = (result) =>
		result.applied === void 0
			? { options: result.options, secretsSet: result.secretsSet }
			: { options: result.options, secretsSet: result.secretsSet, applied: result.applied };
	var isPlainUpdateRecord = (value) => {
		if (Array.isArray(value)) return false;
		const prototype = Object.getPrototypeOf(value);
		return prototype === null || prototype === Object.prototype;
	};
	var isStringPrimitive2 = (value) => Object(value) !== value && String(value) === value;
	var guestOpenCodePluginOptionsCalls = ({
		send,
		nextId: nextId2,
		refuse,
		hostSupportsOptions,
		emit,
	}) => {
		const listeners = /* @__PURE__ */ new Set();
		let lastSnapshot = null;
		const calls = {
			getOpenCodePluginOptions: async () => {
				if (!hostSupportsOptions()) {
					return refuse(
						"UNSUPPORTED",
						"This OpenChamber does not support OpenCode plugin options."
					);
				}
				const result = await send({
					...envelope,
					type: "opencode-plugin-options-get",
					id: nextId2(),
				});
				if (!isOpenCodePluginOptionsResult(result)) {
					return refuse("HOST_REJECTED", "Host did not return OpenCode plugin options.");
				}
				return toSnapshot(result);
			},
			setOpenCodePluginOptions: async (options, update) => {
				if (!hostSupportsOptions()) {
					return refuse(
						"UNSUPPORTED",
						"This OpenChamber does not support OpenCode plugin options."
					);
				}
				if (!isOpenCodePluginOptionsObject(options)) {
					return refuse(
						"HOST_REJECTED",
						"Plugin options must be a bounded JSON object with safe keys."
					);
				}
				const payload = { options };
				if (update !== void 0) {
					if (update === null || Object(update) !== update || !isPlainUpdateRecord(update)) {
						return refuse(
							"HOST_REJECTED",
							"Plugin options update settings must be a plain object."
						);
					}
					const updateEntries = Object.entries(Object.getOwnPropertyDescriptors(update)).filter(
						([, descriptor]) => descriptor.enumerable
					);
					for (const [key, descriptor] of updateEntries) {
						if (!("value" in descriptor) || (key !== "unset" && key !== "replace")) {
							return refuse(
								"HOST_REJECTED",
								"Plugin options update only supports unset and replace."
							);
						}
					}
					if (update.unset !== void 0) payload.unset = update.unset;
					if (update.replace !== void 0) payload.replace = update.replace;
				}
				if (!isOpenCodePluginOptionsUpdate(payload)) {
					return refuse("HOST_REJECTED", "Plugin options update is invalid.");
				}
				const result = await send({
					...envelope,
					type: "opencode-plugin-options-set",
					id: nextId2(),
					payload,
				});
				if (!isOpenCodePluginOptionsResult(result)) {
					return refuse("HOST_REJECTED", "Host did not return updated OpenCode plugin options.");
				}
				return toSnapshot(result);
			},
			onOpenCodePluginOptions: (listener) => {
				listeners.add(listener);
				if (lastSnapshot) listener(lastSnapshot);
				return () => {
					listeners.delete(listener);
				};
			},
		};
		return {
			calls,
			push: ({ payload }) => {
				if (
					!isOpenCodePluginOptionsObject(payload.options) ||
					!Array.isArray(payload.secretsSet) ||
					!payload.secretsSet.every(
						(entry) => isStringPrimitive2(entry) && isSafePluginOptionKey(entry)
					)
				) {
					return;
				}
				const snapshot =
					payload.applied === void 0
						? { options: payload.options, secretsSet: payload.secretsSet }
						: {
								options: payload.options,
								secretsSet: payload.secretsSet,
								applied: payload.applied,
							};
				lastSnapshot = snapshot;
				emit(listeners, snapshot);
			},
			dispose: () => {
				listeners.clear();
				lastSnapshot = null;
			},
		};
	};

	// node_modules/.pnpm/@openchamber+sdk@2.12.0/node_modules/@openchamber/sdk/dist/host-ready.js
	var guestReadyCalls = (listeners, lastReady) => {
		const onReady = (listener) => {
			listeners.add(listener);
			const ready = lastReady();
			if (ready) listener(ready);
			return () => {
				listeners.delete(listener);
			};
		};
		const onLocale = (listener) => {
			let delivered = null;
			return onReady((context) => {
				if (context.locale === delivered) return;
				delivered = context.locale;
				listener(context.locale);
			});
		};
		return { onReady, onLocale };
	};

	// node_modules/.pnpm/@openchamber+sdk@2.12.0/node_modules/@openchamber/sdk/dist/popover.js
	var GUEST_POPOVER_ID = /^[A-Za-z0-9_-]{1,80}$/;
	var GUEST_POPOVER_COORDINATE_MAX = 1e5;
	var GUEST_POPOVER_WIDTH_MIN = 160;
	var GUEST_POPOVER_WIDTH_MAX = 640;
	var GUEST_POPOVER_HEIGHT_MIN = 48;
	var GUEST_POPOVER_HEIGHT_MAX = 480;
	var GUEST_POPOVER_DATA_MAX = 16e3;
	var GUEST_POPOVER_DATA_DEPTH_MAX = 32;
	var GUEST_POPOVER_SIDES = ["left", "right", "top", "bottom"];
	var hasBoundedJsonTree = (value, depth = 0, budget = { remaining: GUEST_POPOVER_DATA_MAX }) => {
		if (--budget.remaining < 0 || depth >= GUEST_POPOVER_DATA_DEPTH_MAX) return false;
		if (value === null) return true;
		const children = Array.isArray(value)
			? value
			: Object(value) === value
				? Object.values(value)
				: [];
		for (const item of children) {
			if (!hasBoundedJsonTree(item, depth + 1, budget)) return false;
		}
		return true;
	};
	var isFiniteJson = (value) => {
		if (value === null || value === true || value === false) return true;
		if (Array.isArray(value))
			return (
				Object.keys(value).every(
					(key) => /^(0|[1-9]\d*)$/.test(key) && Number(key) < value.length
				) && value.every(isFiniteJson)
			);
		if (Object(value) === value) {
			const prototype = Object.getPrototypeOf(value);
			return (
				(prototype === null || prototype === Object.prototype) &&
				Object.values(value).every(isFiniteJson)
			);
		}
		return String(value) === value || Number.isFinite(value);
	};
	var isGuestPopoverRequest = (request) => {
		try {
			if (
				String(request.id) !== request.id ||
				!GUEST_POPOVER_ID.test(request.id) ||
				!Number.isFinite(request.anchor.x) ||
				Math.abs(request.anchor.x) > GUEST_POPOVER_COORDINATE_MAX ||
				!Number.isFinite(request.anchor.y) ||
				Math.abs(request.anchor.y) > GUEST_POPOVER_COORDINATE_MAX ||
				!Number.isFinite(request.anchor.width) ||
				!Number.isFinite(request.anchor.height) ||
				request.anchor.width <= 0 ||
				request.anchor.height <= 0 ||
				request.anchor.width > GUEST_POPOVER_COORDINATE_MAX ||
				request.anchor.height > GUEST_POPOVER_COORDINATE_MAX ||
				!Number.isInteger(request.width) ||
				request.width < GUEST_POPOVER_WIDTH_MIN ||
				request.width > GUEST_POPOVER_WIDTH_MAX ||
				!Number.isInteger(request.height) ||
				request.height < GUEST_POPOVER_HEIGHT_MIN ||
				request.height > GUEST_POPOVER_HEIGHT_MAX ||
				(request.side !== void 0 && !GUEST_POPOVER_SIDES.includes(request.side)) ||
				(request.focus !== void 0 && request.focus !== true && request.focus !== false) ||
				!hasBoundedJsonTree(request.data) ||
				!isFiniteJson(request.data)
			)
				return false;
			return JSON.stringify(request.data).length <= GUEST_POPOVER_DATA_MAX;
		} catch {
			return false;
		}
	};
	var guestPopoverBlockName = (ready) =>
		ready?.surface === "block" && ready.block?.placement === "popover" ? ready.block.name : null;
	var guestPopoverEscapeHandler = (ready, close) => (event) => {
		if (!("key" in event) || event.key !== "Escape") return;
		const frame = ready();
		const id = frame?.surface === "popover" ? frame.popover?.id : guestPopoverBlockName(frame);
		if (!id) return;
		event.preventDefault();
		close(id);
	};

	// node_modules/.pnpm/@openchamber+sdk@2.12.0/node_modules/@openchamber/sdk/dist/navigation.js
	var GUEST_COMMIT_SHA = /^[0-9a-f]{7,64}$/i;
	var isGuestCommitSha = (value) => GUEST_COMMIT_SHA.test(value);
	var GUEST_WALKTHROUGH_BASE_MAX = 255;
	var guestNavigationCalls = (request, nextId2, refuse) => ({
		openSurface: (surfaceId, options) =>
			request({
				channel: OPENCHAMBER_SDK_CHANNEL,
				v: OPENCHAMBER_SDK_API_VERSION,
				type: "open-surface",
				id: nextId2(),
				payload: options === void 0 ? { surfaceId } : { surfaceId, options },
			}),
		openCommit: (sha) =>
			isGuestCommitSha(sha)
				? request({
						channel: OPENCHAMBER_SDK_CHANNEL,
						v: OPENCHAMBER_SDK_API_VERSION,
						type: "open-commit",
						id: nextId2(),
						payload: { sha },
					})
				: refuse("Commit id must be 7 to 64 hex characters."),
		openWalkthrough: ({ base }) => {
			const trimmed = base.trim();
			if (!trimmed || trimmed.length > GUEST_WALKTHROUGH_BASE_MAX)
				return refuse(`Base must contain 1 to ${GUEST_WALKTHROUGH_BASE_MAX} characters.`);
			return request({
				channel: OPENCHAMBER_SDK_CHANNEL,
				v: OPENCHAMBER_SDK_API_VERSION,
				type: "open-walkthrough",
				id: nextId2(),
				payload: { base: trimmed },
			});
		},
	});

	// node_modules/.pnpm/@openchamber+sdk@2.12.0/node_modules/@openchamber/sdk/dist/page-dirty.js
	var GUEST_PAGE_DIRTY_REASON_MAX = 200;
	var isUnsafeReasonCode = (code) =>
		code <= 31 ||
		(code >= 127 && code <= 159) ||
		code === 1564 ||
		code === 8206 ||
		code === 8207 ||
		(code >= 8234 && code <= 8238) ||
		(code >= 8294 && code <= 8297);
	var normalizePageDirtyReason = (value) => {
		if (value === void 0 || String(value) !== value) return void 0;
		let scrubbed = "";
		for (let index = 0; index < value.length; index += 1) {
			const code = value.charCodeAt(index);
			scrubbed += isUnsafeReasonCode(code) ? " " : value[index];
		}
		const cleaned = scrubbed
			.replace(/\s+/g, " ")
			.trim()
			.slice(0, GUEST_PAGE_DIRTY_REASON_MAX)
			.trim();
		return cleaned.length > 0 ? cleaned : void 0;
	};
	var normalizePageDirtyState = (state) => {
		if (!state.dirty) return { dirty: false };
		const reason = normalizePageDirtyReason(state.reason);
		return reason ? { dirty: true, reason } : { dirty: true };
	};
	var createPageDirtyClient = (options) => {
		let pending = null;
		let lastSent = null;
		const transmit = (normalized) => {
			if (!options.canPost() || !options.isSupported()) return;
			if (lastSent && lastSent.dirty === normalized.dirty && lastSent.reason === normalized.reason)
				return;
			lastSent = { dirty: normalized.dirty, reason: normalized.reason };
			options.post({ ...options.envelope, type: "page-dirty", payload: normalized });
		};
		return {
			report: (state) => {
				if (!options.canPost() || !state || (state.dirty !== true && state.dirty !== false)) return;
				const normalized = normalizePageDirtyState(state);
				if (!options.hasReady()) {
					pending = normalized;
					return;
				}
				transmit(normalized);
			},
			onReady: (supported) => {
				if (!supported) {
					pending = null;
					lastSent = null;
					return;
				}
				if (pending !== null) {
					const queued = pending;
					pending = null;
					transmit(queued);
				}
			},
			dispose: () => {
				pending = null;
				lastSent = null;
			},
		};
	};

	// node_modules/.pnpm/@openchamber+sdk@2.12.0/node_modules/@openchamber/sdk/dist/contract.js
	var GUEST_BLOCK_ANSWER_MAX = 2e3;
	var GUEST_FILE_STAT_KINDS = ["file", "directory", "other", "missing"];
	var isStartSessionResult = (value) => Boolean(value && "sessionId" in value);
	var isPromptResult = (value) => Boolean(value && "sent" in value && !("sessionId" in value));
	var GUEST_TOAST_MAX = 500;
	var GUEST_CLIPBOARD_TEXT_MAX = 32e3;
	var GUEST_COMPOSE_TEXT_MAX = 16e3;
	var GUEST_ATTACH_ID_MAX = 128;
	var GUEST_ATTACH_TITLE_MAX = 200;
	var GUEST_ATTACH_URL_MAX = 2e3;
	var GUEST_ATTACH_TEXT_MAX = 16e3;
	var GUEST_ATTACH_AUTHOR_MAX = 80;
	var GUEST_ATTACH_BRANCH_MAX = 200;
	var GUEST_ATTACH_DATA_MAX = 16e3;
	var GUEST_REQUEST_PATH_MAX = 2e3;
	var GUEST_REQUEST_TIMEOUT_MS = 2e4;
	var GUEST_FILE_PATH_MAX = 1024;
	var GUEST_FILE_CONTENT_MAX = 2e6;
	var GUEST_GENERATE_PROMPT_MAX = 64e3;
	var GUEST_GENERATE_SYSTEM_MAX = 8e3;
	var GUEST_GENERATE_OUTPUT_TOKENS_MAX = 4e3;
	var GUEST_GENERATE_TIMEOUT_MS = 96e4;
	var GUEST_GENERATE_LATE_KEEP_MS = 60 * 6e4;
	var GUEST_BADGE_MAX = 999;
	var GUEST_FRAME_HEIGHT_MAX = 1e4;
	var GUEST_RESOLVE_ERROR_MAX = 500;
	var GUEST_TRACKER_ID_MAX = 1024;
	var GUEST_TRACKER_QUERY_MAX = 512;
	var GUEST_TRACKER_CURSOR_MAX = 2048;
	var GUEST_TRACKER_STATE_MAX = 32;
	var GUEST_TRACKER_TIMEOUT_MS = 12e4;
	var HOST_REQUEST_ERROR_CODES = [
		"HOST_UNAVAILABLE",
		"HOST_TIMEOUT",
		"HOST_REJECTED",
		"DISCONNECTED",
		"DISABLED",
		"BAD_PATH",
		"NO_INTEGRATION",
		"NO_SERVICE",
		"SERVICE_FAILED",
		"REQUEST_FAILED",
		"RESPONSE_TOO_LARGE",
		"NO_SESSION",
		"SESSION_BUSY",
		"NOT_GRANTED",
		"NO_DIRECTORY",
		"NOT_FOUND",
		"FILE_TOO_LARGE",
		"DENIED",
		"NO_MODEL",
		"MODEL_FAILED",
		"TOO_MANY_NOTIFICATIONS",
		"UNSUPPORTED",
	];
	var SERVICE_STATUS_VALUES = ["stopped", "starting", "ready", "failed"];
	var hostRequestErrorCodeSet = new Set(HOST_REQUEST_ERROR_CODES);
	var isHostRequestErrorCode = (value) => hostRequestErrorCodeSet.has(value);
	var resolveHostRequestErrorCode = (value) =>
		value && isHostRequestErrorCode(value) ? value : "HOST_REJECTED";
	var isJsonValue = (value) => {
		if (value === void 0) return false;
		if (value === null || value === true || value === false) return true;
		if (String(value) === value) return true;
		if (Number(value) === value) return Number.isFinite(value);
		if (Array.isArray(value)) return value.every(isJsonValue);
		if (Object(value) === value) return Object.values(value).every(isJsonValue);
		return false;
	};
	var isAttachData = (value) =>
		isJsonValue(value) && JSON.stringify(value).length <= GUEST_ATTACH_DATA_MAX;
	var clampBranch = (value) => value?.trim().slice(0, GUEST_ATTACH_BRANCH_MAX) ?? "";
	var clampAttachRequest = (request) => {
		const id = request.id.trim().slice(0, GUEST_ATTACH_ID_MAX);
		const title = request.title.trim().slice(0, GUEST_ATTACH_TITLE_MAX);
		const url = request.url.trim().slice(0, GUEST_ATTACH_URL_MAX);
		const text = request.text?.trim().slice(0, GUEST_ATTACH_TEXT_MAX);
		const author = request.author?.trim().slice(0, GUEST_ATTACH_AUTHOR_MAX);
		const kind = request.kind === "pull" ? "pull" : "issue";
		const next = {
			providerId: request.providerId.trim(),
			id,
			title: title || id,
			url,
			kind,
		};
		if (text) {
			next.text = text;
		}
		if (author) {
			next.author = author;
		}
		if (kind === "pull") {
			const head = clampBranch(request.branches?.head);
			const base = clampBranch(request.branches?.base);
			if (head && base) {
				next.branches = { head, base };
			}
		}
		if (isAttachData(request.data)) {
			next.data = request.data;
		}
		return next;
	};
	var clampStartSessionRequest = (request) => {
		const next = clampAttachRequest(request);
		if (request.projectId) next.projectId = request.projectId;
		if (request.navigation) next.navigation = request.navigation;
		if (request.worktree) {
			next.worktree = request.worktree;
		}
		return next;
	};
	var clampPromptRequest = (request) => {
		const next = {
			text: request.text.trim().slice(0, GUEST_COMPOSE_TEXT_MAX),
		};
		if (request.send) {
			next.send = true;
		}
		return next;
	};
	var clampBadgeCount = (count) => {
		if (count === null || !Number.isFinite(count)) return null;
		return Math.min(GUEST_BADGE_MAX, Math.max(0, Math.round(count)));
	};
	var clampFrameHeight = (height) => {
		if (!Number.isFinite(height)) return 0;
		return Math.min(GUEST_FRAME_HEIGHT_MAX, Math.max(0, Math.ceil(height)));
	};
	var isGuestFilePath = (value) =>
		value.length > 0 &&
		value.length <= GUEST_FILE_PATH_MAX &&
		!value.includes("\0") &&
		!value.includes("\\");
	var isGuestRequestPath = (value) => {
		if (
			!value.startsWith("/") ||
			value.includes("\0") ||
			value.includes("\\") ||
			value.includes("://")
		) {
			return false;
		}
		if (value.length > GUEST_REQUEST_PATH_MAX) {
			return false;
		}
		const segments = value.split("/");
		return !segments.some((segment) => segment === "." || segment === "..");
	};
	var serviceStatusSet = new Set(SERVICE_STATUS_VALUES);
	var isServiceStatusResult = (value) =>
		Boolean(
			value && "status" in value && serviceStatusSet.has(String(value.status)) && !("body" in value)
		);
	var isFileReadResult = (value) =>
		Boolean(value && "content" in value && String(value.content) === value.content);
	var isFileWriteResult = (value) => Boolean(value && "written" in value && value.written === true);
	var isFileListResult = (value) =>
		Boolean(value && "entries" in value && Array.isArray(value.entries));
	var fileStatKindSet = new Set(GUEST_FILE_STAT_KINDS);
	var isFileStatResult = (value) =>
		Boolean(
			value &&
			"kind" in value &&
			"size" in value &&
			fileStatKindSet.has(String(value.kind)) &&
			Number.isFinite(value.size)
		);
	var isGenerateResult = (value) =>
		Boolean(value && "text" in value && String(value.text) === value.text && !("status" in value));
	var HOST_PUSH_TYPES = /* @__PURE__ */ new Set([
		"workspace",
		"shells",
		"knowledge",
		"workflow-runs",
		"ready",
		"directory",
		"session",
		"connection",
		"settings",
		"opencode-plugin-options",
		"session-lifecycle",
		"item",
		"resolve",
		"action",
		"service-event",
		"status-control-event",
		"popover-closed",
		"file-open",
		"file-snapshot",
		"file-saved",
		"generate-late",
		"microphone-audio",
		"microphone-ended",
	]);
	var asWireRecord = (data) => (Object(data) === data ? data : null);
	var isNonEmptyString = (value) => String(value) === value && value.length > 0;
	var readResultMessage = (wire) => {
		if (!isNonEmptyString(wire.id)) return null;
		if (wire.ok === true) {
			const message = {
				channel: OPENCHAMBER_SDK_CHANNEL,
				v: OPENCHAMBER_SDK_API_VERSION,
				type: "result",
				id: wire.id,
				ok: true,
			};
			if (Object(wire.payload) === wire.payload) {
				message.payload = wire.payload;
			}
			return message;
		}
		if (wire.ok === false && isNonEmptyString(wire.error)) {
			return {
				channel: OPENCHAMBER_SDK_CHANNEL,
				v: OPENCHAMBER_SDK_API_VERSION,
				type: "result",
				id: wire.id,
				ok: false,
				error: wire.error,
				code: resolveHostRequestErrorCode(isNonEmptyString(wire.code) ? wire.code : void 0),
			};
		}
		return null;
	};
	var readHostMessage = (data) => {
		const wire = asWireRecord(data);
		if (!wire || wire.channel !== OPENCHAMBER_SDK_CHANNEL || wire.v !== OPENCHAMBER_SDK_API_VERSION)
			return null;
		if (wire.type === "result") return readResultMessage(wire);
		if (!HOST_PUSH_TYPES.has(String(wire.type)) || Object(wire.payload) !== wire.payload)
			return null;
		return wire;
	};

	// node_modules/.pnpm/@openchamber+sdk@2.12.0/node_modules/@openchamber/sdk/dist/session-links.js
	var guestSessionLinkCalls = (request, nextId2, refuse, hostSupportsTargets) => {
		const envelope4 = { channel: OPENCHAMBER_SDK_CHANNEL, v: OPENCHAMBER_SDK_API_VERSION };
		const badTarget = (sessionId) =>
			sessionId !== void 0 && (!sessionId.trim() || sessionId.length > 1024);
		const unsupported = () =>
			refuse("UNSUPPORTED", "This OpenChamber cannot target a session or remove a link.");
		return {
			sessionLink: (payload) => {
				if (badTarget(payload.sessionId))
					return refuse("HOST_REJECTED", "Identity must contain 1 to 1024 characters.");
				if (payload.sessionId !== void 0 && !hostSupportsTargets()) return unsupported();
				return request({
					...envelope4,
					type: "session-link",
					id: nextId2(),
					payload: { ...clampAttachRequest(payload), sessionId: payload.sessionId },
				});
			},
			sessionUnlink: ({ url, sessionId }) => {
				if (badTarget(sessionId))
					return refuse("HOST_REJECTED", "Identity must contain 1 to 1024 characters.");
				if (!hostSupportsTargets()) return unsupported();
				const address = url.trim().slice(0, GUEST_ATTACH_URL_MAX);
				if (!address) return refuse("BAD_PATH", "A link URL is required.");
				return request({
					...envelope4,
					type: "session-unlink",
					id: nextId2(),
					payload: { url: address, sessionId },
				});
			},
		};
	};

	// node_modules/.pnpm/@openchamber+sdk@2.12.0/node_modules/@openchamber/sdk/dist/service-bytes.js
	var GUEST_SERVICE_BYTES_MAX = 67108864;
	var GUEST_SERVICE_BYTES_TIMEOUT_MS = 3e5;
	var isGuestRequestResult = (value) =>
		Boolean(value && "status" in value && "body" in value && Number.isInteger(value.status));
	var isGuestServiceBytesResult = (value) =>
		Boolean(
			value &&
			"status" in value &&
			"bytes" in value &&
			Number.isInteger(value.status) &&
			value.bytes instanceof Uint8Array
		);
	var guestServiceRequestCall = (send, nextId2, refuse, rejectBadPath2, hostMovesBytes) => {
		async function serviceRequest(payload) {
			if (!isGuestRequestPath(payload.path)) return rejectBadPath2();
			const wantsBytes = payload.responseType === "bytes";
			const binary = payload.bytes !== void 0 || wantsBytes;
			if (binary && !hostMovesBytes()) {
				return refuse(
					"UNSUPPORTED",
					"This OpenChamber cannot move bytes between a panel and its service."
				);
			}
			if (payload.bytes !== void 0) {
				if (
					!(payload.bytes instanceof Uint8Array) ||
					payload.body !== void 0 ||
					payload.method === "GET"
				) {
					return refuse(
						"HOST_REJECTED",
						"Send bytes as a Uint8Array, without a body, on a method other than GET."
					);
				}
				if (payload.bytes.byteLength > GUEST_SERVICE_BYTES_MAX) {
					return refuse("FILE_TOO_LARGE", `Bytes are over ${GUEST_SERVICE_BYTES_MAX}.`);
				}
			}
			const message = {
				channel: OPENCHAMBER_SDK_CHANNEL,
				v: OPENCHAMBER_SDK_API_VERSION,
				type: "service-request",
				id: nextId2(),
				payload,
			};
			const result = await (binary ? send(message, GUEST_SERVICE_BYTES_TIMEOUT_MS) : send(message));
			if (wantsBytes) {
				if (isGuestServiceBytesResult(result)) return result;
			} else if (isGuestRequestResult(result)) {
				return result;
			}
			return refuse("HOST_REJECTED", "Host service request result was empty.");
		}
		return serviceRequest;
	};

	// node_modules/.pnpm/@openchamber+sdk@2.12.0/node_modules/@openchamber/sdk/dist/project-icon.js
	var isGuestProjectIcon = (value) => {
		if (!value || Object(value) !== value) return false;
		const icon2 = value;
		if (icon2.kind === "image") {
			const mime = String(icon2.mime);
			const dataUrl = String(icon2.dataUrl);
			const background = icon2.background === null ? null : String(icon2.background);
			return (
				mime === icon2.mime &&
				mime.length > 0 &&
				dataUrl === icon2.dataUrl &&
				dataUrl.startsWith("data:") &&
				(background === null || background === icon2.background)
			);
		}
		if (icon2.kind === "symbol") {
			const symbol = String(icon2.symbol);
			const color = icon2.color === null ? null : String(icon2.color);
			return (
				symbol === icon2.symbol && symbol.length > 0 && (color === null || color === icon2.color)
			);
		}
		return false;
	};

	// node_modules/.pnpm/@openchamber+sdk@2.12.0/node_modules/@openchamber/sdk/dist/workspace-client.js
	var guestWorkspaceCalls = (send, nextId2, requireIdentity2, refuse) => {
		const envelope4 = { channel: OPENCHAMBER_SDK_CHANNEL, v: OPENCHAMBER_SDK_API_VERSION };
		const readWorkspace = async (query2) => {
			if (query2.kind !== "projects") requireIdentity2(query2.projectId);
			const result = await send({
				...envelope4,
				type: "workspace-read",
				id: nextId2(),
				payload: query2,
			});
			if (!result || !("kind" in result) || !("state" in result) || result.kind !== query2.kind)
				return refuse("Host did not return workspace data.");
			return result;
		};
		return {
			listProjects: async () => {
				const result = await readWorkspace({ kind: "projects" });
				if (result.kind !== "projects") return refuse("Expected projects.");
				return result;
			},
			getProjectIcon: async (projectId2) => {
				requireIdentity2(projectId2);
				const result = await send({
					...envelope4,
					type: "project-icon",
					id: nextId2(),
					payload: { projectId: projectId2 },
				});
				if (!isGuestProjectIcon(result)) return refuse("Host did not return a project icon.");
				return result;
			},
			listWorktrees: async (projectId2) => {
				const result = await readWorkspace({ kind: "worktrees", projectId: projectId2 });
				if (result.kind !== "worktrees") return refuse("Expected worktrees.");
				return result;
			},
			listSessions: async (projectId2) => {
				const result = await readWorkspace({ kind: "sessions", projectId: projectId2 });
				if (result.kind !== "sessions") return refuse("Expected sessions.");
				return result;
			},
		};
	};

	// node_modules/.pnpm/@openchamber+sdk@2.12.0/node_modules/@openchamber/sdk/dist/knowledge-client.js
	var envelope2 = { channel: OPENCHAMBER_SDK_CHANNEL, v: OPENCHAMBER_SDK_API_VERSION };
	var isCount = (value) => Number.isSafeInteger(value) && value >= 0;
	var validSnapshot = (snapshot) =>
		Array.isArray(snapshot.plans) &&
		Array.isArray(snapshot.todos) &&
		isCount(snapshot.plansTotal) &&
		isCount(snapshot.todosTotal) &&
		(snapshot.complete === true || snapshot.complete === false) &&
		["ready", "loading", "error"].includes(snapshot.state);
	var guestKnowledgeCalls = ({ send, post, nextId: nextId2, isDisposed, emit }) => {
		const listeners = /* @__PURE__ */ new Map();
		const calls = {
			listKnowledge: async (projectId2, options) => {
				requireIdentity(projectId2, GUEST_KNOWLEDGE_ID_MAX);
				const { plansOffset, todosOffset } = options ?? {};
				if ([plansOffset, todosOffset].some((offset) => offset !== void 0 && !isCount(offset))) {
					throw new HostRequestError(
						"HOST_REJECTED",
						"Knowledge offsets must be non-negative safe integers."
					);
				}
				const result = await send({
					...envelope2,
					type: "knowledge-list",
					id: nextId2(),
					payload: { projectId: projectId2, plansOffset, todosOffset },
				});
				if (
					!result ||
					!("kind" in result) ||
					result.kind !== "knowledge" ||
					result.projectId !== projectId2 ||
					!validSnapshot(result)
				) {
					throw new HostRequestError("HOST_REJECTED", "Host did not return project knowledge.");
				}
				return result;
			},
			onKnowledge: async (projectId2, listener) => {
				requireIdentity(projectId2, GUEST_KNOWLEDGE_ID_MAX);
				const subscriptionId = nextId2();
				const unsubscribe = () => {
					if (!listeners.delete(subscriptionId) || isDisposed()) return;
					post({
						...envelope2,
						type: "knowledge-unsubscribe",
						id: nextId2(),
						payload: { subscriptionId },
					});
				};
				listeners.set(subscriptionId, (snapshot) => {
					if (
						snapshot?.kind === "knowledge" &&
						snapshot.projectId === projectId2 &&
						validSnapshot(snapshot)
					)
						listener(snapshot);
				});
				try {
					await send({
						...envelope2,
						type: "knowledge-subscribe",
						id: nextId2(),
						payload: { subscriptionId, projectId: projectId2 },
					});
				} catch (error) {
					unsubscribe();
					throw error;
				}
				return unsubscribe;
			},
			readKnowledgePlan: async (projectId2, planId) => {
				requireIdentity(projectId2, GUEST_KNOWLEDGE_ID_MAX);
				requireIdentity(planId, GUEST_KNOWLEDGE_ID_MAX);
				const result = await send({
					...envelope2,
					type: "knowledge-read-plan",
					id: nextId2(),
					payload: { projectId: projectId2, planId },
				});
				if (
					!result ||
					!("id" in result) ||
					result.id !== planId ||
					!("title" in result) ||
					String(result.title) !== result.title ||
					!("body" in result) ||
					String(result.body) !== result.body
				) {
					throw new HostRequestError("HOST_REJECTED", "Host did not return a project plan.");
				}
				return { id: result.id, title: result.title, body: result.body };
			},
			openKnowledgePlan: async (projectId2, planId) => {
				requireIdentity(projectId2, GUEST_KNOWLEDGE_ID_MAX);
				requireIdentity(planId, GUEST_KNOWLEDGE_ID_MAX);
				await send({
					...envelope2,
					type: "knowledge-open-plan",
					id: nextId2(),
					payload: { projectId: projectId2, planId },
				});
			},
		};
		return {
			calls,
			push: ({ payload }) => {
				const listener = listeners.get(payload.subscriptionId);
				if (listener) emit([listener], payload.snapshot);
			},
			dispose: () => {
				for (const subscriptionId of listeners.keys()) {
					post({
						...envelope2,
						type: "knowledge-unsubscribe",
						id: nextId2(),
						payload: { subscriptionId },
					});
				}
				listeners.clear();
			},
		};
	};

	// node_modules/.pnpm/@openchamber+sdk@2.12.0/node_modules/@openchamber/sdk/dist/workflows-client.js
	var envelope3 = { channel: OPENCHAMBER_SDK_CHANNEL, v: OPENCHAMBER_SDK_API_VERSION };
	var snapshotFor = (value, sessionId) =>
		Boolean(
			value &&
			"kind" in value &&
			value.kind === "workflow-runs" &&
			value.sessionId === sessionId &&
			Array.isArray(value.runs) &&
			Number.isSafeInteger(value.runsTotal) &&
			value.runsTotal >= 0 &&
			(value.complete === true || value.complete === false) &&
			["loading", "ready", "error", "unavailable"].includes(value.state)
		);
	var guestWorkflowsCalls = ({ send, post, nextId: nextId2, isDisposed, emit }) => {
		const listeners = /* @__PURE__ */ new Map();
		const postUnsubscribe = (subscriptionId) =>
			post({
				...envelope3,
				type: "workflow-runs-unsubscribe",
				id: nextId2(),
				payload: { subscriptionId },
			});
		const calls = {
			listWorkflowRuns: async (sessionId, options) => {
				requireIdentity(sessionId, GUEST_WORKFLOW_ID_MAX);
				const { runsOffset } = options ?? {};
				if (runsOffset !== void 0 && (!Number.isSafeInteger(runsOffset) || runsOffset < 0)) {
					throw new HostRequestError(
						"HOST_REJECTED",
						"Workflow run offset must be a non-negative safe integer."
					);
				}
				const result = await send({
					...envelope3,
					type: "workflow-runs-list",
					id: nextId2(),
					payload: { sessionId, runsOffset },
				});
				if (!snapshotFor(result, sessionId)) {
					throw new HostRequestError(
						"HOST_REJECTED",
						"Host did not return workflow runs for that session."
					);
				}
				return result;
			},
			onWorkflowRuns: async (sessionId, listener) => {
				requireIdentity(sessionId, GUEST_WORKFLOW_ID_MAX);
				const subscriptionId = nextId2();
				const unsubscribe = () => {
					if (listeners.delete(subscriptionId) && !isDisposed()) postUnsubscribe(subscriptionId);
				};
				listeners.set(subscriptionId, { sessionId, listener });
				try {
					await send({
						...envelope3,
						type: "workflow-runs-subscribe",
						id: nextId2(),
						payload: { subscriptionId, sessionId },
					});
				} catch (error) {
					unsubscribe();
					throw error;
				}
				return unsubscribe;
			},
			openWorkflowRun: async (sessionId, runId) => {
				requireIdentity(sessionId, GUEST_WORKFLOW_ID_MAX);
				requireIdentity(runId, GUEST_WORKFLOW_ID_MAX);
				await send({
					...envelope3,
					type: "workflow-run-open",
					id: nextId2(),
					payload: { sessionId, runId },
				});
			},
		};
		return {
			calls,
			push: ({ payload }) => {
				const entry = listeners.get(payload.subscriptionId);
				if (!entry || !snapshotFor(payload.snapshot, entry.sessionId)) return;
				if (payload.terminal === true) listeners.delete(payload.subscriptionId);
				emit([entry.listener], payload.snapshot);
			},
			dispose: () => {
				for (const subscriptionId of listeners.keys()) postUnsubscribe(subscriptionId);
				listeners.clear();
			},
		};
	};

	// node_modules/.pnpm/@openchamber+sdk@2.12.0/node_modules/@openchamber/sdk/dist/host-read-client.js
	var guestReadCalls = (transport) => {
		const knowledge = guestKnowledgeCalls(transport);
		const workflows = guestWorkflowsCalls(transport);
		return {
			calls: { ...knowledge.calls, ...workflows.calls },
			push: (message) => {
				if (message.type === "knowledge") knowledge.push(message);
				else workflows.push(message);
			},
			dispose: () => {
				knowledge.dispose();
				workflows.dispose();
			},
		};
	};

	// node_modules/.pnpm/@openchamber+sdk@2.12.0/node_modules/@openchamber/sdk/dist/tracker-provider-items.js
	var TRACKER_PROVIDER_LIST_MAX = 100;
	var TRACKER_PROVIDER_FIELDS_MAX = 20;
	var TRACKER_PROVIDER_FIELD_LABEL_MAX = 128;
	var TRACKER_PROVIDER_FIELD_VALUE_MAX = 1024;

	// node_modules/.pnpm/@openchamber+sdk@2.12.0/node_modules/@openchamber/sdk/dist/tracker-reads.js
	var isPeopleFilter = (value) => value === "any" || value === "me" || value === "created";
	var isPriorityFilter = (value) =>
		value === "all" ||
		value === "none" ||
		value === "urgent" ||
		value === "high" ||
		value === "medium" ||
		value === "low";
	var readTrackerText = (value, maximum, label) => {
		const text = value.trim();
		if (!text || text.length > maximum) {
			throw new HostRequestError(
				"HOST_REJECTED",
				`${label} must contain 1 to ${maximum} characters.`
			);
		}
		return text;
	};
	var readOptionalText = (value, maximum, label) =>
		value === void 0 ? void 0 : readTrackerText(value, maximum, label);
	var clampListOptions = (options) => {
		const clamped = {};
		const query2 = readOptionalText(options.query, GUEST_TRACKER_QUERY_MAX, "Query");
		if (query2 !== void 0) clamped.query = query2;
		const cursor = readOptionalText(options.cursor, GUEST_TRACKER_CURSOR_MAX, "Cursor");
		if (cursor !== void 0) clamped.cursor = cursor;
		const state = readOptionalText(options.state, GUEST_TRACKER_STATE_MAX, "State filter");
		if (state !== void 0) clamped.state = state;
		if (options.people !== void 0) {
			if (!isPeopleFilter(options.people))
				throw new HostRequestError(
					"HOST_REJECTED",
					`Unknown people filter: ${String(options.people)}`
				);
			clamped.people = options.people;
		}
		if (options.priority !== void 0) {
			if (!isPriorityFilter(options.priority))
				throw new HostRequestError(
					"HOST_REJECTED",
					`Unknown priority filter: ${String(options.priority)}`
				);
			clamped.priority = options.priority;
		}
		if (options.containerId === null) clamped.containerId = null;
		else if (options.containerId !== void 0)
			clamped.containerId = readTrackerText(
				options.containerId,
				GUEST_TRACKER_ID_MAX,
				"Container id"
			);
		return clamped;
	};
	var isTrackerCategory = (value) =>
		value === "triage" ||
		value === "backlog" ||
		value === "todo" ||
		value === "in-progress" ||
		value === "done" ||
		value === "canceled";
	var isTrackerPriority = (value) =>
		value === "none" ||
		value === "urgent" ||
		value === "high" ||
		value === "medium" ||
		value === "low";
	var isTrackerContainerKind = (value) =>
		value === "project" || value === "board" || value === "sprint";
	var isText = (value, maximum) =>
		String(value) === value && value.length >= 1 && value.length <= maximum;
	var isBoundedText2 = (value, maximum) => String(value) === value && value.length <= maximum;
	var isNullableText = (value, maximum) =>
		value === null || value === void 0 || isBoundedText2(value, maximum);
	var isUrl = (value) => isText(value, 2048) && /^https?:\/\//i.test(value) && URL.canParse(value);
	var isTrackerPerson = (person) =>
		Object(person) === person &&
		!Array.isArray(person) &&
		isNullableText(person.name, 256) &&
		isNullableText(person.avatarUrl, 2048);
	var isTrackerState = (state) =>
		Object(state) === state &&
		!Array.isArray(state) &&
		(state.id === null || isText(state.id, 1024)) &&
		isBoundedText2(state.name, 256) &&
		(state.category === null || isTrackerCategory(state.category));
	var isTrackerLabel = (label) =>
		Object(label) === label &&
		!Array.isArray(label) &&
		isText(label.id, 1024) &&
		isText(label.name, 256) &&
		isNullableText(label.color, 32);
	var isTrackerField = (field2) =>
		Object(field2) === field2 &&
		!Array.isArray(field2) &&
		isText(field2.id, 1024) &&
		isText(field2.label, TRACKER_PROVIDER_FIELD_LABEL_MAX) &&
		isBoundedText2(field2.value, TRACKER_PROVIDER_FIELD_VALUE_MAX);
	var isTrackerProgress = (progress) =>
		Object(progress) === progress &&
		!Array.isArray(progress) &&
		Number.isInteger(progress.total) &&
		progress.total >= 0 &&
		Number.isInteger(progress.done) &&
		progress.done >= 0 &&
		(progress.more === true || progress.more === false);
	var isTrackerContainerParent = (parent) =>
		Object(parent) === parent &&
		!Array.isArray(parent) &&
		isText(parent.id, 1024) &&
		isNullableText(parent.key, 64) &&
		isText(parent.name, 256);
	var isTrackerContainer = (container) =>
		Object(container) === container &&
		!Array.isArray(container) &&
		isText(container.id, 1024) &&
		isNullableText(container.key, 64) &&
		isText(container.name, 256) &&
		(container.kind === void 0 || isTrackerContainerKind(container.kind)) &&
		(container.parent === void 0 ||
			container.parent === null ||
			isTrackerContainerParent(container.parent));
	var isTrackerItemSummary = (item) =>
		Object(item) === item &&
		!Array.isArray(item) &&
		isText(item.provider, 256) &&
		isText(item.id, 1024) &&
		isText(item.identifier, 128) &&
		isBoundedText2(item.title, 4096) &&
		isUrl(item.url) &&
		(item.state === null || isTrackerState(item.state)) &&
		(item.priority === void 0 || item.priority === null || isTrackerPriority(item.priority)) &&
		(item.labels === void 0 ||
			(Array.isArray(item.labels) &&
				item.labels.length <= TRACKER_PROVIDER_LIST_MAX &&
				item.labels.every(isTrackerLabel))) &&
		(item.fields === void 0 ||
			(Array.isArray(item.fields) &&
				item.fields.length <= TRACKER_PROVIDER_FIELDS_MAX &&
				item.fields.every(isTrackerField))) &&
		(item.assignee === void 0 || item.assignee === null || isTrackerPerson(item.assignee)) &&
		(item.container === void 0 || item.container === null || isTrackerContainer(item.container)) &&
		(item.progress === void 0 || item.progress === null || isTrackerProgress(item.progress)) &&
		isNullableText(item.updatedAt, 64) &&
		(item.parent === void 0 || item.parent === null || isTrackerItemSummary(item.parent));
	var isTrackerComment = (comment) =>
		Object(comment) === comment &&
		!Array.isArray(comment) &&
		isText(comment.id, 1024) &&
		isBoundedText2(comment.body, 65536) &&
		isNullableText(comment.createdAt, 64) &&
		(comment.author === null || isTrackerPerson(comment.author));
	var isTrackerItem = (item) =>
		isTrackerItemSummary(item) &&
		isNullableText(item.description, 262144) &&
		(item.comments === void 0 ||
			(Array.isArray(item.comments) &&
				item.comments.length <= TRACKER_PROVIDER_LIST_MAX &&
				item.comments.every(isTrackerComment))) &&
		(item.children === void 0 ||
			(Array.isArray(item.children) &&
				item.children.length <= TRACKER_PROVIDER_LIST_MAX &&
				item.children.every(isTrackerItemSummary))) &&
		(item.childrenMore === void 0 || item.childrenMore === true || item.childrenMore === false);
	var isTrackerListResult = (result) => {
		if (Object(result) !== result || Array.isArray(result)) return false;
		if (result.connected === false) return true;
		return (
			result.connected === true &&
			Array.isArray(result.items) &&
			result.items.length <= TRACKER_PROVIDER_LIST_MAX &&
			result.items.every(isTrackerItemSummary) &&
			isNullableText(result.cursor, GUEST_TRACKER_CURSOR_MAX) &&
			(result.hasMore === true || result.hasMore === false)
		);
	};
	var isTrackerItemResult = (result) => {
		if (Object(result) !== result || Array.isArray(result)) return false;
		if (result.connected === false) return true;
		return result.connected === true && (result.item === null || isTrackerItem(result.item));
	};
	var isTrackerFilterOptions = (result) =>
		Object(result) === result &&
		!Array.isArray(result) &&
		isText(result.name, 256) &&
		Array.isArray(result.stateFilters) &&
		result.stateFilters.length <= GUEST_TRACKER_STATE_MAX &&
		result.stateFilters.every((state) => isText(state, GUEST_TRACKER_STATE_MAX)) &&
		(result.people === true || result.people === false) &&
		(result.priority === true || result.priority === false);
	var isGuestTrackerResult = (value, op) => {
		if (!value || !("op" in value) || !("result" in value) || (op !== void 0 && value.op !== op))
			return false;
		if (value.op === "list") return isTrackerListResult(value.result);
		if (value.op === "get") return isTrackerItemResult(value.result);
		if (value.op === "filters") return isTrackerFilterOptions(value.result);
		return false;
	};
	var createGuestTrackerReadClient = ({ envelope: envelope4, nextId: nextId2, send }) => {
		const call = async (payload) => {
			const answer = await send({ ...envelope4, type: "tracker", id: nextId2(), payload });
			if (!isGuestTrackerResult(answer, payload.op)) {
				throw new HostRequestError("HOST_REJECTED", "Host did not return tracker data.");
			}
			return answer;
		};
		return {
			list: async (options = {}) => {
				const answer = await call({ op: "list", options: clampListOptions(options) });
				if (answer.op !== "list")
					throw new HostRequestError("HOST_REJECTED", "Host did not return tracker items.");
				return answer.result;
			},
			get: async (id) => {
				const answer = await call({
					op: "get",
					id: readTrackerText(id, GUEST_TRACKER_ID_MAX, "Item id"),
				});
				if (answer.op !== "get")
					throw new HostRequestError("HOST_REJECTED", "Host did not return the tracker item.");
				return answer.result;
			},
			filters: async () => {
				const answer = await call({ op: "filters" });
				if (answer.op !== "filters")
					throw new HostRequestError("HOST_REJECTED", "Host did not return tracker filters.");
				return answer.result;
			},
		};
	};

	// node_modules/.pnpm/@openchamber+sdk@2.12.0/node_modules/@openchamber/sdk/dist/host.js
	var isKeyEvent = (event) => "key" in event && "metaKey" in event && "ctrlKey" in event;
	var isSaveShortcut = (event) =>
		(event.metaKey || event.ctrlKey) &&
		!event.altKey &&
		!event.shiftKey &&
		event.key.toLowerCase() === "s";
	var rejectBadPath = () =>
		Promise.reject(
			new HostRequestError(
				"BAD_PATH",
				'Request path must start with "/" and stay on the declared origin.'
			)
		);
	var rejectBadFilePath = () =>
		Promise.reject(
			new HostRequestError(
				"BAD_PATH",
				`File path must be 1 to ${GUEST_FILE_PATH_MAX} characters without NUL or backslash.`
			)
		);
	var deviceStorageScope = (options) => {
		if (options === void 0) return void 0;
		if (
			Object(options) !== options ||
			Array.isArray(options) ||
			(options.scope !== void 0 && options.scope !== "instance" && options.scope !== "device")
		) {
			throw new HostRequestError("HOST_REJECTED", 'Storage scope must be "instance" or "device".');
		}
		return options.scope === "device" ? "device" : void 0;
	};
	var nextId = (n) => {
		n.value += 1;
		return `oc-${n.value}`;
	};
	var connectHost = (options = {}) => {
		const target = options.target ?? ("window" in globalThis ? window : null);
		if (!target) {
			throw new HostRequestError(
				"HOST_UNAVAILABLE",
				"No window. connectHost runs in a browser frame."
			);
		}
		const acceptSource = options.acceptSource ?? ((source) => source === target.parent);
		const requestTimeoutMs = options.requestTimeoutMs ?? GUEST_REQUEST_TIMEOUT_MS;
		const trackerTimeoutMs = options.trackerTimeoutMs ?? GUEST_TRACKER_TIMEOUT_MS;
		const readyListeners = /* @__PURE__ */ new Set();
		const directoryListeners = /* @__PURE__ */ new Set();
		const sessionListeners = /* @__PURE__ */ new Set();
		const lifecycleListeners = /* @__PURE__ */ new Set();
		const connectionListeners = /* @__PURE__ */ new Set();
		const settingsListeners = /* @__PURE__ */ new Set();
		const itemListeners = /* @__PURE__ */ new Set();
		const blockListeners = /* @__PURE__ */ new Set();
		const serviceEventListeners = /* @__PURE__ */ new Set();
		const statusControlListeners = /* @__PURE__ */ new Set();
		const popoverClosedListeners = /* @__PURE__ */ new Set();
		const lateGenerateListeners = /* @__PURE__ */ new Set();
		const unclaimedLateGenerate = [];
		let resolveHandler = null;
		let actionHandler = null;
		const fileOpenListeners = /* @__PURE__ */ new Set();
		const fileSavedListeners = /* @__PURE__ */ new Set();
		let fileSnapshotHandler = null;
		let lastFile = null;
		let saveShortcutInstalled = false;
		const pending = /* @__PURE__ */ new Map();
		const workspaceListeners = /* @__PURE__ */ new Map();
		const shellsListeners = /* @__PURE__ */ new Map();
		let disposed = false;
		const ids = { value: 0 };
		let lastReady = null;
		let lastLifecycle = null;
		let popoverPointerActive = false;
		let popoverFocusActive = false;
		let popoverActivityReported = null;
		const lifecycleFromSession = (session) => {
			if (!session) return null;
			return {
				sessionId: session.id,
				phase: session.busy ? "started" : "completed",
			};
		};
		const post = (message) => {
			target.parent.postMessage(message, "*");
		};
		const listenForLateGenerate = () => {
			if (
				disposed ||
				target.parent === target ||
				lateGenerateListeners.size === 0 ||
				lastReady?.features?.lateGenerateResults !== true
			)
				return;
			post({
				channel: OPENCHAMBER_SDK_CHANNEL,
				v: OPENCHAMBER_SDK_API_VERSION,
				type: "generate-late-listen",
			});
		};
		const emit = (listeners, value) => {
			for (const listener of listeners) {
				try {
					listener(value);
				} catch (error) {
					console.error(error);
				}
			}
		};
		const onMessage = (event) => {
			if (!(event instanceof MessageEvent)) return;
			if (!acceptSource(event.source)) return;
			const message = readHostMessage(event.data);
			if (!message) return;
			if (message.type === "workspace") {
				const listener = workspaceListeners.get(message.payload.subscriptionId);
				if (listener) emit([listener], message.payload.snapshot);
				return;
			}
			if (message.type === "shells") {
				const listener = shellsListeners.get(message.payload.subscriptionId);
				if (listener) emit([listener], message.payload.snapshot);
				return;
			}
			if (message.type === "knowledge" || message.type === "workflow-runs")
				return readers.push(message);
			if (message.type === "opencode-plugin-options") return opencodePluginOptions.push(message);
			if (message.type === "microphone-audio" || message.type === "microphone-ended") {
				microphone.handleMessage(message);
				return;
			}
			if (message.type === "ready") {
				lastReady = message.payload;
				lastLifecycle = lifecycleFromSession(message.payload.session);
				pageDirty.onReady(message.payload.features?.pageDirtyGuard === true);
				emit(readyListeners, message.payload);
				emit(directoryListeners, message.payload.directory);
				emit(sessionListeners, message.payload.session);
				if (lastLifecycle) {
					emit(lifecycleListeners, lastLifecycle);
				}
				emit(connectionListeners, message.payload.connection);
				emit(settingsListeners, message.payload.settings);
				emit(itemListeners, message.payload.item);
				if (message.payload.block) emit(blockListeners, message.payload.block);
				listenForLateGenerate();
				return;
			}
			if (message.type === "service-event") {
				emit(serviceEventListeners, message.payload);
				return;
			}
			if (message.type === "generate-late") {
				if (lateGenerateListeners.size === 0) unclaimedLateGenerate.push(message.payload);
				else emit(lateGenerateListeners, message.payload);
				return;
			}
			if (message.type === "directory") {
				if (lastReady) {
					lastReady = { ...lastReady, directory: message.payload.directory };
				}
				emit(directoryListeners, message.payload.directory);
				return;
			}
			if (message.type === "session") {
				if (lastReady) {
					lastReady = { ...lastReady, session: message.payload.session };
				}
				if (!message.payload.session) {
					lastLifecycle = null;
				} else if (lastLifecycle?.sessionId !== message.payload.session.id) {
					lastLifecycle = lifecycleFromSession(message.payload.session);
				}
				emit(sessionListeners, message.payload.session);
				return;
			}
			if (message.type === "session-lifecycle") {
				lastLifecycle = message.payload;
				emit(lifecycleListeners, message.payload);
				return;
			}
			if (message.type === "connection") {
				if (lastReady) {
					lastReady = { ...lastReady, connection: message.payload.connection };
				}
				emit(connectionListeners, message.payload.connection);
				return;
			}
			if (message.type === "settings") {
				if (lastReady) {
					lastReady = { ...lastReady, settings: message.payload.settings };
				}
				emit(settingsListeners, message.payload.settings);
				return;
			}
			if (message.type === "item") {
				if (lastReady) {
					lastReady = { ...lastReady, item: message.payload.item };
				}
				emit(itemListeners, message.payload.item);
				const receipt = event.ports[0];
				receipt?.postMessage(null);
				receipt?.close();
				return;
			}
			if (message.type === "status-control-event") {
				emit(statusControlListeners, message.payload);
				return;
			}
			if (message.type === "popover-closed") {
				emit(popoverClosedListeners, message.payload);
				return;
			}
			if (message.type === "action") {
				const answer = (payload) => {
					if (!disposed)
						post({
							channel: OPENCHAMBER_SDK_CHANNEL,
							v: OPENCHAMBER_SDK_API_VERSION,
							type: "action-result",
							id: message.id,
							payload,
						});
				};
				const handler = actionHandler;
				if (!handler) {
					answer({ ok: false, error: "This extension does not handle background actions." });
					return;
				}
				Promise.resolve()
					.then(() => handler(message.payload))
					.then(
						() => answer({ ok: true }),
						(error) => {
							const text = (error instanceof Error ? error.message : String(error)).trim();
							answer({
								ok: false,
								error: (text || "Action failed.").slice(0, GUEST_RESOLVE_ERROR_MAX),
							});
						}
					);
				return;
			}
			if (message.type === "file-open") {
				const next = message.payload;
				if (lastFile && sameFileEditorDocument(lastFile, next)) return;
				lastFile = next;
				emit(fileOpenListeners, message.payload);
				return;
			}
			if (message.type === "file-saved") {
				emit(fileSavedListeners, message.payload.version);
				return;
			}
			if (message.type === "file-snapshot") {
				const answer = (payload) => {
					if (!disposed)
						post({
							channel: OPENCHAMBER_SDK_CHANNEL,
							v: OPENCHAMBER_SDK_API_VERSION,
							type: "file-snapshot-result",
							id: message.id,
							payload,
						});
				};
				const fail = (text) =>
					answer({
						error: (text.trim() || "Could not read the edited file.").slice(
							0,
							GUEST_RESOLVE_ERROR_MAX
						),
					});
				const handler = fileSnapshotHandler;
				if (!handler) {
					fail("This extension does not edit files.");
					return;
				}
				Promise.resolve()
					.then(() => handler(message.payload.purpose))
					.then(
						(snapshot) => {
							if (fileEditorPayloadSize(snapshot) > GUEST_FILE_EDITOR_CONTENT_MAX) {
								fail(
									`The file is over ${GUEST_FILE_EDITOR_CONTENT_MAX} ${"bytes" in snapshot ? "bytes" : "characters"}.`
								);
								return;
							}
							if (snapshot.version.length > GUEST_FILE_EDITOR_VERSION_MAX) {
								fail(`The snapshot version is over ${GUEST_FILE_EDITOR_VERSION_MAX} characters.`);
								return;
							}
							answer({
								snapshot:
									"bytes" in snapshot
										? { bytes: snapshot.bytes, version: snapshot.version }
										: { content: snapshot.content, version: snapshot.version },
							});
						},
						(error) => fail(error instanceof Error ? error.message : String(error))
					);
				return;
			}
			if (message.type === "resolve") {
				const answer = (payload) => {
					post({
						channel: OPENCHAMBER_SDK_CHANNEL,
						v: OPENCHAMBER_SDK_API_VERSION,
						type: "resolve-result",
						id: message.id,
						payload,
					});
				};
				const handler = resolveHandler;
				if (!handler) {
					answer({ error: "This extension does not resolve commands." });
					return;
				}
				Promise.resolve()
					.then(() => handler(message.payload))
					.then(
						(item) => answer({ item: item ? clampAttachRequest(item) : null }),
						(error) => {
							const text = (error instanceof Error ? error.message : String(error)).trim();
							answer({ error: (text || "Command failed.").slice(0, GUEST_RESOLVE_ERROR_MAX) });
						}
					);
				return;
			}
			const waiter = pending.get(message.id);
			if (!waiter) return;
			clearTimeout(waiter.timer);
			pending.delete(message.id);
			if (message.ok) {
				waiter.resolve(message.payload);
				return;
			}
			waiter.reject(new HostRequestError(message.code, message.error));
		};
		const send = (message, timeoutMs = requestTimeoutMs) => {
			if (disposed || target.parent === target) {
				return Promise.reject(
					new HostRequestError("HOST_UNAVAILABLE", "No host frame. This page is not in an iframe.")
				);
			}
			return new Promise((resolve, reject) => {
				const timer = setTimeout(() => {
					pending.delete(message.id);
					reject(new HostRequestError("HOST_TIMEOUT", "Host did not answer in time."));
				}, timeoutMs);
				pending.set(message.id, { resolve, reject, timer });
				post(message);
			});
		};
		const request = (message) => send(message).then(() => void 0);
		const envelope4 = { channel: OPENCHAMBER_SDK_CHANNEL, v: OPENCHAMBER_SDK_API_VERSION };
		const notify = (message) => {
			if (!disposed && target.parent !== target) post(message);
		};
		const pageDirty = createPageDirtyClient({
			envelope: envelope4,
			canPost: () => !disposed && target.parent !== target,
			hasReady: () => lastReady !== null,
			isSupported: () => lastReady?.features?.pageDirtyGuard === true,
			post: notify,
		});
		const requestFileSave = () => notify({ ...envelope4, type: "file-save" });
		const microphone = createGuestMicrophoneHost({
			isEnabled: () => lastReady?.features?.microphone === true,
			envelope: envelope4,
			nextId: () => nextId(ids),
			send,
			postClose: () => {
				if (!disposed && target.parent !== target)
					post({ ...envelope4, type: "microphone-close", id: nextId(ids) });
			},
		});
		const onSaveShortcut = (event) => {
			if (!isKeyEvent(event) || !isSaveShortcut(event)) return;
			event.preventDefault();
			requestFileSave();
		};
		const onPopoverEscape = guestPopoverEscapeHandler(
			() => lastReady,
			(id) => {
				void closePopover(id, "escape").catch(() => void 0);
			}
		);
		const reportPopoverActivity = () => {
			const popover = lastReady?.surface === "popover" ? lastReady.popover : void 0;
			if (!popover) return;
			const active2 = popoverPointerActive || popoverFocusActive;
			if (popoverActivityReported === active2) return;
			popoverActivityReported = active2;
			void setPopoverAnchorActive(popover.id, active2).catch(() => void 0);
		};
		const onPopoverPointerOver = () => {
			if (lastReady?.surface !== "popover" || popoverPointerActive) return;
			popoverPointerActive = true;
			reportPopoverActivity();
		};
		const onPopoverPointerOut = (event) => {
			if (lastReady?.surface !== "popover" || event.relatedTarget !== null || !popoverPointerActive)
				return;
			popoverPointerActive = false;
			reportPopoverActivity();
		};
		const onPopoverFocus = () => {
			if (lastReady?.surface !== "popover" || popoverFocusActive) return;
			popoverFocusActive = true;
			reportPopoverActivity();
		};
		const onPopoverBlur = () => {
			if (lastReady?.surface !== "popover" || !popoverFocusActive) return;
			popoverFocusActive = false;
			reportPopoverActivity();
		};
		const subscribeWorkspace2 = async (query2, listener) => {
			if (query2.kind !== "projects") requireIdentity(query2.projectId);
			const subscriptionId = nextId(ids);
			workspaceListeners.set(subscriptionId, listener);
			try {
				await request({
					...envelope4,
					type: "workspace-subscribe",
					id: nextId(ids),
					payload: { subscriptionId, query: query2 },
				});
			} catch (error) {
				workspaceListeners.delete(subscriptionId);
				if (!disposed)
					post({
						...envelope4,
						type: "workspace-unsubscribe",
						id: nextId(ids),
						payload: { subscriptionId },
					});
				throw error;
			}
			return () => {
				if (!workspaceListeners.delete(subscriptionId) || disposed) return;
				post({
					...envelope4,
					type: "workspace-unsubscribe",
					id: nextId(ids),
					payload: { subscriptionId },
				});
			};
		};
		const subscribeShells = async (scope2, listener) => {
			if (scope2.kind === "session") requireIdentity(scope2.sessionId);
			if (scope2.kind === "project") requireIdentity(scope2.projectId);
			const subscriptionId = nextId(ids);
			shellsListeners.set(subscriptionId, listener);
			try {
				await request({
					...envelope4,
					type: "shells-subscribe",
					id: nextId(ids),
					payload: { subscriptionId, scope: scope2 },
				});
			} catch (error) {
				shellsListeners.delete(subscriptionId);
				if (!disposed)
					post({
						...envelope4,
						type: "shells-unsubscribe",
						id: nextId(ids),
						payload: { subscriptionId },
					});
				throw error;
			}
			return () => {
				if (!shellsListeners.delete(subscriptionId) || disposed) return;
				post({
					...envelope4,
					type: "shells-unsubscribe",
					id: nextId(ids),
					payload: { subscriptionId },
				});
			};
		};
		const storage = async (payload) => {
			if (
				"key" in payload &&
				(payload.key.length === 0 || payload.key.length > GUEST_STORAGE_KEY_MAX)
			) {
				throw new HostRequestError(
					"HOST_REJECTED",
					"Storage key must contain 1 to 128 characters."
				);
			}
			if (payload.op === "set" && !isJsonValue(payload.value)) {
				throw new HostRequestError("HOST_REJECTED", "Storage values must be JSON.");
			}
			if (
				payload.op === "set" &&
				new TextEncoder().encode(JSON.stringify(payload.value)).length > GUEST_STORAGE_VALUE_BYTES
			) {
				throw new HostRequestError("HOST_REJECTED", "Storage value exceeds 64 KiB.");
			}
			if (payload.scope === "device" && lastReady?.features?.deviceStorage !== true) {
				throw new HostRequestError("UNSUPPORTED", "This host does not support device storage.");
			}
			const result = await send({ ...envelope4, type: "storage", id: nextId(ids), payload });
			if (!result || !("storage" in result) || result.op !== payload.op)
				throw new HostRequestError("HOST_REJECTED", "Host did not return storage data.");
			return result;
		};
		const closePopover = (id, reason) =>
			lastReady?.features?.popovers !== true &&
			!(lastReady?.surface === "popover" && lastReady.popover?.id === id) &&
			guestPopoverBlockName(lastReady) !== id
				? Promise.reject(
						new HostRequestError("UNSUPPORTED", "This host does not support popovers.")
					)
				: request({
						...envelope4,
						type: "popover-close",
						id: nextId(ids),
						payload: reason ? { id, reason } : { id },
					});
		const setPopoverAnchorActive = (id, active2) =>
			lastReady?.features?.popovers !== true &&
			!(lastReady?.surface === "popover" && lastReady.popover?.id === id)
				? Promise.reject(
						new HostRequestError("UNSUPPORTED", "This host does not support popovers.")
					)
				: request({
						...envelope4,
						type: "popover-anchor",
						id: nextId(ids),
						payload: { id, active: active2 },
					});
		const readers = guestReadCalls({
			send,
			post,
			emit,
			nextId: () => nextId(ids),
			isDisposed: () => disposed,
		});
		const opencodePluginOptions = guestOpenCodePluginOptionsCalls({
			send,
			emit,
			nextId: () => nextId(ids),
			refuse: (code, message) => Promise.reject(new HostRequestError(code, message)),
			hostSupportsOptions: () => lastReady?.features?.opencodePluginOptions === true,
		});
		target.addEventListener("message", onMessage);
		post({ ...envelope4, type: "hello" });
		target.addEventListener("keydown", onPopoverEscape, true);
		target.addEventListener("pointerover", onPopoverPointerOver);
		target.addEventListener("pointermove", onPopoverPointerOver);
		target.addEventListener("pointerout", onPopoverPointerOut);
		target.addEventListener("focus", onPopoverFocus);
		target.addEventListener("blur", onPopoverBlur);
		return {
			onAction: (handler) => {
				actionHandler = handler;
				return () => {
					if (actionHandler === handler) actionHandler = null;
				};
			},
			...guestWorkspaceCalls(
				send,
				() => nextId(ids),
				requireIdentity,
				(message) => Promise.reject(new HostRequestError("HOST_REJECTED", message))
			),
			onProjects: (listener) =>
				subscribeWorkspace2({ kind: "projects" }, (snapshot) => {
					if (snapshot.kind === "projects") listener(snapshot);
				}),
			onWorktrees: (projectId2, listener) =>
				subscribeWorkspace2({ kind: "worktrees", projectId: projectId2 }, (snapshot) => {
					if (snapshot.kind === "worktrees") listener(snapshot);
				}),
			onSessions: (projectId2, listener) =>
				subscribeWorkspace2({ kind: "sessions", projectId: projectId2 }, (snapshot) => {
					if (snapshot.kind === "sessions") listener(snapshot);
				}),
			onRunningShells: (scope2, listener) => subscribeShells(scope2, listener),
			...readers.calls,
			readShellOutput: async (shellId, options2) => {
				requireIdentity(shellId, GUEST_SHELL_ID_MAX);
				const cursor = options2?.cursor;
				if (cursor !== void 0 && (!Number.isInteger(cursor) || cursor < 0)) {
					throw new HostRequestError(
						"HOST_REJECTED",
						"Shell output cursor must be a non-negative integer."
					);
				}
				const tailBytes = options2?.tailBytes;
				if (
					tailBytes !== void 0 &&
					(!Number.isInteger(tailBytes) || tailBytes < 1 || tailBytes > GUEST_SHELL_OUTPUT_TAIL_MAX)
				) {
					throw new HostRequestError(
						"HOST_REJECTED",
						`Shell output tailBytes must be an integer between 1 and ${GUEST_SHELL_OUTPUT_TAIL_MAX}.`
					);
				}
				const result = await send({
					...envelope4,
					type: "shell-output",
					id: nextId(ids),
					payload: { shellId, cursor, tailBytes },
				});
				const output = result;
				if (!output || typeof output.output !== "string" || !Number.isFinite(output.cursor)) {
					throw new HostRequestError("HOST_REJECTED", "Host did not return shell output.");
				}
				return output;
			},
			stopShell: async (shellId) => {
				requireIdentity(shellId, GUEST_SHELL_ID_MAX);
				const result = await send({
					...envelope4,
					type: "shell-stop",
					id: nextId(ids),
					payload: { shellId },
				});
				if (result?.stopped !== true)
					throw new HostRequestError("HOST_REJECTED", "Host did not stop the shell.");
				return { stopped: true };
			},
			openSession: async (sessionId, options2) => {
				requireIdentity(sessionId);
				await request({
					...envelope4,
					type: "open-session",
					id: nextId(ids),
					payload: { sessionId, messageId: options2?.messageId },
				});
			},
			storage: {
				get: async (key, options2) => {
					const scope2 = deviceStorageScope(options2);
					const payload = { op: "get", key };
					if (scope2) payload.scope = scope2;
					const result = await storage(payload);
					return result.op === "get" && result.found ? result.value : void 0;
				},
				set: async (key, value, options2) => {
					const scope2 = deviceStorageScope(options2);
					const payload = { op: "set", key, value };
					if (scope2) payload.scope = scope2;
					await storage(payload);
				},
				delete: async (key, options2) => {
					const scope2 = deviceStorageScope(options2);
					const payload = { op: "delete", key };
					if (scope2) payload.scope = scope2;
					await storage(payload);
				},
				keys: async (options2) => {
					const scope2 = deviceStorageScope(options2);
					const payload = { op: "keys" };
					if (scope2) payload.scope = scope2;
					const result = await storage(payload);
					if (result.op !== "keys")
						throw new HostRequestError("HOST_REJECTED", "Expected storage keys.");
					return result.keys;
				},
			},
			...guestReadyCalls(readyListeners, () => lastReady),
			onDirectory: (listener) => {
				directoryListeners.add(listener);
				if (lastReady) listener(lastReady.directory);
				return () => {
					directoryListeners.delete(listener);
				};
			},
			onSession: (listener) => {
				sessionListeners.add(listener);
				if (lastReady) listener(lastReady.session);
				return () => {
					sessionListeners.delete(listener);
				};
			},
			onSessionLifecycle: (listener) => {
				lifecycleListeners.add(listener);
				if (lastLifecycle) listener(lastLifecycle);
				return () => {
					lifecycleListeners.delete(listener);
				};
			},
			onConnection: (listener) => {
				connectionListeners.add(listener);
				if (lastReady) listener(lastReady.connection);
				return () => {
					connectionListeners.delete(listener);
				};
			},
			onSettings: (listener) => {
				settingsListeners.add(listener);
				if (lastReady) listener(lastReady.settings);
				return () => {
					settingsListeners.delete(listener);
				};
			},
			onItem: (listener) => {
				itemListeners.add(listener);
				if (lastReady) listener(lastReady.item);
				return () => {
					itemListeners.delete(listener);
				};
			},
			onBlock: (listener) => {
				blockListeners.add(listener);
				if (lastReady?.block) listener(lastReady.block);
				return () => {
					blockListeners.delete(listener);
				};
			},
			onServiceEvent: (listener) => {
				serviceEventListeners.add(listener);
				return () => {
					serviceEventListeners.delete(listener);
				};
			},
			onStatusControl: (listener) => {
				statusControlListeners.add(listener);
				return () => {
					statusControlListeners.delete(listener);
				};
			},
			onPopoverClosed: (listener) => {
				popoverClosedListeners.add(listener);
				return () => {
					popoverClosedListeners.delete(listener);
				};
			},
			setStatusControls: (controls) => {
				if (lastReady?.features?.statusControls !== true) {
					return Promise.reject(
						new HostRequestError("UNSUPPORTED", "This host does not support status controls.")
					);
				}
				if (!isGuestStatusControls(controls)) {
					return Promise.reject(
						new HostRequestError(
							"HOST_REJECTED",
							"Status controls must have unique bounded ids and valid selected options."
						)
					);
				}
				return request({
					...envelope4,
					type: "status-controls",
					id: nextId(ids),
					payload: { controls },
				});
			},
			openPopover: (payload) => {
				if (lastReady?.features?.popovers !== true) {
					return Promise.reject(
						new HostRequestError("UNSUPPORTED", "This host does not support popovers.")
					);
				}
				if (!isGuestPopoverRequest(payload)) {
					return Promise.reject(
						new HostRequestError(
							"HOST_REJECTED",
							"Popover requests need bounded geometry and JSON data."
						)
					);
				}
				return request({ ...envelope4, type: "popover-open", id: nextId(ids), payload });
			},
			closePopover,
			setPopoverAnchorActive,
			onResolve: (handler) => {
				resolveHandler = handler;
				return () => {
					if (resolveHandler === handler) resolveHandler = null;
				};
			},
			toast: (payload) => {
				const message = payload.message.trim();
				if (!message || message.length > GUEST_TOAST_MAX) {
					return Promise.reject(
						new HostRequestError(
							"HOST_REJECTED",
							`Toast message must contain 1 to ${GUEST_TOAST_MAX} characters.`
						)
					);
				}
				if (
					payload.copy &&
					payload.copy !== true &&
					(!payload.copy.text.length || payload.copy.text.length > GUEST_CLIPBOARD_TEXT_MAX)
				) {
					return Promise.reject(
						new HostRequestError(
							"HOST_REJECTED",
							`Toast copy text must contain 1 to ${GUEST_CLIPBOARD_TEXT_MAX} characters.`
						)
					);
				}
				return request({
					channel: OPENCHAMBER_SDK_CHANNEL,
					v: OPENCHAMBER_SDK_API_VERSION,
					type: "toast",
					id: nextId(ids),
					payload: { ...payload, message },
				});
			},
			openUrl: (url) =>
				request({
					channel: OPENCHAMBER_SDK_CHANNEL,
					v: OPENCHAMBER_SDK_API_VERSION,
					type: "open-url",
					id: nextId(ids),
					payload: { url },
				}),
			...guestNavigationCalls(
				request,
				() => nextId(ids),
				(message) => Promise.reject(new HostRequestError("HOST_REJECTED", message))
			),
			answerBlock: (text) =>
				request({
					channel: OPENCHAMBER_SDK_CHANNEL,
					v: OPENCHAMBER_SDK_API_VERSION,
					type: "block-answer",
					id: nextId(ids),
					payload: { text: text.trim().slice(0, GUEST_BLOCK_ANSWER_MAX) },
				}),
			writeClipboard: (text) =>
				request({
					channel: OPENCHAMBER_SDK_CHANNEL,
					v: OPENCHAMBER_SDK_API_VERSION,
					type: "clipboard-write",
					id: nextId(ids),
					payload: { text },
				}),
			compose: (payload) =>
				request({
					channel: OPENCHAMBER_SDK_CHANNEL,
					v: OPENCHAMBER_SDK_API_VERSION,
					type: "compose",
					id: nextId(ids),
					payload,
				}),
			attach: (payload) =>
				request({
					channel: OPENCHAMBER_SDK_CHANNEL,
					v: OPENCHAMBER_SDK_API_VERSION,
					type: "attach",
					id: nextId(ids),
					payload: clampAttachRequest(payload),
				}),
			startSession: async (payload) => {
				if (payload.projectId !== void 0) requireIdentity(payload.projectId);
				const worktree = payload.worktree;
				if (worktree && worktree !== true) {
					if (worktree.kind === "existing") requireIdentity(worktree.directory);
					else {
						if (worktree.name !== void 0) requireIdentity(worktree.name, 200);
						if (worktree.baseBranch !== void 0) requireIdentity(worktree.baseBranch, 200);
					}
				}
				const result = await send(
					{
						channel: OPENCHAMBER_SDK_CHANNEL,
						v: OPENCHAMBER_SDK_API_VERSION,
						type: "start-session",
						id: nextId(ids),
						payload: clampStartSessionRequest(payload),
					},
					options.requestTimeoutMs ?? 18e4
				);
				if (!isStartSessionResult(result)) {
					throw new HostRequestError("HOST_REJECTED", "Host did not return a session.");
				}
				return result;
			},
			prompt: (payload) =>
				send({
					channel: OPENCHAMBER_SDK_CHANNEL,
					v: OPENCHAMBER_SDK_API_VERSION,
					type: "prompt",
					id: nextId(ids),
					payload: clampPromptRequest(payload),
				}).then((result) => {
					if (!isPromptResult(result)) {
						throw new HostRequestError("HOST_REJECTED", "Host did not return a prompt result.");
					}
					return result;
				}),
			...guestSessionLinkCalls(
				request,
				() => nextId(ids),
				(code, message) => Promise.reject(new HostRequestError(code, message)),
				() => lastReady?.features?.sessionLinks === true
			),
			...guestModelPickerCalls(
				send,
				() => nextId(ids),
				(code, message) => Promise.reject(new HostRequestError(code, message)),
				() => lastReady?.features?.modelPicker === true
			),
			...guestNotifyCalls(
				send,
				() => nextId(ids),
				(code, message) => Promise.reject(new HostRequestError(code, message)),
				() => lastReady?.features?.notify === true
			),
			...guestStatusSummaryCalls(
				request,
				() => nextId(ids),
				(code, message) => Promise.reject(new HostRequestError(code, message)),
				() => (lastReady?.features?.statusSummary === true ? lastReady.statusScope : void 0)
			),
			...opencodePluginOptions.calls,
			close: () =>
				request({
					channel: OPENCHAMBER_SDK_CHANNEL,
					v: OPENCHAMBER_SDK_API_VERSION,
					type: "close",
					id: nextId(ids),
				}),
			oauthStart: () =>
				request({
					channel: OPENCHAMBER_SDK_CHANNEL,
					v: OPENCHAMBER_SDK_API_VERSION,
					type: "oauth-start",
					id: nextId(ids),
				}),
			oauthDisconnect: () =>
				request({
					channel: OPENCHAMBER_SDK_CHANNEL,
					v: OPENCHAMBER_SDK_API_VERSION,
					type: "oauth-disconnect",
					id: nextId(ids),
				}),
			request: (payload) =>
				(isGuestRequestPath(payload.path)
					? send({
							channel: OPENCHAMBER_SDK_CHANNEL,
							v: OPENCHAMBER_SDK_API_VERSION,
							type: "request",
							id: nextId(ids),
							payload,
						})
					: rejectBadPath()
				).then((result) => {
					if (!isGuestRequestResult(result)) {
						throw new HostRequestError("HOST_REJECTED", "Host request result was empty.");
					}
					return result;
				}),
			serviceRequest: guestServiceRequestCall(
				send,
				() => nextId(ids),
				(code, message) => Promise.reject(new HostRequestError(code, message)),
				rejectBadPath,
				() => lastReady?.features?.serviceBytes === true
			),
			serviceStatus: () =>
				send({
					channel: OPENCHAMBER_SDK_CHANNEL,
					v: OPENCHAMBER_SDK_API_VERSION,
					type: "service-status",
					id: nextId(ids),
				}).then((result) => {
					if (!isServiceStatusResult(result)) {
						throw new HostRequestError("HOST_REJECTED", "Host did not return service status.");
					}
					return result;
				}),
			tracker: createGuestTrackerReadClient({
				envelope: envelope4,
				nextId: () => nextId(ids),
				send: (message) => send(message, trackerTimeoutMs),
			}),
			readFile: (path) =>
				(isGuestFilePath(path)
					? send({
							channel: OPENCHAMBER_SDK_CHANNEL,
							v: OPENCHAMBER_SDK_API_VERSION,
							type: "file-read",
							id: nextId(ids),
							payload: { path },
						})
					: rejectBadFilePath()
				).then((result) => {
					if (!isFileReadResult(result)) {
						throw new HostRequestError("HOST_REJECTED", "Host did not return file content.");
					}
					return result;
				}),
			writeFile: (path, content) => {
				if (!isGuestFilePath(path)) {
					return rejectBadFilePath();
				}
				if (content.length > GUEST_FILE_CONTENT_MAX) {
					return Promise.reject(
						new HostRequestError(
							"FILE_TOO_LARGE",
							`Content is over ${GUEST_FILE_CONTENT_MAX} characters.`
						)
					);
				}
				return send({
					channel: OPENCHAMBER_SDK_CHANNEL,
					v: OPENCHAMBER_SDK_API_VERSION,
					type: "file-write",
					id: nextId(ids),
					payload: { path, content },
				}).then((result) => {
					if (!isFileWriteResult(result)) {
						throw new HostRequestError("HOST_REJECTED", "Host did not confirm the write.");
					}
					return result;
				});
			},
			listDir: (path) =>
				(isGuestFilePath(path)
					? send({
							channel: OPENCHAMBER_SDK_CHANNEL,
							v: OPENCHAMBER_SDK_API_VERSION,
							type: "file-list",
							id: nextId(ids),
							payload: { path },
						})
					: rejectBadFilePath()
				).then((result) => {
					if (!isFileListResult(result)) {
						throw new HostRequestError("HOST_REJECTED", "Host did not return directory entries.");
					}
					return result;
				}),
			stat: (path) =>
				(isGuestFilePath(path)
					? send({
							channel: OPENCHAMBER_SDK_CHANNEL,
							v: OPENCHAMBER_SDK_API_VERSION,
							type: "file-stat",
							id: nextId(ids),
							payload: { path },
						})
					: rejectBadFilePath()
				).then((result) => {
					if (!isFileStatResult(result)) {
						throw new HostRequestError("HOST_REJECTED", "Host did not return file status.");
					}
					return result;
				}),
			generate: (input) => {
				const prompt = input.prompt.trim();
				const system = input.system?.trim();
				if (prompt.length === 0 || prompt.length > GUEST_GENERATE_PROMPT_MAX) {
					return Promise.reject(
						new HostRequestError(
							"HOST_REJECTED",
							`Prompt must be 1 to ${GUEST_GENERATE_PROMPT_MAX} characters.`
						)
					);
				}
				if (
					system !== void 0 &&
					(system.length === 0 || system.length > GUEST_GENERATE_SYSTEM_MAX)
				) {
					return Promise.reject(
						new HostRequestError(
							"HOST_REJECTED",
							`System prompt must be 1 to ${GUEST_GENERATE_SYSTEM_MAX} characters.`
						)
					);
				}
				const maxOutputTokens =
					input.maxOutputTokens === void 0
						? void 0
						: Math.min(
								GUEST_GENERATE_OUTPUT_TOKENS_MAX,
								Math.max(1, Math.floor(input.maxOutputTokens))
							);
				if (maxOutputTokens !== void 0 && !Number.isFinite(maxOutputTokens)) {
					return Promise.reject(
						new HostRequestError("HOST_REJECTED", "maxOutputTokens must be a number.")
					);
				}
				const payload = { prompt };
				if (system !== void 0) payload.system = system;
				if (maxOutputTokens !== void 0) payload.maxOutputTokens = maxOutputTokens;
				return send(
					{
						channel: OPENCHAMBER_SDK_CHANNEL,
						v: OPENCHAMBER_SDK_API_VERSION,
						type: "generate",
						id: nextId(ids),
						payload,
					},
					options.requestTimeoutMs ?? GUEST_GENERATE_TIMEOUT_MS
				).then((result) => {
					if (!isGenerateResult(result)) {
						throw new HostRequestError("HOST_REJECTED", "Host did not return generated text.");
					}
					return result;
				});
			},
			onLateGenerateResult: (listener) => {
				lateGenerateListeners.add(listener);
				for (const result of unclaimedLateGenerate.splice(0)) emit([listener], result);
				listenForLateGenerate();
				return () => {
					lateGenerateListeners.delete(listener);
				};
			},
			openMicrophone: microphone.open,
			setBadge: (count) =>
				request({
					channel: OPENCHAMBER_SDK_CHANNEL,
					v: OPENCHAMBER_SDK_API_VERSION,
					type: "badge",
					id: nextId(ids),
					payload: { count: clampBadgeCount(count) },
				}),
			setHeight: (height) =>
				request({
					channel: OPENCHAMBER_SDK_CHANNEL,
					v: OPENCHAMBER_SDK_API_VERSION,
					type: "resize",
					id: nextId(ids),
					payload: { height: clampFrameHeight(height) },
				}),
			onFileOpen: (listener) => {
				fileOpenListeners.add(listener);
				if (!saveShortcutInstalled) {
					saveShortcutInstalled = true;
					target.addEventListener("keydown", onSaveShortcut, true);
				}
				if (lastFile) listener(lastFile);
				return () => {
					fileOpenListeners.delete(listener);
				};
			},
			onFileSnapshot: (handler) => {
				fileSnapshotHandler = handler;
				return () => {
					if (fileSnapshotHandler === handler) fileSnapshotHandler = null;
				};
			},
			onFileSaved: (listener) => {
				fileSavedListeners.add(listener);
				return () => {
					fileSavedListeners.delete(listener);
				};
			},
			reportFileChange: (change) =>
				notify({
					...envelope4,
					type: "file-change",
					payload: { dirty: change.dirty, edited: change.edited },
				}),
			requestFileSave,
			reportFileUnsupported: () => notify({ ...envelope4, type: "file-unsupported" }),
			reportPageDirty: pageDirty.report,
			dispose: () => {
				pageDirty.dispose();
				for (const subscriptionId of workspaceListeners.keys())
					post({
						...envelope4,
						type: "workspace-unsubscribe",
						id: nextId(ids),
						payload: { subscriptionId },
					});
				workspaceListeners.clear();
				for (const subscriptionId of shellsListeners.keys())
					post({
						...envelope4,
						type: "shells-unsubscribe",
						id: nextId(ids),
						payload: { subscriptionId },
					});
				shellsListeners.clear();
				readers.dispose();
				opencodePluginOptions.dispose();
				microphone.release();
				disposed = true;
				resolveHandler = null;
				actionHandler = null;
				fileSnapshotHandler = null;
				fileOpenListeners.clear();
				fileSavedListeners.clear();
				if (saveShortcutInstalled) target.removeEventListener("keydown", onSaveShortcut, true);
				target.removeEventListener("message", onMessage);
				target.removeEventListener("keydown", onPopoverEscape, true);
				target.removeEventListener("pointerover", onPopoverPointerOver);
				target.removeEventListener("pointermove", onPopoverPointerOver);
				target.removeEventListener("pointerout", onPopoverPointerOut);
				target.removeEventListener("focus", onPopoverFocus);
				target.removeEventListener("blur", onPopoverBlur);
				for (const waiter of pending.values()) {
					clearTimeout(waiter.timer);
					waiter.reject(new HostRequestError("HOST_UNAVAILABLE", "Host client was disposed."));
				}
				pending.clear();
				readyListeners.clear();
				directoryListeners.clear();
				sessionListeners.clear();
				lifecycleListeners.clear();
				connectionListeners.clear();
				settingsListeners.clear();
				itemListeners.clear();
				blockListeners.clear();
				serviceEventListeners.clear();
				statusControlListeners.clear();
				popoverClosedListeners.clear();
				lateGenerateListeners.clear();
				unclaimedLateGenerate.length = 0;
			},
		};
	};

	// node_modules/.pnpm/@openchamber+sdk@2.12.0/node_modules/@openchamber/sdk/dist/service-providers.js
	var BROWSER_CONTROL_ACTIONS = [
		"browser.open",
		"browser.snapshot",
		"browser.click",
		"browser.type",
		"browser.select",
		"browser.scroll",
		"browser.back",
		"browser.forward",
		"browser.inspect",
		"browser.capture",
		"browser.resize",
		"browser.close",
	];
	var BROWSER_PROVIDER_IDLE_MS = 10 * 6e4;
	var CONTROL_ACTIONS = new Set(BROWSER_CONTROL_ACTIONS);
	var SOURCE_CONTROL_PROVIDER_IDLE_MS = 10 * 6e4;
	var NOTIFICATIONS_PROVIDER_IDLE_MS = 10 * 6e4;
	var TRACKER_PROVIDER_IDLE_MS = 10 * 6e4;
	var QUOTA_PROVIDER_IDLE_MS = 10 * 6e4;

	// node_modules/.pnpm/@openchamber+sdk@2.12.0/node_modules/@openchamber/sdk/dist/service-surface.js
	var SURFACE_CONTROLLERS = ["none", "agent", "user"];
	var CONTROLLERS = new Set(SURFACE_CONTROLLERS);

	// node_modules/.pnpm/@openchamber+sdk@2.12.0/node_modules/@openchamber/sdk/dist/ui/theme.js
	var TOKEN_VARS = [
		["--oc-bg", "background"],
		["--oc-elevated", "elevated"],
		["--oc-fg", "foreground"],
		["--oc-muted", "muted"],
		["--oc-subtle", "subtle"],
		["--oc-border", "border"],
		["--oc-hover", "hover"],
		["--oc-selection", "selection"],
		["--oc-focus", "focus"],
		["--oc-primary", "primary"],
		["--oc-muted-surface", "mutedSurface"],
		["--oc-elevated-fg", "elevatedForeground"],
		["--oc-active", "active"],
		["--oc-selection-fg", "selectionForeground"],
		["--oc-primary-fg", "primaryForeground"],
		["--oc-primary-text", "primaryText"],
		["--oc-success-text", "successText"],
		["--oc-warning-text", "warningText"],
		["--oc-error-text", "errorText"],
		["--oc-info-text", "infoText"],
		["--oc-success", "success"],
		["--oc-warning", "warning"],
		["--oc-error", "error"],
		["--oc-info", "info"],
		["--oc-font", "font"],
		["--oc-mono", "mono"],
		["--oc-radius", "radius"],
		["--surface-background", "background"],
		["--surface-elevated", "elevated"],
		["--surface-foreground", "foreground"],
		["--surface-muted-foreground", "muted"],
		["--surface-subtle", "subtle"],
		["--interactive-border", "border"],
		["--interactive-hover", "hover"],
		["--interactive-selection", "selection"],
		["--interactive-focus-ring", "focus"],
		["--primary", "primary"],
		["--surface-muted", "mutedSurface"],
		["--surface-elevated-foreground", "elevatedForeground"],
		["--interactive-active", "active"],
		["--interactive-selection-foreground", "selectionForeground"],
		["--primary-foreground", "primaryForeground"],
		["--primary-text", "primaryText"],
		["--success-text", "successText"],
		["--warning-text", "warningText"],
		["--error-text", "errorText"],
		["--info-text", "infoText"],
		["--status-success", "success"],
		["--status-warning", "warning"],
		["--status-error", "error"],
		["--status-info", "info"],
		["--font-sans", "font"],
		["--font-mono", "mono"],
		["--radius", "radius"],
	];
	var SYNTAX_TOKEN_VARS = [
		["--oc-syntax-keyword", "--syntax-keyword", "syntaxKeyword"],
		["--oc-syntax-string", "--syntax-string", "syntaxString"],
		["--oc-syntax-number", "--syntax-number", "syntaxNumber"],
		["--oc-syntax-function", "--syntax-function", "syntaxFunction"],
		["--oc-syntax-type", "--syntax-type", "syntaxType"],
		["--oc-syntax-comment", "--syntax-comment", "syntaxComment"],
		["--oc-syntax-variable", "--syntax-variable", "syntaxVariable"],
		["--oc-syntax-operator", "--syntax-operator", "syntaxOperator"],
	];
	var applyHostTheme = (theme, root2) => {
		root2.style.colorScheme = theme.mode;
		for (const [name, key] of TOKEN_VARS) {
			root2.style.setProperty(name, theme.tokens[key]);
		}
		for (const [alias, hostName, key] of SYNTAX_TOKEN_VARS) {
			const value = theme.tokens[key] ?? "";
			root2.style.setProperty(alias, value);
			root2.style.setProperty(hostName, value);
		}
		root2.style.setProperty("font-family", theme.tokens.font);
		root2.style.setProperty("font-size", theme.tokens.fontSize ?? "0.875rem");
		root2.style.setProperty("line-height", "1.45");
		root2.style.setProperty("color", theme.tokens.foreground);
	};
	var applyHostReady = (ctx, root2) => {
		applyHostTheme(ctx.theme, root2);
		if (root2.dataset) {
			root2.dataset.ocSurface = ctx.surface;
			root2.dataset.ocTheme = ctx.theme.mode;
		}
	};

	// node_modules/.pnpm/@openchamber+sdk@2.12.0/node_modules/@openchamber/sdk/dist/ui/style.js
	var OC_ALIAS = {
		"surface-background": "bg",
		"surface-elevated": "elevated",
		"surface-elevated-foreground": "elevated-fg",
		"surface-foreground": "fg",
		"surface-muted-foreground": "muted",
		"surface-muted": "muted-surface",
		"surface-subtle": "subtle",
		"interactive-border": "border",
		"interactive-hover": "hover",
		"interactive-active": "active",
		"interactive-selection": "selection",
		"interactive-selection-foreground": "selection-fg",
		"interactive-focus-ring": "focus",
		primary: "primary",
		"primary-foreground": "primary-fg",
		"primary-text": "primary-text",
		"success-text": "success-text",
		"warning-text": "warning-text",
		"error-text": "error-text",
		"info-text": "info-text",
		"status-success": "success",
		"status-warning": "warning",
		"status-error": "error",
		"status-info": "info",
		"font-sans": "font",
		"font-mono": "mono",
		radius: "radius",
	};
	var v = (name, fallback) => `var(--${name}, var(--oc-${OC_ALIAS[name]}, ${fallback}))`;
	var bg = v("surface-background", "transparent");
	var elevated = v("surface-elevated", "transparent");
	var elevatedFg = v("surface-elevated-foreground", "inherit");
	var fg = v("surface-foreground", "inherit");
	var muted = v("surface-muted-foreground", "gray");
	var secondary = v("surface-muted", "transparent");
	var border = v("interactive-border", "currentColor");
	var hover = v("interactive-hover", "transparent");
	var active = v("interactive-active", "transparent");
	var selection = v("interactive-selection", "transparent");
	var selectionFg = v("interactive-selection-foreground", "inherit");
	var primary = v("primary", "currentColor");
	var primaryText = v("primary-text", "inherit");
	var errorText = v("error-text", "inherit");
	var font = v("font-sans", "inherit");
	var mono = v("font-mono", "monospace");
	var radius = v("radius", "9px");
	var controlRadius = `calc(${radius} - 2px)`;
	var smallRadius = `calc(${radius} - 4px)`;
	var mix = (color, pct, base = "transparent") => `color-mix(in srgb, ${color} ${pct}%, ${base})`;
	var focusFill = `background-image: linear-gradient(${hover}, ${hover});`;
	var field = (edge, width = "0.5px") =>
		`box-shadow: inset 0 0 0 ${width} ${edge}, var(--oc-sdk-field-lift);`;
	var raised = "border-color: var(--oc-sdk-edge); box-shadow: var(--oc-sdk-raised-lift);";
	var litButton = "box-shadow: var(--oc-sdk-lit);";
	var darkLift = `inset 0 0.5px 0 0 ${mix(fg, 8)}, 0 1px 2px 0 rgb(0 0 0 / 0.4)`;
	var THEME_VARS = `
:root {
  --oc-sdk-edge: ${mix(fg, 16)};
  --oc-sdk-field-bg: ${elevated};
  --oc-sdk-raised-bg: ${bg};
  --oc-sdk-field-lift: inset 0 1px 2px 0 rgb(0 0 0 / 0.04);
  --oc-sdk-raised-lift: 0 1px 1.5px 0 rgb(0 0 0 / 0.08);
  --oc-sdk-lit: inset 0 1px 0 0 rgb(255 255 255 / 0.2), 0 1px 1.5px 0 rgb(0 0 0 / 0.1);
  --oc-sdk-float-edge: rgb(0 0 0 / 0.14);
  --oc-sdk-float: inset 0 1px 0 0 rgb(255 255 255 / 0.7), 0 1px 2px -0.5px rgb(0 0 0 / 0.06), 0 4px 8px -2px rgb(0 0 0 / 0.08), 0 12px 20px -4px rgb(0 0 0 / 0.06);
}
:root[data-oc-theme="dark"] {
  --oc-sdk-edge: ${mix(fg, 14)};
  --oc-sdk-field-bg: ${mix(bg, 50, elevated)};
  --oc-sdk-raised-bg: ${elevated};
  --oc-sdk-field-lift: ${darkLift};
  --oc-sdk-raised-lift: ${darkLift};
  --oc-sdk-lit: ${darkLift};
  --oc-sdk-float-edge: rgb(0 0 0 / 0.55);
  --oc-sdk-float: inset 0 1px 0 0 rgb(255 255 255 / 0.04), inset 0 0 0 0.5px rgb(255 255 255 / 0.08), 0 8px 16px 0 rgb(0 0 0 / 0.25), 0 4px 8px 0 rgb(0 0 0 / 0.25);
}`;
	var tone = (name) => {
		const color = v(`status-${name}`, "currentColor");
		return `
.oc-sdk[data-tone="${name}"], .oc-sdk [data-tone="${name}"] { --oc-sdk-tone: ${color}; --oc-sdk-tone-text: ${v(`${name}-text`, "inherit")}; }`;
	};
	var len = (px) => `calc(${px}rem / 14)`;
	var UI_SIZE_CSS = `
.oc-sdk { box-sizing: border-box; font-size: 0.875rem; line-height: 1.45; }
.oc-sdk *, .oc-sdk *::before, .oc-sdk *::after { box-sizing: border-box; }
/* :where() keeps the reset at zero specificity so every primitive class below overrides it. */
:where(.oc-sdk) :where(button, input, textarea), :where(button.oc-sdk, input.oc-sdk, textarea.oc-sdk) { font: inherit; color: inherit; margin: 0; }
:where(.oc-sdk) :where(button), :where(button.oc-sdk) { cursor: pointer; background: none; border: 0; padding: 0; }
.oc-sdk button:disabled, button.oc-sdk:disabled, .oc-sdk[aria-disabled="true"], .oc-sdk [aria-disabled="true"] { opacity: .5; pointer-events: none; }

.oc-sdk-btn { display: inline-flex; align-items: center; justify-content: center; gap: ${len(8)}; height: ${len(32)}; padding: 0 ${len(12)}; border: 1px solid transparent; font-size: 0.875rem; font-weight: 500; line-height: 1; white-space: nowrap; }
.oc-sdk-btn[data-size="sm"] { gap: ${len(6)}; height: ${len(28)}; padding: 0 ${len(10)}; font-size: 0.8125rem; }
.oc-sdk-btn[data-size="xs"] { gap: ${len(4)}; height: ${len(24)}; padding: 0 ${len(8)}; font-size: 0.75rem; }
.oc-sdk-btn[data-loading="true"] { opacity: .5; pointer-events: none; }
.oc-sdk-btn > .oc-sdk-spinner-ring { width: ${len(14)}; height: ${len(14)}; }

.oc-sdk-field { display: flex; flex-direction: column; gap: ${len(4)}; min-width: 0; }
.oc-sdk-field-label { font-size: 0.8125rem; font-weight: 500; }
.oc-sdk-field-note { font-size: 0.75rem; }
.oc-sdk-input { display: block; width: 100%; min-width: 0; height: ${len(32)}; padding: 0 ${len(10)}; border: 0; font-size: 0.875rem; line-height: 1.45; appearance: none; }
textarea.oc-sdk-input { height: auto; padding: ${len(8)} ${len(10)}; resize: vertical; }

.oc-sdk-search { position: relative; min-width: 0; }
.oc-sdk-search .oc-sdk-input { padding-left: ${len(34)}; padding-right: ${len(34)}; }
.oc-sdk-search-icon { position: absolute; left: ${len(11)}; top: 50%; transform: translateY(-50%); pointer-events: none; }
.oc-sdk-search-clear { position: absolute; right: ${len(6)}; top: 50%; transform: translateY(-50%); display: none; align-items: center; justify-content: center; width: ${len(24)}; height: ${len(24)}; }
.oc-sdk-search[data-active="true"] .oc-sdk-search-clear { display: inline-flex; }

.oc-sdk-select { position: relative; display: flex; flex-direction: column; gap: ${len(4)}; min-width: 0; }
.oc-sdk-trigger { display: inline-flex; align-items: center; gap: ${len(6)}; align-self: flex-start; width: auto; max-width: 100%; min-width: 0; height: ${len(28)}; padding: 0 ${len(10)}; border: 1px solid transparent; font-size: 0.8125rem; text-align: left; }
.oc-sdk-trigger-value { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.oc-sdk-trigger-chevron { flex: 0 0 auto; }
.oc-sdk-popup { position: fixed; z-index: 50; display: flex; flex-direction: column; gap: ${len(2)}; min-width: ${len(160)}; max-width: calc(100vw - ${len(16)}); max-height: min(${len(320)}, calc(100vh - ${len(16)})); overflow: auto; padding: ${len(4)}; border: 1px solid transparent; }
.oc-sdk-popup-search { flex: 0 0 auto; padding: ${len(2)} ${len(2)} ${len(4)}; }
.oc-sdk-popup-search .oc-sdk-input { height: ${len(28)}; font-size: 0.8125rem; }
.oc-sdk-option { display: flex; align-items: center; gap: ${len(8)}; width: 100%; padding: ${len(6)} ${len(8)}; font-size: 0.8125rem; text-align: left; }
.oc-sdk-option-label { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.oc-sdk-option-hint { flex: 0 0 auto; font-size: 0.75rem; }
.oc-sdk-option-check { flex: 0 0 auto; display: inline-flex; width: ${len(14)}; visibility: hidden; }
.oc-sdk-option[aria-selected="true"] > .oc-sdk-option-check { visibility: visible; }
.oc-sdk-popup-empty { padding: ${len(8)}; font-size: 0.8125rem; }

.oc-sdk-check { display: inline-flex; align-items: flex-start; gap: ${len(8)}; width: 100%; text-align: left; }
.oc-sdk-check-box { flex: 0 0 auto; display: inline-flex; align-items: center; justify-content: center; width: ${len(14)}; height: ${len(14)}; margin-top: ${len(3)}; border: 1px solid transparent; }
.oc-sdk-check-box > svg { display: none; }
.oc-sdk-check[aria-checked="true"] .oc-sdk-check-box > svg { display: block; }
.oc-sdk-check-thumb { flex: 0 0 auto; position: relative; width: ${len(36)}; height: ${len(20)}; --oc-sdk-thumb-travel: ${len(16)}; }
.oc-sdk-check-thumb::after { content: ""; position: absolute; top: ${len(2)}; left: ${len(2)}; width: ${len(16)}; height: ${len(16)}; }
.oc-sdk-check-text { display: flex; flex-direction: column; min-width: 0; }
.oc-sdk-check-label { font-size: 0.875rem; }
.oc-sdk-check-desc { font-size: 0.75rem; }

.oc-sdk-tabs { display: inline-flex; gap: ${len(2)}; padding: ${len(2)}; max-width: 100%; overflow: auto; }
.oc-sdk-tab { display: inline-flex; align-items: center; gap: ${len(6)}; height: ${len(28)}; padding: 0 ${len(10)}; border: 1px solid transparent; font-size: 0.8125rem; font-weight: 500; white-space: nowrap; }
.oc-sdk-tab-count { font-size: 0.75rem; font-variant-numeric: tabular-nums; }

.oc-sdk-badge { display: inline-flex; align-items: center; padding: ${len(1)} ${len(6)}; font-size: ${len(11)}; font-weight: 500; line-height: ${len(16)}; white-space: nowrap; }

.oc-sdk-list { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
.oc-sdk-row { display: flex; align-items: center; gap: ${len(8)}; width: 100%; padding: ${len(6)} ${len(8)}; text-align: left; }
.oc-sdk-row-lead { flex: 0 0 auto; width: ${len(64)}; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 0.75rem; }
.oc-sdk-row-main { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; }
.oc-sdk-row-title { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.oc-sdk-row-sub { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 0.75rem; }
.oc-sdk-row-meta { flex: 0 0 auto; font-size: 0.75rem; font-variant-numeric: tabular-nums; }
.oc-sdk-list-empty { padding: ${len(16)} ${len(8)}; text-align: center; font-size: 0.8125rem; }

.oc-sdk-empty { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: ${len(4)}; padding: ${len(40)} ${len(16)}; text-align: center; }
.oc-sdk-empty-title { margin: 0; font-size: 0.8125rem; font-weight: 600; }
.oc-sdk-empty-body { margin: 0; max-width: 32rem; font-size: 0.8125rem; }
.oc-sdk-empty-action { margin-top: ${len(12)}; }

@keyframes oc-sdk-spin { to { transform: rotate(360deg); } }
.oc-sdk-spinner { display: inline-flex; align-items: center; gap: ${len(8)}; font-size: 0.8125rem; }
.oc-sdk-spinner-ring { width: ${len(16)}; height: ${len(16)}; border: 2px solid transparent; animation: oc-sdk-spin .8s linear infinite; }
.oc-sdk-spinner[data-size="sm"] .oc-sdk-spinner-ring { width: ${len(12)}; height: ${len(12)}; }

.oc-sdk-banner { display: flex; align-items: flex-start; gap: ${len(12)}; padding: ${len(8)} ${len(12)}; border: 1px solid transparent; }
.oc-sdk-banner-text { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; gap: ${len(2)}; }
.oc-sdk-banner-title { font-size: 0.8125rem; font-weight: 500; }
.oc-sdk-banner-body { font-size: 0.8125rem; }
.oc-sdk-banner-action { flex: 0 0 auto; }

.oc-sdk-separator { display: flex; align-items: center; gap: ${len(8)}; width: 100%; margin: ${len(8)} 0; font-size: 0.75rem; }
.oc-sdk-separator::before, .oc-sdk-separator::after { content: ""; flex: 1 1 auto; height: 1px; }
.oc-sdk-separator[data-labeled="false"]::after { display: none; }
.oc-sdk-popup > .oc-sdk-separator { margin: ${len(4)} 0; }

.oc-sdk-progress { display: flex; flex-direction: column; gap: ${len(4)}; min-width: 0; }
.oc-sdk-progress-label { display: flex; justify-content: space-between; font-size: 0.75rem; font-variant-numeric: tabular-nums; }
.oc-sdk-progress-track { height: ${len(6)}; overflow: hidden; }
.oc-sdk-progress-fill { height: 100%; transform-origin: left; transition: transform 200ms ease-out; }
.oc-sdk-progress-value { display: inline-flex; align-items: center; gap: ${len(2)}; }
.oc-sdk-progress[data-done="true"] .oc-sdk-progress-value { font-weight: 600; }

.oc-sdk-menu { position: relative; display: inline-flex; }

.oc-sdk-text { white-space: pre-wrap; overflow-wrap: anywhere; }
.oc-sdk-text img { display: block; max-width: 100%; margin: ${len(8)} 0; }

/* Under a finger the controls reach the app's touch sizes: rows and options 44px like its sheets, every other
   control at least 36px. Inputs keep 16px text, below which iOS zooms the page on focus. */
@media (pointer: coarse) {
  .oc-sdk-btn, .oc-sdk-input { height: ${len(40)}; }
  .oc-sdk-btn[data-size="sm"], .oc-sdk-btn[data-size="xs"], .oc-sdk-trigger, .oc-sdk-tab, .oc-sdk-popup-search .oc-sdk-input { height: ${len(36)}; }
  .oc-sdk-input, .oc-sdk-popup-search .oc-sdk-input { font-size: max(16px, 0.875rem); }
  .oc-sdk-search-clear { width: ${len(36)}; height: ${len(36)}; right: 0; }
  .oc-sdk-row, .oc-sdk-option { min-height: ${len(44)}; }
  .oc-sdk-check { min-height: ${len(36)}; padding: ${len(8)} 0; }
}
`;
	var GUEST_UI_LOOK_CSS = `${THEME_VARS}
.oc-sdk { color: ${fg}; font-family: ${font}; }
.oc-sdk :focus-visible, .oc-sdk:focus-visible { outline: none; }
.oc-sdk :where(button, a[href], [role="button"], [role="tab"], [role="option"]):focus-visible, button.oc-sdk:focus-visible { ${focusFill} }
.oc-sdk-mono { font-family: ${mono}; }
.oc-sdk-muted { color: ${muted}; }
${tone("success")}${tone("warning")}${tone("error")}${tone("info")}
.oc-sdk[data-tone="primary"], .oc-sdk [data-tone="primary"] { --oc-sdk-tone: ${primary}; --oc-sdk-tone-text: ${primaryText}; }

.oc-sdk-btn { border-radius: ${controlRadius}; transition: background 150ms ease-out, color 150ms ease-out; }
.oc-sdk-btn[data-size="xs"] { border-radius: ${smallRadius}; }
.oc-sdk-btn[data-variant="default"] { color: ${primaryText}; background: ${mix(primary, 10, bg)}; border-color: ${mix(primary, 12)}; ${litButton} }
.oc-sdk-btn[data-variant="default"]:hover { background: ${mix(primary, 16, bg)}; }
.oc-sdk-btn[data-variant="default"]:active { background: ${mix(primary, 22, bg)}; box-shadow: none; }
.oc-sdk-btn[data-variant="secondary"] { background: ${secondary}; color: var(--oc-fg); }
.oc-sdk-btn[data-variant="secondary"]:hover { background-image: linear-gradient(${hover}, ${hover}); }
.oc-sdk-btn[data-variant="secondary"]:active { background-image: linear-gradient(${active}, ${active}); }
.oc-sdk-btn[data-variant="outline"] { background: var(--oc-sdk-raised-bg); color: ${elevatedFg}; ${raised} }
.oc-sdk-btn[data-variant="outline"]:hover { background-image: linear-gradient(${hover}, ${hover}); }
.oc-sdk-btn[data-variant="outline"]:active { background-image: linear-gradient(${active}, ${active}); box-shadow: none; }
.oc-sdk-btn[data-variant="ghost"] { background: transparent; }
.oc-sdk-btn[data-variant="ghost"]:hover { background: ${hover}; }
.oc-sdk-btn[data-variant="ghost"]:active { background: ${active}; }
.oc-sdk-btn[data-variant="destructive"] { --oc-sdk-tone: ${v("status-error", "red")}; color: ${errorText}; background: ${mix("var(--oc-sdk-tone)", 7, bg)}; border-color: ${mix("var(--oc-sdk-tone)", 12)}; ${litButton} }
.oc-sdk-btn[data-variant="destructive"]:hover { background: ${mix("var(--oc-sdk-tone)", 9, bg)}; }
.oc-sdk-btn[data-variant="destructive"]:active { background: ${mix("var(--oc-sdk-tone)", 11, bg)}; box-shadow: none; }

.oc-sdk-field-note { color: ${muted}; }
.oc-sdk-field[data-invalid="true"] .oc-sdk-field-note { color: ${errorText}; }
.oc-sdk-input { border-radius: ${controlRadius}; background: var(--oc-sdk-field-bg); color: ${elevatedFg}; ${field("var(--oc-sdk-edge)")} transition: background 150ms ease-out; }
.oc-sdk-input::placeholder { color: ${muted}; }
.oc-sdk-input:hover:not(:focus) { background-image: linear-gradient(${hover}, ${hover}); }
.oc-sdk-input:focus, .oc-sdk-input:focus-visible { ${field(mix(fg, 26), "1px")} }
.oc-sdk-field[data-invalid="true"] .oc-sdk-input, .oc-sdk-field[data-invalid="true"] .oc-sdk-input:focus { ${field(v("status-error", "red"), "1px")} }
.oc-sdk-input[data-mono="true"] { font-family: ${mono}; }

.oc-sdk-search-icon { color: ${muted}; }
.oc-sdk-search[data-active="true"] .oc-sdk-search-icon { color: ${primary}; }
.oc-sdk-search-clear { border-radius: ${smallRadius}; color: ${muted}; }
.oc-sdk-search-clear:hover { background: ${hover}; color: ${fg}; }

.oc-sdk-trigger { border-radius: ${controlRadius}; background: var(--oc-sdk-raised-bg); color: ${elevatedFg}; ${raised} transition: background 150ms ease-out; }
.oc-sdk-trigger:hover { background-image: linear-gradient(${hover}, ${hover}); }
.oc-sdk-trigger[aria-expanded="true"] { background-image: linear-gradient(${active}, ${active}); }
.oc-sdk-trigger-value[data-empty="true"] { color: ${muted}; }
.oc-sdk-trigger-chevron { color: ${muted}; }
/* The app's floating level: the glass edge (a hairline ring and a lit top line, dark outside and light inside in dark themes) over soft shadows. The outer ring is the border, over the page like the app's. */
.oc-sdk-popup { --surface-foreground: ${elevatedFg}; border-color: var(--oc-sdk-float-edge); border-radius: 12px; background: ${elevated}; background-clip: padding-box; color: ${elevatedFg}; box-shadow: var(--oc-sdk-float); }
.oc-sdk-option { border-radius: 8px; }
.oc-sdk-option[data-active="true"] { background: ${hover}; }
/* A selected option shows a check mark in the text colour, like the app's own pickers. Options without the mark come
   from bundles built before it existed and keep the selection fill as their only sign of the choice. */
.oc-sdk-option[aria-selected="true"]:not([data-mark]) { background: ${selection}; color: ${selectionFg}; }
.oc-sdk-option-check { color: ${fg}; }
.oc-sdk-option[data-destructive="true"] { color: ${errorText}; }
.oc-sdk-option[data-destructive="true"][data-active="true"] { background: ${mix(v("status-error", "red"), 10)}; }
.oc-sdk-option-hint { color: ${muted}; }
.oc-sdk-popup-empty { color: ${muted}; }

/* Checked stays neutral: the mark carries the state, and the primary colour stays with primary actions. */
.oc-sdk-check-box { border-color: ${border}; border-radius: 4px; color: ${fg}; transition: border-color 150ms ease-out; }
.oc-sdk-check[aria-checked="true"] .oc-sdk-check-box { border-color: ${mix(fg, 60, border)}; }
.oc-sdk-check-thumb { border-radius: 9999px; background: ${border}; transition: background 150ms ease-out; }
.oc-sdk-check-thumb::after { border-radius: 9999px; background: ${bg}; transition: transform 150ms ease-out; }
.oc-sdk-check[aria-checked="true"] .oc-sdk-check-thumb { background: ${primary}; }
.oc-sdk-check[aria-checked="true"] .oc-sdk-check-thumb::after { transform: translateX(var(--oc-sdk-thumb-travel, 16px)); }
.oc-sdk-check:focus-visible { box-shadow: none; }
.oc-sdk-check:focus-visible .oc-sdk-check-box, .oc-sdk-check:focus-visible .oc-sdk-check-thumb { ${focusFill} }
.oc-sdk-check-desc { color: ${muted}; }

.oc-sdk-tabs { border-radius: 10px; }
.oc-sdk-tabs[data-track="true"] { background: ${mix(fg, 4)}; box-shadow: inset 0 1px 2px 0 rgb(0 0 0 / 0.16); }
.oc-sdk-tab { border-radius: 8px; color: ${muted}; transition: color 150ms ease-out, background 150ms ease-out; }
.oc-sdk-tab:hover { color: ${fg}; }
.oc-sdk-tab[aria-selected="true"] { color: ${selectionFg}; background: ${selection}; border-color: ${border}; }
.oc-sdk-tabs[data-track="true"] .oc-sdk-tab[aria-selected="true"] { color: ${elevatedFg}; background: var(--oc-sdk-raised-bg); ${raised} }
.oc-sdk-tab-count { color: ${muted}; }

/* The app's neutral badge: a step of the text colour, the same in every theme. */
.oc-sdk-badge { border-radius: 9999px; background: ${mix(fg, 6)}; color: ${muted}; }
.oc-sdk-badge[data-tone] { color: var(--oc-sdk-tone-text, var(--oc-sdk-tone)); background: ${mix("var(--oc-sdk-tone)", 15)}; }

.oc-sdk-row { border-radius: 6px; transition: background 120ms ease-out; }
.oc-sdk-row:hover, .oc-sdk-row[data-active="true"] { background: ${hover}; }
.oc-sdk-row[aria-selected="true"] { background: ${selection}; color: ${selectionFg}; }
.oc-sdk-row-lead { font-family: ${mono}; color: ${muted}; }
.oc-sdk-row-sub { color: ${muted}; }
.oc-sdk-row-meta { color: ${muted}; }
.oc-sdk-row[aria-selected="true"] .oc-sdk-row-lead, .oc-sdk-row[aria-selected="true"] .oc-sdk-row-sub, .oc-sdk-row[aria-selected="true"] .oc-sdk-row-meta { color: inherit; opacity: .75; }
.oc-sdk-list-empty { color: ${muted}; }

.oc-sdk-empty-body { color: ${muted}; }

.oc-sdk-spinner { color: ${muted}; }
.oc-sdk-spinner-ring { border-color: ${border}; border-top-color: ${primary}; border-radius: 9999px; }

/* Set apart by its tint alone, like the app's banners. */
.oc-sdk-banner { border-color: transparent; border-radius: 8px; background: ${mix("var(--oc-sdk-tone)", 10)}; }
.oc-sdk-banner-title { color: var(--oc-sdk-tone-text, var(--oc-sdk-tone)); }
.oc-sdk-banner-body { color: ${muted}; }

.oc-sdk-separator { color: ${muted}; }
.oc-sdk-separator::before, .oc-sdk-separator::after { background: ${mix(border, 40)}; }

.oc-sdk-progress-label { color: ${muted}; }
/* The app's progress: a groove a step of the text colour, green once done. Older bundles mark done only through aria-valuenow. */
.oc-sdk-progress-track { border-radius: 9999px; background: ${mix(fg, 6)}; }
.oc-sdk-progress-fill { border-radius: 9999px; background: var(--oc-sdk-tone, ${primary}); }
.oc-sdk-progress-track[aria-valuenow="100"] > .oc-sdk-progress-fill:not([data-tone]) { background: ${v("status-success", "currentColor")}; }
.oc-sdk-progress[data-done="true"] .oc-sdk-progress-value { color: ${v("success-text", "inherit")}; }

.oc-sdk-text a { color: ${primaryText}; text-decoration: underline; text-underline-offset: 2px; }
.oc-sdk-text img { border-radius: 8px; border: 1px solid ${mix(border, 60)}; }
`;
	var UI_CSS = `
${GUEST_SCROLLBAR_CSS}
${UI_SIZE_CSS}
${GUEST_UI_LOOK_CSS}`;

	// node_modules/.pnpm/@openchamber+sdk@2.12.0/node_modules/@openchamber/sdk/dist/ui/dom.js
	var STYLE_ID = "oc-sdk-ui-style";
	var clearNode = (node) => {
		while (node.firstChild) {
			node.removeChild(node.firstChild);
		}
	};
	var ensureStyle = (css) => {
		const existing = document.getElementById(STYLE_ID);
		if (existing instanceof HTMLStyleElement) {
			if (existing.textContent !== css) {
				existing.textContent = css;
			}
			return;
		}
		installGuestScrollbarActivity(document);
		const style = document.createElement("style");
		style.id = STYLE_ID;
		style.textContent = css;
		document.head.appendChild(style);
	};
	var el = (tag, className) => {
		const node = document.createElement(tag);
		if (className) {
			node.className = className;
		}
		return node;
	};
	var button = (className) => {
		const node = el("button", className);
		node.type = "button";
		return node;
	};
	var setText = (node, text) => {
		const next = text ?? "";
		if (node.textContent !== next) {
			node.textContent = next;
		}
	};
	var setAttr = (node, name, value) => {
		if (value === void 0 || value === null || value === "") {
			node.removeAttribute(name);
		} else if (node.getAttribute(name) !== value) {
			node.setAttribute(name, value);
		}
	};
	var onOutsideClick = (node, handler) => {
		const listener = (event) => {
			if (event.target instanceof Node && node.contains(event.target)) {
				return;
			}
			handler();
		};
		document.addEventListener("pointerdown", listener, true);
		return () => {
			document.removeEventListener("pointerdown", listener, true);
		};
	};

	// node_modules/.pnpm/@openchamber+sdk@2.12.0/node_modules/@openchamber/sdk/dist/ui/button.js
	var ring = () => {
		const spinner = document.createElement("span");
		spinner.className = "oc-sdk-spinner-ring";
		spinner.setAttribute("aria-hidden", "true");
		return spinner;
	};
	var mountButton = (root2, initial) => {
		ensureStyle(UI_CSS);
		let props = initial;
		const node = button("oc-sdk oc-sdk-btn");
		const spinner = ring();
		const label = document.createElement("span");
		node.append(label);
		root2.append(node);
		const paint2 = () => {
			node.dataset.variant = props.variant ?? "default";
			node.dataset.size = props.size ?? "default";
			node.disabled = Boolean(props.disabled) || Boolean(props.loading);
			node.dataset.loading = props.loading ? "true" : "false";
			node.setAttribute("aria-busy", props.loading ? "true" : "false");
			if (props.loading && spinner.parentNode !== node) {
				node.prepend(spinner);
			} else if (!props.loading && spinner.parentNode === node) {
				spinner.remove();
			}
			setText(label, props.label);
		};
		const onClick = () => {
			if (props.disabled || props.loading) {
				return;
			}
			props.onClick();
		};
		node.addEventListener("click", onClick);
		paint2();
		return {
			update: (next) => {
				props = { ...props, ...next };
				paint2();
			},
			dispose: () => {
				node.removeEventListener("click", onClick);
				node.remove();
			},
		};
	};

	// node_modules/.pnpm/@openchamber+sdk@2.12.0/node_modules/@openchamber/sdk/dist/ui/field.js
	var mountTextField = (root2, initial) => {
		ensureStyle(UI_CSS);
		let props = initial;
		const field2 = el("label", "oc-sdk oc-sdk-field");
		const caption = el("span", "oc-sdk-field-label");
		const input = props.multiline ? el("textarea", "oc-sdk-input") : el("input", "oc-sdk-input");
		const note = el("span", "oc-sdk-field-note");
		field2.append(caption, input, note);
		root2.append(field2);
		const paint2 = () => {
			setText(caption, props.label);
			caption.hidden = !props.label;
			if (input instanceof HTMLInputElement) {
				input.type = props.password ? "password" : "text";
			} else {
				input.rows = props.rows ?? 3;
			}
			if (input.value !== props.value) {
				input.value = props.value;
			}
			input.disabled = Boolean(props.disabled);
			setAttr(input, "placeholder", props.placeholder);
			input.dataset.mono = props.mono ? "true" : "false";
			const invalid = Boolean(props.error);
			field2.dataset.invalid = invalid ? "true" : "false";
			input.setAttribute("aria-invalid", invalid ? "true" : "false");
			const text = props.error ?? props.helper ?? "";
			setText(note, text);
			note.hidden = text === "";
		};
		const onInput = () => {
			props.onChange(input.value);
		};
		input.addEventListener("input", onInput);
		paint2();
		return {
			update: (next) => {
				props = { ...props, ...next };
				paint2();
			},
			dispose: () => {
				input.removeEventListener("input", onInput);
				field2.remove();
			},
		};
	};

	// node_modules/.pnpm/@openchamber+sdk@2.12.0/node_modules/@openchamber/sdk/dist/ui/icons.js
	var SVG_NS = "http://www.w3.org/2000/svg";
	var ICON_PATH = {
		search:
			"M18.031 16.617l4.283 4.282-1.415 1.415-4.282-4.283A8.96 8.96 0 0 1 11 20c-4.968 0-9-4.032-9-9s4.032-9 9-9 9 4.032 9 9a8.96 8.96 0 0 1-1.969 5.617zm-2.006-.742A6.977 6.977 0 0 0 18 11c0-3.868-3.133-7-7-7-3.868 0-7 3.132-7 7 0 3.867 3.132 7 7 7a6.977 6.977 0 0 0 4.875-1.975l.15-.15z",
		chevron: "M12 13.172l4.95-4.95 1.414 1.414L12 16 5.636 9.636 7.05 8.222z",
		check: "M10 15.172l9.192-9.193 1.415 1.414L10 18l-6.364-6.364 1.414-1.414z",
		close:
			"M12 10.586l4.95-4.95 1.414 1.414-4.95 4.95 4.95 4.95-1.414 1.414-4.95-4.95-4.95 4.95-1.414-1.414 4.95-4.95-4.95-4.95L7.05 5.636z",
	};
	var icon = (name, size, className) => {
		const node = document.createElementNS(SVG_NS, "svg");
		node.setAttribute("viewBox", "0 0 24 24");
		node.setAttribute("width", String(size));
		node.setAttribute("height", String(size));
		node.style.width = len(size);
		node.style.height = len(size);
		node.setAttribute("aria-hidden", "true");
		node.setAttribute("fill", "currentColor");
		if (className) {
			node.setAttribute("class", className);
		}
		const path = document.createElementNS(SVG_NS, "path");
		path.setAttribute("d", ICON_PATH[name]);
		node.append(path);
		return node;
	};

	// node_modules/.pnpm/@openchamber+sdk@2.12.0/node_modules/@openchamber/sdk/dist/ui/search.js
	var mountSearchField = (root2, initial) => {
		ensureStyle(UI_CSS);
		let props = initial;
		const wrap = el("div", "oc-sdk oc-sdk-search");
		const input = el("input", "oc-sdk-input");
		input.type = "text";
		input.spellcheck = false;
		input.autocomplete = "off";
		input.setAttribute("role", "searchbox");
		const clear = button("oc-sdk-search-clear");
		clear.append(icon("close", 14));
		clear.tabIndex = -1;
		wrap.append(icon("search", 16, "oc-sdk-search-icon"), input, clear);
		root2.append(wrap);
		const paint2 = () => {
			const placeholder = props.placeholder ?? "Search";
			setAttr(input, "placeholder", placeholder);
			input.setAttribute("aria-label", props.label ?? placeholder);
			clear.setAttribute("aria-label", "Clear search");
			if (input.value !== props.value) {
				input.value = props.value;
			}
			wrap.dataset.active = props.value.trim() === "" ? "false" : "true";
		};
		const clearValue = () => {
			if (props.value !== "") {
				props.onChange("");
			}
			input.focus();
		};
		const onInput = () => {
			props.onChange(input.value);
		};
		const onKeyDown = (event) => {
			if (event.key === "Escape" && input.value !== "") {
				event.preventDefault();
				clearValue();
			}
		};
		input.addEventListener("input", onInput);
		input.addEventListener("keydown", onKeyDown);
		clear.addEventListener("click", clearValue);
		paint2();
		if (props.autofocus) {
			input.focus();
		}
		return {
			update: (next) => {
				props = { ...props, ...next };
				paint2();
			},
			dispose: () => {
				input.removeEventListener("input", onInput);
				input.removeEventListener("keydown", onKeyDown);
				clear.removeEventListener("click", clearValue);
				wrap.remove();
			},
		};
	};

	// node_modules/.pnpm/@openchamber+sdk@2.12.0/node_modules/@openchamber/sdk/dist/ui/navigation.js
	var navigationKey = (event, axis = "vertical") => {
		const [next, previous] =
			axis === "vertical" ? ["ArrowDown", "ArrowUp"] : ["ArrowRight", "ArrowLeft"];
		if (event.key === next || (event.ctrlKey && event.key.toLowerCase() === "n")) return "next";
		if (event.key === previous || (event.ctrlKey && event.key.toLowerCase() === "p"))
			return "previous";
		if (event.key === "Home") return "first";
		if (event.key === "End") return "last";
		return null;
	};
	var moveListSelection = (items, currentId, key) => {
		const enabled = items.filter((item) => !item.disabled);
		if (enabled.length === 0) {
			return null;
		}
		const first = enabled[0];
		const last = enabled[enabled.length - 1];
		if (key === "first" || !first || !last) {
			return first?.id ?? null;
		}
		if (key === "last") {
			return last.id;
		}
		const index = enabled.findIndex((item) => item.id === currentId);
		if (index === -1) {
			return key === "next" ? first.id : last.id;
		}
		const target =
			enabled[Math.min(enabled.length - 1, Math.max(0, index + (key === "next" ? 1 : -1)))];
		return target?.id ?? null;
	};

	// node_modules/.pnpm/@openchamber+sdk@2.12.0/node_modules/@openchamber/sdk/dist/ui/option.js
	var optionId = (uid, id) => `${uid}-${id ?? ""}`;
	var createOption = (uid, role, spec, on) => {
		const node = button("oc-sdk-option");
		node.id = optionId(uid, spec.id);
		node.setAttribute("role", role);
		node.tabIndex = -1;
		node.disabled = Boolean(spec.disabled);
		if (role === "option") {
			node.setAttribute("aria-selected", spec.selected ? "true" : "false");
		}
		node.dataset.destructive = spec.destructive ? "true" : "false";
		const label = el("span", "oc-sdk-option-label");
		label.textContent = spec.label;
		node.append(label);
		if (spec.hint) {
			const hint = el("span", "oc-sdk-option-hint");
			hint.textContent = spec.hint;
			node.append(hint);
		}
		if (role === "option") {
			node.dataset.mark = "check";
			const check = el("span", "oc-sdk-option-check");
			check.append(icon("check", 14));
			node.append(check);
		}
		node.addEventListener("pointerenter", on.hover);
		node.addEventListener("click", on.pick);
		return node;
	};
	var highlightOption = (container, focusOwner, uid, id) => {
		const target = optionId(uid, id);
		for (const child of Array.from(container.children)) {
			if (child instanceof HTMLElement && child.classList.contains("oc-sdk-option")) {
				child.dataset.active = child.id === target ? "true" : "false";
			}
		}
		setAttr(focusOwner, "aria-activedescendant", id ? target : null);
		container.querySelector('[data-active="true"]')?.scrollIntoView({ block: "nearest" });
	};

	// node_modules/.pnpm/@openchamber+sdk@2.12.0/node_modules/@openchamber/sdk/dist/ui/popup.js
	var placePopup = (popup, trigger) => {
		const rect = trigger.getBoundingClientRect();
		popup.style.minWidth = `${Math.round(rect.width)}px`;
		popup.style.left = `${Math.round(rect.left)}px`;
		popup.style.top = `${Math.round(rect.bottom + 4)}px`;
		const height = popup.offsetHeight;
		const roomBelow = window.innerHeight - rect.bottom - 8;
		if (height > roomBelow && rect.top - 8 > roomBelow) {
			popup.style.top = `${Math.max(8, Math.round(rect.top - 4 - height))}px`;
		}
		const overflow = rect.left + popup.offsetWidth - window.innerWidth + 8;
		if (overflow > 0) {
			popup.style.left = `${Math.max(8, Math.round(rect.left - overflow))}px`;
		}
	};
	var openPopup = (host2, trigger, popup, close) => {
		host2.append(popup);
		placePopup(popup, trigger);
		const stopOutside = onOutsideClick(host2, close);
		const onResize = () => {
			close();
		};
		const onScroll = (event) => {
			if (event.target instanceof Node && popup.contains(event.target)) {
				return;
			}
			close();
		};
		window.addEventListener("resize", onResize);
		window.addEventListener("scroll", onScroll, true);
		return () => {
			stopOutside();
			window.removeEventListener("resize", onResize);
			window.removeEventListener("scroll", onScroll, true);
			popup.remove();
		};
	};

	// node_modules/.pnpm/@openchamber+sdk@2.12.0/node_modules/@openchamber/sdk/dist/ui/select.js
	var filterSelectOptions = (options, query2) => {
		const needle = query2.trim().toLowerCase();
		if (!needle) {
			return [...options];
		}
		return options.filter(
			(option) =>
				option.label.toLowerCase().includes(needle) || option.id.toLowerCase().includes(needle)
		);
	};
	var selectCount = 0;
	var mountSelect = (root2, initial) => {
		ensureStyle(UI_CSS);
		let props = initial;
		const uid = `oc-sdk-select-${(selectCount += 1)}`;
		const wrap = el("div", "oc-sdk oc-sdk-select");
		const caption = el("span", "oc-sdk-field-label");
		caption.id = `${uid}-label`;
		const trigger = button("oc-sdk-trigger");
		trigger.setAttribute("aria-haspopup", "listbox");
		trigger.setAttribute("aria-labelledby", caption.id);
		const value = el("span", "oc-sdk-trigger-value");
		trigger.append(value, icon("chevron", 14, "oc-sdk-trigger-chevron"));
		wrap.append(caption, trigger);
		root2.append(wrap);
		let query2 = "";
		let activeId = null;
		let closePopup = null;
		const popup = el("div", "oc-sdk oc-sdk-popup");
		const searchSlot = el("div", "oc-sdk-popup-search");
		const search2 = el("input", "oc-sdk-input");
		search2.type = "text";
		search2.autocomplete = "off";
		searchSlot.append(search2);
		const listbox = el("div");
		listbox.setAttribute("role", "listbox");
		listbox.tabIndex = -1;
		popup.append(listbox);
		const visible = () => filterSelectOptions(props.options, props.searchable ? query2 : "");
		const focusOwner = () => (props.searchable ? search2 : listbox);
		const setActive = (id) => {
			activeId = id;
			highlightOption(listbox, focusOwner(), uid, id);
		};
		const paintOptions = () => {
			clearNode(listbox);
			const options = visible();
			if (options.length === 0) {
				const empty = el("div", "oc-sdk-popup-empty");
				empty.textContent = "No matches";
				listbox.append(empty);
			}
			for (const option of options) {
				listbox.append(
					createOption(
						uid,
						"option",
						{ ...option, selected: option.id === props.value },
						{
							hover: () => setActive(option.id),
							pick: () => pick(option.id),
						}
					)
				);
			}
			setActive(
				options.some((option) => option.id === activeId) ? activeId : (options[0]?.id ?? null)
			);
		};
		const close = () => {
			const dispose = closePopup;
			closePopup = null;
			dispose?.();
			query2 = "";
			search2.value = "";
			trigger.setAttribute("aria-expanded", "false");
		};
		const open = () => {
			if (closePopup || props.disabled) {
				return;
			}
			activeId = props.value;
			search2.placeholder = props.searchPlaceholder ?? "Search";
			if (props.searchable) popup.prepend(searchSlot);
			else searchSlot.remove();
			paintOptions();
			closePopup = openPopup(wrap, trigger, popup, close);
			trigger.setAttribute("aria-expanded", "true");
			focusOwner().focus();
		};
		const pick = (id) => {
			close();
			trigger.focus();
			if (id !== props.value) props.onChange(id);
		};
		const onTriggerClick = () => {
			if (closePopup) close();
			else open();
		};
		const onTriggerKey = (event) => {
			if (!closePopup && navigationKey(event)) {
				event.preventDefault();
				open();
			}
		};
		const onPopupKey = (event) => {
			const step = navigationKey(event);
			if (step) {
				event.preventDefault();
				setActive(moveListSelection(visible(), activeId, step));
			} else if (event.key === "Enter") {
				event.preventDefault();
				if (activeId) pick(activeId);
			} else if (event.key === "Escape") {
				event.preventDefault();
				close();
				trigger.focus();
			} else if (
				props.searchable &&
				event.target !== search2 &&
				event.key.length === 1 &&
				!event.ctrlKey &&
				!event.metaKey
			) {
				search2.focus();
			}
		};
		const onSearchInput = () => {
			query2 = search2.value;
			paintOptions();
		};
		const onFocusOut = (event) => {
			if (
				closePopup &&
				!(event.relatedTarget instanceof Node && wrap.contains(event.relatedTarget))
			)
				close();
		};
		const paint2 = () => {
			setText(caption, props.label);
			caption.hidden = !props.label;
			const current = props.options.find((option) => option.id === props.value);
			setText(value, current?.label ?? props.placeholder ?? "Select");
			value.dataset.empty = current ? "false" : "true";
			trigger.disabled = Boolean(props.disabled);
			if (closePopup) paintOptions();
		};
		trigger.addEventListener("click", onTriggerClick);
		trigger.addEventListener("keydown", onTriggerKey);
		popup.addEventListener("keydown", onPopupKey);
		search2.addEventListener("input", onSearchInput);
		wrap.addEventListener("focusout", onFocusOut);
		paint2();
		return {
			update: (next) => {
				props = { ...props, ...next };
				paint2();
			},
			dispose: () => {
				close();
				trigger.removeEventListener("click", onTriggerClick);
				trigger.removeEventListener("keydown", onTriggerKey);
				popup.removeEventListener("keydown", onPopupKey);
				search2.removeEventListener("input", onSearchInput);
				wrap.removeEventListener("focusout", onFocusOut);
				wrap.remove();
			},
		};
	};

	// node_modules/.pnpm/@openchamber+sdk@2.12.0/node_modules/@openchamber/sdk/dist/ui/badge.js
	var applyTone = (node, tone2) => {
		setAttr(node, "data-tone", tone2 && tone2 !== "neutral" ? tone2 : null);
	};
	var mountBadge = (root2, initial) => {
		ensureStyle(UI_CSS);
		let props = initial;
		const node = el("span", "oc-sdk oc-sdk-badge");
		root2.append(node);
		const paint2 = () => {
			setText(node, props.label);
			applyTone(node, props.tone);
		};
		paint2();
		return {
			update: (next) => {
				props = { ...props, ...next };
				paint2();
			},
			dispose: () => {
				node.remove();
			},
		};
	};

	// node_modules/.pnpm/@openchamber+sdk@2.12.0/node_modules/@openchamber/sdk/dist/ui/list.js
	var listCount = 0;
	var mountList = (root2, initial) => {
		ensureStyle(UI_CSS);
		let props = initial;
		const uid = `oc-sdk-list-${(listCount += 1)}`;
		const list2 = el("div", "oc-sdk oc-sdk-list");
		list2.setAttribute("role", "listbox");
		list2.tabIndex = 0;
		root2.append(list2);
		let activeId = null;
		const rowId = (id) => `${uid}-${id}`;
		const setActive = (id) => {
			activeId = id;
			for (const row of Array.from(list2.children)) {
				if (row instanceof HTMLElement) {
					row.dataset.active = row.id === rowId(id ?? "") ? "true" : "false";
				}
			}
			setAttr(list2, "aria-activedescendant", id ? rowId(id) : null);
			list2.querySelector('[data-active="true"]')?.scrollIntoView({ block: "nearest" });
		};
		const span = (className, text) => {
			const node = el("span", className);
			node.textContent = text;
			return node;
		};
		const paint2 = () => {
			clearNode(list2);
			setAttr(list2, "aria-label", props.ariaLabel);
			if (props.items.length === 0) {
				list2.append(span("oc-sdk-list-empty", props.emptyText ?? "Nothing here"));
				setActive(null);
				return;
			}
			for (const item of props.items) {
				const row = button("oc-sdk-row");
				row.id = rowId(item.id);
				row.setAttribute("role", "option");
				row.setAttribute("aria-selected", item.id === props.selectedId ? "true" : "false");
				row.disabled = Boolean(item.disabled);
				row.tabIndex = -1;
				if (item.leading) row.append(span("oc-sdk-row-lead", item.leading));
				const main = el("span", "oc-sdk-row-main");
				main.append(span("oc-sdk-row-title", item.title));
				if (item.subtitle) main.append(span("oc-sdk-row-sub", item.subtitle));
				row.append(main);
				if (item.badge) {
					const badge2 = span("oc-sdk-badge", item.badge.label);
					applyTone(badge2, item.badge.tone);
					row.append(badge2);
				}
				if (item.meta) row.append(span("oc-sdk-row-meta", item.meta));
				row.addEventListener("click", () => props.onSelect(item.id));
				list2.append(row);
			}
			const stillThere = props.items.some((item) => item.id === activeId && !item.disabled);
			setActive(stillThere ? activeId : (props.selectedId ?? null));
		};
		const onKeyDown = (event) => {
			const step = navigationKey(event);
			if (step) {
				event.preventDefault();
				setActive(moveListSelection(props.items, activeId, step));
				return;
			}
			if ((event.key === "Enter" || event.key === " ") && activeId) {
				event.preventDefault();
				props.onSelect(activeId);
			}
		};
		list2.addEventListener("keydown", onKeyDown);
		paint2();
		return {
			update: (next) => {
				props = { ...props, ...next };
				paint2();
			},
			dispose: () => {
				list2.removeEventListener("keydown", onKeyDown);
				list2.remove();
			},
		};
	};

	// node_modules/.pnpm/@openchamber+sdk@2.12.0/node_modules/@openchamber/sdk/dist/ui/empty.js
	var mountEmpty = (root2, initial) => {
		ensureStyle(UI_CSS);
		let props = initial;
		const shell = el("div", "oc-sdk oc-sdk-empty");
		const title = el("h2", "oc-sdk-empty-title");
		const body = el("p", "oc-sdk-empty-body");
		const slot = el("div", "oc-sdk-empty-action");
		shell.append(title, body, slot);
		root2.append(shell);
		let action = null;
		const paint2 = () => {
			setText(title, props.title);
			setText(body, props.body);
			body.hidden = !props.body;
			slot.hidden = !props.action;
			if (!props.action) {
				action?.dispose();
				action = null;
				return;
			}
			const next = { label: props.action.label, onClick: props.action.onClick };
			if (action) {
				action.update(next);
			} else {
				action = mountButton(slot, { ...next, variant: "outline", size: "sm" });
			}
		};
		paint2();
		return {
			update: (next) => {
				props = { ...props, ...next };
				paint2();
			},
			dispose: () => {
				action?.dispose();
				action = null;
				shell.remove();
			},
		};
	};

	// node_modules/.pnpm/@openchamber+sdk@2.12.0/node_modules/@openchamber/sdk/dist/ui/banner.js
	var mountBanner = (root2, initial) => {
		ensureStyle(UI_CSS);
		let props = initial;
		const node = el("div", "oc-sdk oc-sdk-banner");
		const text = el("div", "oc-sdk-banner-text");
		const title = el("div", "oc-sdk-banner-title");
		const body = el("div", "oc-sdk-banner-body");
		const slot = el("div", "oc-sdk-banner-action");
		text.append(title, body);
		node.append(text, slot);
		root2.append(node);
		let action = null;
		const paint2 = () => {
			node.dataset.tone = props.tone;
			node.setAttribute(
				"role",
				props.tone === "error" || props.tone === "warning" ? "alert" : "status"
			);
			setText(title, props.title);
			setText(body, props.body);
			body.hidden = !props.body;
			slot.hidden = !props.action;
			if (!props.action) {
				action?.dispose();
				action = null;
				return;
			}
			const next = { label: props.action.label, onClick: props.action.onClick };
			if (action) {
				action.update(next);
			} else {
				action = mountButton(slot, { ...next, variant: "outline", size: "xs" });
			}
		};
		paint2();
		return {
			update: (next) => {
				props = { ...props, ...next };
				paint2();
			},
			dispose: () => {
				action?.dispose();
				action = null;
				node.remove();
			},
		};
	};

	// node_modules/.pnpm/@openchamber+sdk@2.12.0/node_modules/@openchamber/sdk/dist/ui/separator.js
	var mountSeparator = (root2, initial = {}) => {
		ensureStyle(UI_CSS);
		let props = initial;
		const node = el("div", "oc-sdk oc-sdk-separator");
		node.setAttribute("role", "separator");
		const label = el("span");
		node.append(label);
		root2.append(node);
		const paint2 = () => {
			setText(label, props.label);
			label.hidden = !props.label;
			node.dataset.labeled = props.label ? "true" : "false";
		};
		paint2();
		return {
			update: (next) => {
				props = { ...props, ...next };
				paint2();
			},
			dispose: () => {
				node.remove();
			},
		};
	};

	// logo.svg
	var logo_default =
		'<svg overflow="visible" viewBox="0 0 196.223 31.2864" fill="none" xmlns="http://www.w3.org/2000/svg">\n<path id="Vector" fill-rule="evenodd" clip-rule="evenodd" d="M126.699 8.30547C131.995 8.30547 135.36 11.02 135.48 15.1996H130.435C130.392 13.1515 128.957 12.0686 126.661 12.0686C124.365 12.0686 123.089 13.0732 123.089 14.744C123.089 16.1209 124.114 16.9981 126.165 17.2921L130.146 18.0025C134.127 18.6297 136.097 20.7171 136.097 24.1863C136.097 28.655 132.524 31.2864 126.945 31.2864C121.077 31.2864 117.63 28.361 117.63 24.0198H122.636V24.0146C122.68 26.1853 124.316 27.4792 126.945 27.4792C129.405 27.4792 130.845 26.4353 130.845 24.637C130.845 23.2993 130.026 22.4663 128.341 22.1723L124.114 21.3784C120.051 20.6679 118 18.6199 118 15.2389C118 10.8976 121.404 8.30549 126.699 8.30547ZM177.594 8.31506C181.04 8.31506 183.544 9.48626 184.733 11.1963C185.922 12.9064 186.375 14.5379 186.375 16.248V27.1896H189.249V30.8647H185.065C182.769 30.8647 181.907 30.0317 181.618 28.3167L181.575 27.4003H181.286C180.343 29.7377 177.594 31.2862 174.267 31.2862C170.002 31.2862 167.291 28.6548 167.291 24.4751C167.291 20.2955 170.329 17.625 175.211 17.6249H181.286V16.1648C181.286 13.6168 179.972 12.3674 177.348 12.3674C174.725 12.3674 173.367 13.4944 173.165 15.7092H168.158C168.529 10.9905 172.057 8.31508 177.594 8.31506ZM156.7 8.31036C162.116 8.31036 165.89 11.5297 166.549 16.4149H161.504C161.013 13.9111 159.126 12.5732 156.541 12.5732C153.301 12.5733 151.245 14.8275 151.245 18.1692V21.7216C151.245 25.0633 153.378 27.0233 156.541 27.0233C159.208 27.0233 161.095 25.4748 161.547 22.9709H166.588C165.972 28.1943 162.154 31.2816 156.575 31.2816C150.008 31.2816 146.07 26.896 146.07 19.835C146.07 16.2042 147.014 13.4014 148.944 11.3582C150.874 9.30998 153.46 8.31038 156.7 8.31036ZM37.7583 6.37505C41.2043 6.37505 44.4422 7.67224 46.88 10.0168C49.3175 12.3658 50.6588 15.4859 50.6588 18.8066C50.6588 22.1273 49.3175 25.2476 46.88 27.5966C44.4422 29.9457 41.2043 31.2381 37.7583 31.2381C33.956 31.2381 30.8061 29.9813 28.1324 27.4049C27.1751 26.4821 26.2731 25.3901 25.3296 23.9994C24.386 25.3901 23.4838 26.4821 22.5264 27.4049C19.8528 29.9857 16.7028 31.2381 12.9006 31.2381C9.45459 31.2381 6.21664 29.941 3.77897 27.5966C1.34134 25.2476 0 22.1273 0 18.8066C8.22433e-07 15.4859 1.34136 12.3658 3.77897 10.0168C6.21664 7.6678 9.45459 6.37505 12.9006 6.37505C16.7028 6.37505 19.8528 7.63219 22.5264 10.2085C23.4838 11.1312 24.386 12.2231 25.3296 13.6138C26.2731 12.2231 27.1751 11.1312 28.1324 10.2085C30.8061 7.62773 33.956 6.37505 37.7583 6.37505ZM66.4498 30.8649H61.1158V0.416494H66.4498V30.8649ZM83.7268 8.30547C88.6084 8.30553 91.2368 11.8139 91.2368 17.4537V30.8599H86.1096V17.9977C86.1096 14.4452 84.6318 12.6958 81.6373 12.6958C78.3157 12.6958 76.1781 15.3271 76.1781 19.2127V30.8649H71.0898V8.72686H75.562L76.1781 12.8183H76.5055C77.8582 9.93715 80.4869 8.30547 83.7268 8.30547ZM106.878 4.13544H101.337V8.73174H115.207V30.8649H110.118V12.9456H101.337V30.8649H96.2486V12.9456H92.1037V8.72686H96.2486V4.46887C96.2486 3.3419 96.3739 2.58719 96.8647 1.58761C97.3991 0.58313 98.7134 1.61281e-05 100.639 0H106.878V4.13544ZM143.567 30.8649H138.522V8.72686H143.567V30.8649ZM196.223 30.8649H191.178V0H196.223V30.8649ZM176.039 20.9275C173.742 20.9275 172.428 22.0154 172.428 23.5589V24.5632L172.423 24.5586C172.424 26.352 173.776 27.2728 175.913 27.2728C179.197 27.2728 181.291 25.1023 181.291 21.8879V20.9275H176.039ZM37.7536 11.6437C35.4131 11.6437 33.6323 12.3479 31.9856 13.9347C30.7274 15.1471 29.6913 16.7072 28.4515 18.8111C29.6913 20.9149 30.7274 22.4751 31.9856 23.6874C33.6323 25.2699 35.4085 25.9785 37.7536 25.9785C38.7341 25.9785 39.6917 25.7912 40.6029 25.4302C41.5095 25.0737 42.3237 24.5476 43.0175 23.8789C43.7113 23.206 44.2525 22.4261 44.6272 21.5523C45.0065 20.6743 45.196 19.7515 45.196 18.8066L45.1916 18.8111C45.1916 17.8661 44.9973 16.9434 44.6226 16.0698C44.2479 15.1962 43.7067 14.4118 43.0129 13.7432C42.3191 13.0746 41.5049 12.5487 40.5985 12.1876C39.6919 11.8266 38.7341 11.6437 37.7536 11.6437ZM12.9006 11.6392C10.944 11.6392 9.02897 12.4059 7.64131 13.7387C6.23518 15.0892 5.4628 16.8944 5.4628 18.8066C5.4628 20.7187 6.23516 22.5196 7.64131 23.8747C9.04284 25.2296 10.9116 25.9739 12.9006 25.9739C15.2411 25.9739 17.0221 25.2699 18.6688 23.683C19.9269 22.4705 20.9629 20.9105 22.2025 18.8066C20.9629 16.7027 19.9269 15.1426 18.6688 13.9302C17.0267 12.3479 15.2458 11.6392 12.9006 11.6392ZM115.207 5.59562H110.118V0H115.207V5.59562ZM143.567 5.59562H138.522V0H143.567V5.59562Z" fill="currentColor"/>\n</svg>\n';

	// panel/main.ts
	var host = connectHost();
	var root = document.querySelector("#root");
	var TOKEN_LOCATION = "Settings \u2192 Integrations \u2192 Infisical";
	var PROJECT_LOCATION = "Settings \u2192 Extensions \u2192 Infisical";
	var ENV_FILE = "~/.config/openchamber/environment.json";
	var connected = false;
	var projectId = "";
	var configuredEnvironment = "dev";
	var activeEnvironment = "dev";
	var secretPath = "/";
	var mappings = [];
	var mappingError = null;
	var ocProjects = [];
	var currentDirectory = null;
	var activeMapping = -1;
	var manualMapping = null;
	var secrets = [];
	var query = "";
	var selected = null;
	var status = { kind: "idle" };
	var busy = false;
	var generation = 0;
	var mounted = false;
	var confirmDelete = false;
	var newName = "";
	var newValue = "";
	var updateValue = "";
	var createName;
	var createValue;
	var updateField;
	var envNames = /* @__PURE__ */ new Set();
	var envError = null;
	var headerRoot = document.createElement("div");
	var statusRoot = document.createElement("div");
	var noticeRoot = document.createElement("div");
	var connectRoot = document.createElement("div");
	var toolbarRoot = document.createElement("div");
	var searchRoot = document.createElement("div");
	var listRoot = document.createElement("div");
	var detailRoot = document.createElement("div");
	var createRoot = document.createElement("div");
	var headerRow = document.createElement("div");
	headerRow.className = "row";
	var logoHost = document.createElement("div");
	logoHost.className = "logo grow";
	logoHost.innerHTML = logo_default;
	var badgeRoot = document.createElement("span");
	var refreshRoot = document.createElement("span");
	headerRow.append(logoHost, badgeRoot, refreshRoot);
	headerRoot.append(headerRow);
	var badge = mountBadge(badgeRoot, { label: "Not connected", tone: "neutral" });
	var refresh = mountButton(refreshRoot, {
		label: "Refresh",
		variant: "outline",
		size: "xs",
		onClick: () => void load(),
	});
	var search = mountSearchField(searchRoot, {
		value: "",
		placeholder: "Filter by name",
		onChange: (value) => {
			query = value;
			search.update({ value });
			paintList();
		},
	});
	var list = mountList(listRoot, {
		items: [],
		onSelect: (id) => {
			selected = id;
			confirmDelete = false;
			paintList();
			paintDetail();
		},
		emptyText: "No secrets",
		ariaLabel: "Infisical secrets",
	});
	var environmentSelect = null;
	var mappingSelect = null;
	var errorText2 = (error) => {
		if (error instanceof HostRequestError) return `${error.code}: ${error.message}`;
		return error instanceof Error ? error.message : String(error);
	};
	var api = async (method, path, options = {}) => {
		const result = await host.request({
			method,
			path,
			...(options.query ? { query: options.query } : {}),
			...(options.body === void 0 ? {} : { body: JSON.stringify(options.body) }),
		});
		if (result.status < 200 || result.status >= 300) {
			let detail = "";
			try {
				const parsed = JSON.parse(result.body);
				detail = [parsed.message, parsed.reqId ? `req ${parsed.reqId}` : ""]
					.filter(Boolean)
					.join(" \xB7 ");
			} catch {
				detail = "";
			}
			throw new Error(`Infisical answered ${result.status}${detail ? ` \xB7 ${detail}` : ""}`);
		}
		return result.body ? JSON.parse(result.body) : null;
	};
	var scope = () => ({ projectId, environment: activeEnvironment, secretPath });
	var parseMappings = (next) => {
		mappingError = null;
		const legacy = {
			label: "default",
			projectId: (next["project-id"] ?? "").trim(),
			environment: (next["environment"] ?? "").trim() || "dev",
			secretPath: (next["secret-path"] ?? "").trim() || "/",
		};
		const raw = (next["projects"] ?? "").trim();
		if (!raw) {
			mappings = [legacy];
		} else {
			try {
				const parsed = JSON.parse(raw);
				if (!Array.isArray(parsed)) throw new Error("expected a JSON array");
				mappings = parsed.map((entry, index) => {
					if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
						throw new Error(`entry ${index} is not an object`);
					}
					const m = entry;
					if (typeof m.projectId !== "string" || !m.projectId.trim()) {
						throw new Error(`entry ${index} needs a projectId string`);
					}
					return {
						match: typeof m.match === "string" && m.match.trim() ? m.match.trim() : void 0,
						label: typeof m.label === "string" && m.label.trim() ? m.label.trim() : void 0,
						projectId: m.projectId.trim(),
						environment:
							typeof m.environment === "string" && m.environment.trim()
								? m.environment.trim()
								: "dev",
						secretPath:
							typeof m.secretPath === "string" && m.secretPath.trim() ? m.secretPath.trim() : "/",
					};
				});
				if (legacy.projectId) mappings.push(legacy);
			} catch (error) {
				mappingError = error instanceof Error ? error.message : String(error);
				mappings = [legacy];
			}
		}
		if (manualMapping !== null && manualMapping >= mappings.length) manualMapping = null;
		applyActiveMapping();
	};
	var mappingMatches = (mapping, directory) => {
		if (!mapping.match) return false;
		const prefix = mapping.match.endsWith("/") ? mapping.match : `${mapping.match}/`;
		return directory === mapping.match || directory.startsWith(prefix);
	};
	var resolveMappingIndex = () => {
		const directory = currentDirectory;
		if (directory) {
			let best = -1;
			let bestLength = 0;
			mappings.forEach((mapping, index) => {
				if (
					mapping.match &&
					mapping.match.length > bestLength &&
					mappingMatches(mapping, directory)
				) {
					best = index;
					bestLength = mapping.match.length;
				}
			});
			if (best >= 0) return best;
		}
		if (manualMapping !== null) return manualMapping;
		const fallback = mappings.findIndex((mapping) => !mapping.match);
		return fallback >= 0 ? fallback : 0;
	};
	var applyActiveMapping = () => {
		const previous = activeMapping;
		activeMapping = resolveMappingIndex();
		const mapping = mappings[activeMapping];
		if (!mapping) return;
		projectId = mapping.projectId;
		configuredEnvironment = mapping.environment;
		secretPath = mapping.secretPath;
		if (previous !== activeMapping || !activeEnvironment) activeEnvironment = mapping.environment;
	};
	var readEnvironmentFile = async () => {
		try {
			const { content } = await host.readFile(ENV_FILE);
			const parsed = JSON.parse(content);
			if (!parsed || typeof parsed !== "object" || Array.isArray(parsed) || parsed.version !== 1) {
				throw new Error("environment.json has an unexpected shape; nothing was changed");
			}
			return parsed;
		} catch (error) {
			if (error instanceof HostRequestError && error.code === "NOT_FOUND") {
				return { version: 1 };
			}
			throw error;
		}
	};
	var refreshEnvNames = async () => {
		try {
			const document2 = await readEnvironmentFile();
			envNames = new Set(Object.keys(document2.user?.variables ?? {}));
			envError = null;
		} catch (error) {
			envNames = /* @__PURE__ */ new Set();
			envError = errorText2(error);
		}
		paintList();
		paintDetail();
	};
	var writeEnvironmentVariables = async (changes) => {
		const document2 = await readEnvironmentFile();
		const variables = { ...(document2.user?.variables ?? {}) };
		for (const [name, value] of Object.entries(changes)) {
			if (value === null) delete variables[name];
			else variables[name] = value;
		}
		const user = { ...(document2.user ?? {}) };
		if (Object.keys(variables).length > 0) user.variables = variables;
		else delete user.variables;
		const next = { ...document2, version: 1 };
		if (Object.keys(user).length > 0) next.user = user;
		else delete next.user;
		await host.writeFile(
			ENV_FILE,
			`${JSON.stringify(next, null, 2)}
`
		);
		envNames = new Set(Object.keys(variables));
		envError = null;
	};
	var setEnvVar = async () => {
		if (!selected) return;
		const name = selected;
		const ok = await mutate(`Set ${name} in environment variables`, async () => {
			const data = await api("GET", `/api/v4/secrets/${encodeURIComponent(name)}`, {
				query: { ...scope(), viewSecretValue: "true" },
			});
			const value = data?.secret?.secretValue;
			if (typeof value !== "string") throw new Error("Infisical returned no value");
			await writeEnvironmentVariables({ [name]: value });
		});
		if (ok) paint();
	};
	var removeEnvVar = async () => {
		if (!selected) return;
		const name = selected;
		const ok = await mutate(`Removed ${name} from environment variables`, () =>
			writeEnvironmentVariables({ [name]: null })
		);
		if (ok) paint();
	};
	var environmentOptions = () =>
		[.../* @__PURE__ */ new Set([configuredEnvironment, "dev", "staging", "prod"])]
			.filter(Boolean)
			.map((id) => ({ id, label: id }));
	var load = async () => {
		if (!connected || !projectId) {
			paint();
			return;
		}
		const current = ++generation;
		status = { kind: "loading" };
		paintStatus();
		try {
			const data = await api("GET", "/api/v4/secrets", {
				query: { ...scope(), viewSecretValue: "false", includeImports: "true" },
			});
			if (current !== generation) return;
			secrets = data?.secrets ?? [];
			if (selected && !secrets.some((secret) => secret.secretKey === selected)) {
				selected = null;
			}
			status = { kind: "ready", at: /* @__PURE__ */ new Date().toLocaleTimeString() };
		} catch (error) {
			if (current !== generation) return;
			secrets = [];
			status = { kind: "error", message: errorText2(error) };
		}
		paint();
	};
	var mutate = async (label, operation) => {
		if (busy) return false;
		busy = true;
		paintNotice();
		paintStatus();
		try {
			await operation();
			await host.toast({ kind: "success", message: label });
			return true;
		} catch (error) {
			status = { kind: "error", message: errorText2(error) };
			await host.toast({ kind: "error", message: `${label} failed: ${errorText2(error)}` });
			return false;
		} finally {
			busy = false;
			paintStatus();
			paintNotice();
		}
	};
	var createSecret = async () => {
		const name = newName.trim();
		if (!name || !newValue) return;
		const ok = await mutate(`Created ${name}`, () =>
			api("POST", `/api/v4/secrets/${encodeURIComponent(name)}`, {
				body: { projectId, environment: activeEnvironment, secretValue: newValue },
			})
		);
		if (!ok) return;
		newName = "";
		newValue = "";
		createName.update({ value: "" });
		createValue.update({ value: "" });
		selected = name;
		await load();
	};
	var updateSecret = async () => {
		if (!selected || !updateValue) return;
		const name = selected;
		const secret = secrets.find((item) => item.secretKey === name);
		const ok = await mutate(`Updated ${name}`, () =>
			api("PATCH", `/api/v4/secrets/${encodeURIComponent(name)}`, {
				body: {
					projectId,
					environment: activeEnvironment,
					secretPath: secret?.secretPath ?? secretPath,
					secretValue: updateValue,
				},
			})
		);
		if (!ok) return;
		updateValue = "";
		updateField.update({ value: "" });
		await load();
	};
	var deleteSecret = async () => {
		if (!selected || !confirmDelete) return;
		const name = selected;
		const secret = secrets.find((item) => item.secretKey === name);
		const ok = await mutate(`Deleted ${name}`, () =>
			api("DELETE", `/api/v4/secrets/${encodeURIComponent(name)}`, {
				query: {
					projectId,
					environment: activeEnvironment,
					secretPath: secret?.secretPath ?? secretPath,
				},
			})
		);
		if (!ok) return;
		selected = null;
		confirmDelete = false;
		await load();
	};
	var sendToChat = async (names) => {
		if (names.length === 0) return;
		await host.compose({
			text: `Update OpenChamber environment variables from Infisical (project ${projectId || "(set Project ID)"}, environment ${activeEnvironment}, path ${secretPath}): ${names.join(", ")}. Use the infisical skill. Ask for values only through the secret card, never in chat, and do not write environment.json directly.`,
		});
		await host.toast({ kind: "info", message: "Sent to the chat box" });
	};
	var setupSteps = () =>
		[
			"Connect Infisical:",
			`1. Open ${TOKEN_LOCATION} and connect an access token (a saved secret name works on the card).`,
			`2. Open ${PROJECT_LOCATION} and set the default Project ID, environment, and folder path.`,
			`3. For multiple OpenChamber projects, add a Projects JSON array in ${PROJECT_LOCATION}: [{"match":"/abs/project/dir","label":"work","projectId":"...","environment":"dev","secretPath":"/"}]. The panel follows the current OpenChamber project and picks the longest matching directory prefix; the default Project ID is the fallback.`,
			"4. Reload this panel.",
		].join("\n");
	var attachSecret = async (name) => {
		await host.attach({
			providerId: "infisical-secrets",
			id: name,
			title: name,
			url: "https://app.infisical.com",
		});
	};
	var paintStatus = () => {
		statusRoot.replaceChildren();
		badge.update({
			label: connected ? "Connected" : "Not connected",
			tone: connected ? "success" : "neutral",
		});
		refresh.update({ loading: busy || status.kind === "loading" });
		const ocProject = ocProjects.find((project) => project.directory === currentDirectory);
		mountBadge(statusRoot, {
			label: ocProject
				? `OC ${ocProject.name}`
				: currentDirectory
					? `OC ${currentDirectory}`
					: "OC none",
			tone: "neutral",
		});
		if (!connected || !projectId) return;
		if (status.kind === "loading") {
			mountBadge(statusRoot, { label: "Loading\u2026", tone: "info" });
			return;
		}
		if (status.kind === "error") {
			mountBanner(statusRoot, {
				tone: "error",
				title: "Infisical request failed",
				body: status.message,
			});
			return;
		}
		mountBadge(statusRoot, {
			label:
				status.kind === "ready"
					? `${secrets.length} secrets \xB7 ${activeEnvironment} \xB7 ${status.at}`
					: `${secrets.length} secrets \xB7 ${activeEnvironment}`,
			tone: "neutral",
		});
	};
	var paintNotice = () => {
		noticeRoot.replaceChildren();
		if (busy) mountBadge(noticeRoot, { label: "Working\u2026", tone: "info" });
	};
	var paintList = () => {
		const items = secrets
			.filter((secret) => secret.secretKey.toLowerCase().includes(query.trim().toLowerCase()))
			.sort((a, b) => a.secretKey.localeCompare(b.secretKey))
			.map((secret) => ({
				id: secret.secretKey,
				title: secret.secretKey,
				subtitle: [secret.secretPath || "/", secret.type].filter(Boolean).join(" \xB7 "),
				meta: secret.updatedAt ? new Date(secret.updatedAt).toLocaleDateString() : void 0,
				...(envNames.has(secret.secretKey) ? { badge: { label: "env", tone: "success" } } : {}),
			}));
		list.update({ items, selectedId: selected });
	};
	var paintDetail = () => {
		detailRoot.replaceChildren();
		confirmDelete = false;
		updateValue = "";
		if (!selected) {
			mountEmpty(detailRoot, {
				title: "Select a secret",
				body: "Its actions appear here. Values are never shown.",
			});
			return;
		}
		const secret = secrets.find((item) => item.secretKey === selected);
		const heading = document.createElement("div");
		heading.className = "row";
		const name = document.createElement("strong");
		name.textContent = selected;
		name.className = "grow mono";
		heading.append(name);
		mountBadge(heading, { label: `v${secret?.version ?? "?"}`, tone: "neutral" });
		mountBadge(heading, { label: activeEnvironment, tone: "info" });
		detailRoot.append(heading);
		const masked = document.createElement("div");
		masked.className = "masked mono";
		masked.textContent =
			"\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022 (hidden; the panel never reads values)";
		detailRoot.append(masked);
		const actions = document.createElement("div");
		actions.className = "row";
		mountButton(actions, {
			label: "Copy name",
			variant: "outline",
			size: "xs",
			onClick: () => void host.writeClipboard(selected ?? ""),
		});
		mountButton(actions, {
			label: "Attach to chat",
			variant: "outline",
			size: "xs",
			onClick: () => void attachSecret(selected ?? ""),
		});
		mountButton(actions, {
			label: "Send to chat for env",
			variant: "secondary",
			size: "xs",
			onClick: () => void sendToChat(selected ? [selected] : []),
		});
		detailRoot.append(actions);
		const envRow = document.createElement("div");
		envRow.className = "row";
		const inEnv = envNames.has(selected);
		mountBadge(envRow, {
			label: inEnv ? "in environment" : "not in environment",
			tone: inEnv ? "success" : "neutral",
		});
		mountButton(envRow, {
			label: inEnv ? "Remove from env vars" : "Set as env var",
			variant: inEnv ? "outline" : "secondary",
			size: "xs",
			onClick: () => void (inEnv ? removeEnvVar() : setEnvVar()),
		});
		detailRoot.append(envRow);
		const envHint = document.createElement("div");
		envHint.className = "muted";
		envHint.textContent =
			"Writes Settings \u2192 General \u2192 Environment variables. Restart OpenCode from Settings to apply.";
		detailRoot.append(envHint);
		if (envError) {
			mountBanner(detailRoot, {
				tone: "warning",
				title: "Environment file unavailable",
				body: envError,
			});
		}
		updateField = mountTextField(detailRoot, {
			label: "New value",
			value: "",
			password: true,
			onChange: (value) => {
				updateValue = value;
			},
		});
		mountButton(detailRoot, {
			label: "Update value",
			variant: "default",
			size: "sm",
			onClick: () => void updateSecret(),
		});
		mountSeparator(detailRoot, { label: "Danger" });
		mountButton(detailRoot, {
			label: confirmDelete ? `Confirm delete ${selected}` : "Delete secret",
			variant: "destructive",
			size: "sm",
			onClick: () => {
				if (!confirmDelete) {
					confirmDelete = true;
					paintDetail();
					return;
				}
				void deleteSecret();
			},
		});
	};
	var paintConnect = () => {
		connectRoot.replaceChildren();
		if (connected && projectId) return;
		mountBanner(connectRoot, {
			tone: connected ? "warning" : "info",
			title: connected ? "Project ID missing" : "Connect Infisical",
			body: connected
				? `Set the Project ID in ${PROJECT_LOCATION}.`
				: `Add an Infisical access token in ${TOKEN_LOCATION}, then set the Project ID.`,
		});
		const checkRow = (ok, text) => {
			const row = document.createElement("div");
			row.className = "check";
			const mark = document.createElement("span");
			mark.className = ok ? "mark ok" : "mark missing";
			mark.textContent = ok ? "\u2713" : "\u2717";
			const label = document.createElement("span");
			label.textContent = text;
			row.append(mark, label);
			return row;
		};
		const checklist = document.createElement("div");
		checklist.className = "checklist";
		checklist.append(
			checkRow(
				connected,
				connected ? "API token connected" : `API token missing \xB7 ${TOKEN_LOCATION}`
			),
			checkRow(
				Boolean(projectId),
				projectId
					? `Infisical project ${projectId}${mappings.length > 1 ? ` \xB7 ${mappings.length} routed projects` : ""}`
					: `Project ID missing \xB7 ${PROJECT_LOCATION}`
			),
			checkRow(true, `Environment ${activeEnvironment} \xB7 folder ${secretPath}`)
		);
		connectRoot.append(checklist);
		if (mappingError) {
			mountBanner(connectRoot, {
				tone: "error",
				title: "Projects JSON invalid; using the default project",
				body: mappingError,
			});
		}
		const actions = document.createElement("div");
		actions.className = "row";
		mountButton(actions, {
			label: "Copy setup steps",
			variant: "outline",
			size: "xs",
			onClick: () => void host.writeClipboard(setupSteps()),
		});
		mountButton(actions, {
			label: "Ask the agent for help",
			variant: "secondary",
			size: "xs",
			onClick: () =>
				void host.compose({
					text: `Help me connect the Infisical extension in OpenChamber. The panel says: ${connected ? "Project ID missing" : "Not connected"}. Walk me through ${connected ? PROJECT_LOCATION : `${TOKEN_LOCATION} and then ${PROJECT_LOCATION}`} without asking for secret values in chat.`,
				}),
		});
		connectRoot.append(actions);
	};
	var mappingOptions = () =>
		mappings.map((mapping, index) => ({
			id: String(index),
			label:
				mapping.label ??
				(mapping.match ? `${mapping.projectId} \xB7 ${mapping.match}` : mapping.projectId),
		}));
	var paintToolbar = () => {
		if (!mappingSelect) {
			mappingSelect = mountSelect(toolbarRoot, {
				label: "Infisical project",
				value: String(Math.max(activeMapping, 0)),
				options: mappingOptions(),
				onChange: (id) => {
					manualMapping = Number(id);
					applyActiveMapping();
					selected = null;
					void load();
				},
			});
		}
		if (!environmentSelect) {
			environmentSelect = mountSelect(toolbarRoot, {
				label: "Environment",
				value: activeEnvironment,
				options: environmentOptions(),
				onChange: (id) => {
					activeEnvironment = id;
					environmentSelect?.update({ value: id });
					selected = null;
					void load();
				},
			});
		}
		mappingSelect.update({ value: String(Math.max(activeMapping, 0)), options: mappingOptions() });
		environmentSelect.update({ value: activeEnvironment, options: environmentOptions() });
	};
	var paint = () => {
		paintStatus();
		paintNotice();
		const ready = connected && Boolean(projectId);
		connectRoot.hidden = ready;
		toolbarRoot.hidden = !ready;
		searchRoot.hidden = !ready;
		listRoot.hidden = !ready;
		detailRoot.hidden = !ready;
		createRoot.hidden = !ready;
		if (!ready) {
			paintConnect();
			return;
		}
		paintToolbar();
		paintList();
		paintDetail();
	};
	var mountCreate = () => {
		createRoot.replaceChildren();
		createName = mountTextField(createRoot, {
			label: "New secret name",
			value: newName,
			mono: true,
			placeholder: "API_KEY",
			onChange: (value) => {
				newName = value;
			},
		});
		createValue = mountTextField(createRoot, {
			label: "Value",
			value: newValue,
			password: true,
			placeholder: "Never shown again",
			onChange: (value) => {
				newValue = value;
			},
		});
		mountButton(createRoot, {
			label: "Create secret",
			variant: "default",
			size: "sm",
			onClick: () => void createSecret(),
		});
	};
	var subscribed = false;
	var applySettings = (next) => {
		parseMappings(next);
		selected = null;
		void load();
	};
	var subscribeWorkspace = () => {
		if (subscribed) return;
		subscribed = true;
		void host
			.listProjects()
			.then((snapshot) => {
				ocProjects = snapshot.projects;
				paintStatus();
			})
			.catch(() => {});
		void host.onProjects((snapshot) => {
			ocProjects = snapshot.projects;
			paintStatus();
		});
		host.onDirectory((directory) => {
			currentDirectory = directory;
			manualMapping = null;
			applyActiveMapping();
			selected = null;
			void load();
		});
	};
	host.onReady((ctx) => {
		applyHostReady(ctx, document.documentElement);
		currentDirectory = ctx.directory;
		connected = ctx.connection.connected;
		applySettings(ctx.settings);
		subscribeWorkspace();
		if (mounted) return;
		mounted = true;
		root.append(
			headerRoot,
			statusRoot,
			noticeRoot,
			connectRoot,
			toolbarRoot,
			searchRoot,
			listRoot,
			detailRoot,
			createRoot
		);
		mountCreate();
		paint();
		void refreshEnvNames();
	});
	host.onConnection((connection) => {
		const changed = connection.connected !== connected;
		connected = connection.connected;
		if (changed) void load();
		else paint();
	});
	host.onSettings((next) => {
		applySettings(next);
	});
})();
