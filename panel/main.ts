import { connectHost, HostRequestError, type GuestProject } from "@openchamber/sdk";
import {
	applyHostReady,
	mountBadge,
	mountBanner,
	mountButton,
	mountEmpty,
	mountList,
	mountSearchField,
	mountSelect,
	mountSeparator,
	mountTextField,
	type TextFieldHandle,
} from "@openchamber/sdk/ui";
import logo from "../logo.svg";

type Secret = {
	secretKey: string;
	secretPath?: string;
	version?: number;
	updatedAt?: string;
	environment?: string;
	type?: string;
};

type ProjectMapping = {
	match?: string;
	label?: string;
	projectId: string;
	environment: string;
	secretPath: string;
};

type Status =
	| { kind: "idle" }
	| { kind: "loading" }
	| { kind: "ready"; at: string }
	| { kind: "error"; message: string };

type EnvironmentDocument = {
	version: 1;
	user?: {
		variables?: Record<string, string>;
		secrets?: Record<string, string>;
	};
	projects?: Record<
		string,
		{
			variables?: Record<string, string>;
			command?: string;
			secrets?: Record<string, string>;
			agents?: false;
		}
	>;
};

const host = connectHost();
const root = document.querySelector("#root")!;
const TOKEN_LOCATION = "Settings → Integrations → Infisical";
const PROJECT_LOCATION = "Settings → Extensions → Infisical";
const ENV_FILE = "~/.config/openchamber/environment.json";

let connected = false;
let projectId = "";
let configuredEnvironment = "dev";
let activeEnvironment = "dev";
let secretPath = "/";
let mappings: ProjectMapping[] = [];
let mappingError: string | null = null;
let ocProjects: GuestProject[] = [];
let currentDirectory: string | null = null;
let activeMapping = -1;
let manualMapping: number | null = null;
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
let envNames = new Set<string>();
let envError: string | null = null;

const headerRoot = document.createElement("div");
const statusRoot = document.createElement("div");
const noticeRoot = document.createElement("div");
const connectRoot = document.createElement("div");
const toolbarRoot = document.createElement("div");
const searchRoot = document.createElement("div");
const listRoot = document.createElement("div");
const detailRoot = document.createElement("div");
const createRoot = document.createElement("div");

const headerRow = document.createElement("div");
headerRow.className = "row";
const logoHost = document.createElement("div");
logoHost.className = "logo grow";
logoHost.innerHTML = logo;
const badgeRoot = document.createElement("span");
const refreshRoot = document.createElement("span");
headerRow.append(logoHost, badgeRoot, refreshRoot);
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

let environmentSelect: ReturnType<typeof mountSelect> | null = null;
let mappingSelect: ReturnType<typeof mountSelect> | null = null;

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

const scope = () => ({ projectId, environment: activeEnvironment, secretPath });

const parseMappings = (next: Record<string, string>): void => {
	mappingError = null;
	const legacy: ProjectMapping = {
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
			const parsed: unknown = JSON.parse(raw);
			if (!Array.isArray(parsed)) throw new Error("expected a JSON array");
			mappings = parsed.map((entry, index) => {
				if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
					throw new Error(`entry ${index} is not an object`);
				}
				const m = entry as Record<string, unknown>;
				if (typeof m.projectId !== "string" || !m.projectId.trim()) {
					throw new Error(`entry ${index} needs a projectId string`);
				}
				return {
					match: typeof m.match === "string" && m.match.trim() ? m.match.trim() : undefined,
					label: typeof m.label === "string" && m.label.trim() ? m.label.trim() : undefined,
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

const mappingMatches = (mapping: ProjectMapping, directory: string): boolean => {
	if (!mapping.match) return false;
	const prefix = mapping.match.endsWith("/") ? mapping.match : `${mapping.match}/`;
	return directory === mapping.match || directory.startsWith(prefix);
};

const resolveMappingIndex = (): number => {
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

const applyActiveMapping = (): void => {
	const previous = activeMapping;
	activeMapping = resolveMappingIndex();
	const mapping = mappings[activeMapping];
	if (!mapping) return;
	projectId = mapping.projectId;
	configuredEnvironment = mapping.environment;
	secretPath = mapping.secretPath;
	if (previous !== activeMapping || !activeEnvironment) activeEnvironment = mapping.environment;
};

const readEnvironmentFile = async (): Promise<EnvironmentDocument> => {
	try {
		const { content } = await host.readFile(ENV_FILE);
		const parsed = JSON.parse(content) as EnvironmentDocument;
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

const refreshEnvNames = async (): Promise<void> => {
	try {
		const document = await readEnvironmentFile();
		envNames = new Set(Object.keys(document.user?.variables ?? {}));
		envError = null;
	} catch (error) {
		envNames = new Set();
		envError = errorText(error);
	}
	paintList();
	paintDetail();
};

const writeEnvironmentVariables = async (changes: Record<string, string | null>): Promise<void> => {
	const document = await readEnvironmentFile();
	const variables = { ...(document.user?.variables ?? {}) };
	for (const [name, value] of Object.entries(changes)) {
		if (value === null) delete variables[name];
		else variables[name] = value;
	}
	const user = { ...(document.user ?? {}) };
	if (Object.keys(variables).length > 0) user.variables = variables;
	else delete user.variables;
	const next: EnvironmentDocument = { ...document, version: 1 };
	if (Object.keys(user).length > 0) next.user = user;
	else delete next.user;
	await host.writeFile(ENV_FILE, `${JSON.stringify(next, null, 2)}\n`);
	envNames = new Set(Object.keys(variables));
	envError = null;
};

const setEnvVar = async (): Promise<void> => {
	if (!selected) return;
	const name = selected;
	const ok = await mutate(`Set ${name} in environment variables`, async () => {
		const data = (await api("GET", `/api/v4/secrets/${encodeURIComponent(name)}`, {
			query: { ...scope(), viewSecretValue: "true" },
		})) as { secret?: { secretValue?: string } } | null;
		const value = data?.secret?.secretValue;
		if (typeof value !== "string") throw new Error("Infisical returned no value");
		await writeEnvironmentVariables({ [name]: value });
	});
	if (ok) paint();
};

const removeEnvVar = async (): Promise<void> => {
	if (!selected) return;
	const name = selected;
	const ok = await mutate(`Removed ${name} from environment variables`, () =>
		writeEnvironmentVariables({ [name]: null })
	);
	if (ok) paint();
};

const environmentOptions = (): Array<{ id: string; label: string }> =>
	[...new Set([configuredEnvironment, "dev", "staging", "prod"])]
		.filter(Boolean)
		.map((id) => ({ id, label: id }));

const load = async (): Promise<void> => {
	if (!connected || !projectId) {
		paint();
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
		secrets = [];
		status = { kind: "error", message: errorText(error) };
	}
	paint();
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

const updateSecret = async (): Promise<void> => {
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

const deleteSecret = async (): Promise<void> => {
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

const sendToChat = async (names: string[]): Promise<void> => {
	if (names.length === 0) return;
	await host.compose({
		text: `Update OpenChamber environment variables from Infisical (project ${projectId || "(set Project ID)"}, environment ${activeEnvironment}, path ${secretPath}): ${names.join(", ")}. Use the infisical skill. Ask for values only through the secret card, never in chat, and do not write environment.json directly.`,
	});
	await host.toast({ kind: "info", message: "Sent to the chat box" });
};

const setupSteps = (): string =>
	[
		"Connect Infisical:",
		`1. Open ${TOKEN_LOCATION} and connect an access token (a saved secret name works on the card).`,
		`2. Open ${PROJECT_LOCATION} and set the default Project ID, environment, and folder path.`,
		`3. For multiple OpenChamber projects, add a Projects JSON array in ${PROJECT_LOCATION}: [{"match":"/abs/project/dir","label":"work","projectId":"...","environment":"dev","secretPath":"/"}]. The panel follows the current OpenChamber project and picks the longest matching directory prefix; the default Project ID is the fallback.`,
		"4. Reload this panel.",
	].join("\n");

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
				? `${secrets.length} secrets · ${activeEnvironment} · ${status.at}`
				: `${secrets.length} secrets · ${activeEnvironment}`,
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
			subtitle: [secret.secretPath || "/", secret.type].filter(Boolean).join(" · "),
			meta: secret.updatedAt ? new Date(secret.updatedAt).toLocaleDateString() : undefined,
			...(envNames.has(secret.secretKey)
				? { badge: { label: "env", tone: "success" as const } }
				: {}),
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
	mountBadge(heading, { label: activeEnvironment, tone: "info" });
	detailRoot.append(heading);

	const masked = document.createElement("div");
	masked.className = "masked mono";
	masked.textContent = "•••••••• (hidden; the panel never reads values)";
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
		"Writes Settings → General → Environment variables. Restart OpenCode from Settings to apply.";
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

const paintConnect = (): void => {
	connectRoot.replaceChildren();
	if (connected && projectId) return;
	mountBanner(connectRoot, {
		tone: connected ? "warning" : "info",
		title: connected ? "Project ID missing" : "Connect Infisical",
		body: connected
			? `Set the Project ID in ${PROJECT_LOCATION}.`
			: `Add an Infisical access token in ${TOKEN_LOCATION}, then set the Project ID.`,
	});
	const checkRow = (ok: boolean, text: string): HTMLElement => {
		const row = document.createElement("div");
		row.className = "check";
		const mark = document.createElement("span");
		mark.className = ok ? "mark ok" : "mark missing";
		mark.textContent = ok ? "✓" : "✗";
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
			connected ? "API token connected" : `API token missing · ${TOKEN_LOCATION}`
		),
		checkRow(
			Boolean(projectId),
			projectId
				? `Infisical project ${projectId}${mappings.length > 1 ? ` · ${mappings.length} routed projects` : ""}`
				: `Project ID missing · ${PROJECT_LOCATION}`
		),
		checkRow(true, `Environment ${activeEnvironment} · folder ${secretPath}`)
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

const mappingOptions = (): Array<{ id: string; label: string }> =>
	mappings.map((mapping, index) => ({
		id: String(index),
		label:
			mapping.label ??
			(mapping.match ? `${mapping.projectId} · ${mapping.match}` : mapping.projectId),
	}));

const paintToolbar = (): void => {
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

const paint = (): void => {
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

let subscribed = false;

const applySettings = (next: Record<string, string>): void => {
	parseMappings(next);
	selected = null;
	void load();
};

const subscribeWorkspace = (): void => {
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
