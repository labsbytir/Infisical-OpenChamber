import { connectHost, HostRequestError } from "@openchamber/sdk";
import {
	applyHostReady,
	mountBadge,
	mountBanner,
	mountButton,
	mountEmpty,
	mountList,
	mountSearchField,
	mountSeparator,
	mountTextField,
	type TextFieldHandle,
} from "@openchamber/sdk/ui";

type Secret = {
	secretKey: string;
	secretPath?: string;
	version?: number;
	updatedAt?: string;
	environment?: string;
};

type Status =
	| { kind: "idle" }
	| { kind: "loading" }
	| { kind: "ready"; at: string }
	| { kind: "error"; message: string };

const host = connectHost();
const root = document.querySelector("#root")!;

let connected = false;
let projectId = "";
let environment = "dev";
let secretPath = "/";
let secrets: Secret[] = [];
let query = "";
let selected: string | null = null;
let status: Status = { kind: "idle" };
let busy = false;
let generation = 0;
let mounted = false;
let confirmDelete = false;
let newName = "";
let newValue = "";
let updateValue = "";
let createName: TextFieldHandle;
let createValue: TextFieldHandle;
let updateField: TextFieldHandle;

const headerRoot = document.createElement("div");
const statusRoot = document.createElement("div");
const noticeRoot = document.createElement("div");
const searchRoot = document.createElement("div");
const listRoot = document.createElement("div");
const detailRoot = document.createElement("div");
const createRoot = document.createElement("div");

const headerRow = document.createElement("div");
headerRow.className = "row";
const title = document.createElement("strong");
title.textContent = "Infisical";
title.className = "grow";
const badgeRoot = document.createElement("span");
const refreshRoot = document.createElement("span");
headerRow.append(title, badgeRoot, refreshRoot);
headerRoot.append(headerRow);

const badge = mountBadge(badgeRoot, { label: "Not connected", tone: "neutral" });
const refresh = mountButton(refreshRoot, {
	label: "Refresh",
	variant: "outline",
	size: "xs",
	onClick: () => void load(),
});

const search = mountSearchField(searchRoot, {
	value: "",
	placeholder: "Filter by name",
	onChange: (value) => {
		query = value;
		search.update({ value });
		paintList();
	},
});

const list = mountList(listRoot, {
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

const errorText = (error: unknown): string => {
	if (error instanceof HostRequestError) return `${error.code}: ${error.message}`;
	return error instanceof Error ? error.message : String(error);
};

const api = async (
	method: "GET" | "POST" | "PATCH" | "DELETE",
	path: string,
	options: { query?: Record<string, string>; body?: unknown } = {}
): Promise<unknown> => {
	const result = await host.request({
		method,
		path,
		...(options.query ? { query: options.query } : {}),
		...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }),
	});
	if (result.status < 200 || result.status >= 300) {
		let detail = "";
		try {
			const parsed = JSON.parse(result.body) as { message?: string; reqId?: string };
			detail = [parsed.message, parsed.reqId ? `req ${parsed.reqId}` : ""]
				.filter(Boolean)
				.join(" · ");
		} catch {
			detail = "";
		}
		throw new Error(`Infisical answered ${result.status}${detail ? ` · ${detail}` : ""}`);
	}
	return result.body ? (JSON.parse(result.body) as unknown) : null;
};

const scope = () => ({ projectId, environment, secretPath });

const load = async (): Promise<void> => {
	if (!connected || !projectId) {
		paintStatus();
		return;
	}
	const current = ++generation;
	status = { kind: "loading" };
	paintStatus();
	try {
		const data = (await api("GET", "/api/v4/secrets", {
			query: { ...scope(), viewSecretValue: "false", includeImports: "true" },
		})) as { secrets?: Secret[] } | null;
		if (current !== generation) return;
		secrets = data?.secrets ?? [];
		if (selected && !secrets.some((secret) => secret.secretKey === selected)) {
			selected = null;
		}
		status = { kind: "ready", at: new Date().toLocaleTimeString() };
	} catch (error) {
		if (current !== generation) return;
		status = { kind: "error", message: errorText(error) };
	}
	paintAll();
};

const mutate = async (label: string, operation: () => Promise<unknown>): Promise<boolean> => {
	if (busy) return false;
	busy = true;
	paintNotice();
	paintStatus();
	try {
		await operation();
		await host.toast({ kind: "success", message: label });
		return true;
	} catch (error) {
		status = { kind: "error", message: errorText(error) };
		await host.toast({ kind: "error", message: `${label} failed: ${errorText(error)}` });
		return false;
	} finally {
		busy = false;
		paintStatus();
		paintNotice();
	}
};

const createSecret = async (): Promise<void> => {
	const name = newName.trim();
	if (!name || !newValue) return;
	const ok = await mutate(`Created ${name}`, () =>
		api("POST", `/api/v4/secrets/${encodeURIComponent(name)}`, {
			body: { projectId, environment, secretValue: newValue },
		})
	);
	if (!ok) return;
	newName = "";
	newValue = "";
	createName.update({ value: "" });
	createValue.update({ value: "" });
	selected = name;
	await load();
	paintDetail();
};

const updateSecret = async (): Promise<void> => {
	if (!selected || !updateValue) return;
	const name = selected;
	const secret = secrets.find((item) => item.secretKey === name);
	const ok = await mutate(`Updated ${name}`, () =>
		api("PATCH", `/api/v4/secrets/${encodeURIComponent(name)}`, {
			body: {
				projectId,
				environment,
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

const deleteSecret = async (): Promise<void> => {
	if (!selected || !confirmDelete) return;
	const name = selected;
	const secret = secrets.find((item) => item.secretKey === name);
	const ok = await mutate(`Deleted ${name}`, () =>
		api("DELETE", `/api/v4/secrets/${encodeURIComponent(name)}`, {
			query: { projectId, environment, secretPath: secret?.secretPath ?? secretPath },
		})
	);
	if (!ok) return;
	selected = null;
	confirmDelete = false;
	await load();
	paintDetail();
};

const sendToChat = async (names: string[]): Promise<void> => {
	if (names.length === 0) return;
	await host.compose({
		text: `Update OpenChamber environment variables from Infisical (project ${projectId || "(set Project ID)"}, environment ${environment}, path ${secretPath}): ${names.join(", ")}. Use the infisical skill. Ask for values only through the secret card, never in chat, and do not write environment.json directly.`,
	});
	await host.toast({ kind: "info", message: "Sent to the chat box" });
};

const attachSecret = async (name: string): Promise<void> => {
	await host.attach({
		providerId: "infisical-secrets",
		id: name,
		title: name,
		url: "https://app.infisical.com",
	});
};

const paintStatus = (): void => {
	statusRoot.replaceChildren();
	badge.update({
		label: connected ? "Connected" : "Not connected",
		tone: connected ? "success" : "neutral",
	});
	refresh.update({ loading: busy || status.kind === "loading" });

	if (!connected) return;
	if (!projectId) {
		mountBanner(statusRoot, {
			tone: "warning",
			title: "Project ID missing",
			body: "Open Settings → Integrations → Infisical and set the Project ID.",
		});
		return;
	}
	if (status.kind === "loading") {
		mountBadge(statusRoot, { label: "Loading…", tone: "info" });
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
				? `${secrets.length} secrets · ${status.at}`
				: `${secrets.length} secrets`,
		tone: "neutral",
	});
};

const paintNotice = (): void => {
	noticeRoot.replaceChildren();
	if (busy) mountBadge(noticeRoot, { label: "Working…", tone: "info" });
};

const paintList = (): void => {
	const items = secrets
		.filter((secret) => secret.secretKey.toLowerCase().includes(query.trim().toLowerCase()))
		.sort((a, b) => a.secretKey.localeCompare(b.secretKey))
		.map((secret) => ({
			id: secret.secretKey,
			title: secret.secretKey,
			subtitle: secret.secretPath ?? undefined,
			meta: secret.updatedAt ? new Date(secret.updatedAt).toLocaleDateString() : undefined,
		}));
	list.update({ items, selectedId: selected });
};

const paintDetail = (): void => {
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
	detailRoot.append(heading);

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

const paintAll = (): void => {
	paintStatus();
	paintNotice();
	paintList();
	paintDetail();
};

const mountCreate = (): void => {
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

host.onReady((ctx) => {
	applyHostReady(ctx, document.documentElement);
	if (mounted) return;
	mounted = true;
	root.append(headerRoot, statusRoot, noticeRoot, searchRoot, listRoot, detailRoot, createRoot);
	mountCreate();
	paintAll();
});

host.onConnection((connection) => {
	const changed = connection.connected !== connected;
	connected = connection.connected;
	if (changed) void load();
	else paintStatus();
});

host.onSettings((next) => {
	projectId = (next["project-id"] ?? "").trim();
	environment = (next["environment"] ?? "").trim() || "dev";
	secretPath = (next["secret-path"] ?? "").trim() || "/";
	void load();
});
