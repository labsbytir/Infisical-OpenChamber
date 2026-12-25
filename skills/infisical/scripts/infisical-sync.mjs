#!/usr/bin/env node
// Syncs secrets between the environment and Infisical without printing values.
// Usage: names | push <NAME...> | run -- <command...>
import { spawn } from "node:child_process";

const host = (process.env.INFISICAL_HOST_URL ?? "https://app.infisical.com").replace(/\/$/, "");
const token = process.env.INFISICAL_TOKEN;
const projectId = process.env.INFISICAL_PROJECT_ID;
const environment = process.env.INFISICAL_ENVIRONMENT ?? "dev";
const secretPath = process.env.INFISICAL_SECRET_PATH ?? "/";

function fail(message) {
	console.error(message);
	process.exit(1);
}

if (!token) fail("INFISICAL_TOKEN is not set");
if (!projectId) fail("INFISICAL_PROJECT_ID is not set");

const headers = { Accept: "application/json", Authorization: `Bearer ${token}` };

async function request(path, init = {}) {
	const response = await fetch(`${host}${path}`, {
		...init,
		headers: {
			...headers,
			...(init.body === undefined ? {} : { "Content-Type": "application/json" }),
			...init.headers,
		},
	});
	const text = await response.text();
	let body = null;
	try {
		body = text ? JSON.parse(text) : null;
	} catch {
		body = null;
	}
	return { response, body };
}

async function list() {
	const query = new URLSearchParams({
		projectId,
		environment,
		secretPath,
		viewSecretValue: "true",
	});
	const { response, body } = await request(`/api/v4/secrets?${query}`);
	if (!response.ok) {
		const reqId = body?.reqId ? `, reqId ${body.reqId}` : "";
		fail(`Infisical list failed (HTTP ${response.status}${reqId})`);
	}
	return body?.secrets ?? [];
}

const [command, ...args] = process.argv.slice(2);

if (command === "names") {
	for (const secret of await list()) console.log(secret.secretKey);
} else if (command === "push") {
	if (args.length === 0) fail("usage: push <NAME...>");
	const existing = new Set((await list()).map((secret) => secret.secretKey));
	for (const name of args) {
		const value = process.env[name];
		if (value === undefined) {
			console.log(`${name}: skipped (not in environment)`);
			continue;
		}
		const isExisting = existing.has(name);
		const body = isExisting
			? { projectId, environment, secretPath, secretValue: value }
			: { projectId, environment, secretValue: value };
		const { response, body: result } = await request(
			`/api/v4/secrets/${encodeURIComponent(name)}`,
			{
				method: isExisting ? "PATCH" : "POST",
				body: JSON.stringify(body),
			}
		);
		if (!response.ok) {
			const reqId = result?.reqId ? `, reqId ${result.reqId}` : "";
			fail(`${name}: failed (HTTP ${response.status}${reqId})`);
		}
		console.log(`${name}: ${isExisting ? "updated" : "created"}`);
	}
} else if (command === "run") {
	const separator = args.indexOf("--");
	const childArgs = separator >= 0 ? args.slice(separator + 1) : args;
	if (childArgs.length === 0) fail("usage: run -- <command...>");
	const childEnv = { ...process.env };
	for (const secret of await list()) childEnv[secret.secretKey] = secret.secretValue;
	const child = spawn(childArgs[0], childArgs.slice(1), { env: childEnv, stdio: "inherit" });
	child.on("exit", (code, signal) => process.exit(signal ? 1 : (code ?? 1)));
} else {
	fail("usage: names | push <NAME...> | run -- <command...>");
}
