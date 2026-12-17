import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { autoCompactionEnabled, expiryLeadMs, loadConfig } from "../config.ts";

test("settings: compacting before expiry is on by default, a byte-order mark is allowed, unknown keys fail, and Pi's compaction switch is read project over global", () => {
	const dir = mkdtempSync(join(tmpdir(), "pcc-config-"));
	const settings = join(dir, "settings.json");
	const project = join(dir, "project");
	process.env.PI_CODING_AGENT_DIR = dir;
	try {
		assert.equal(loadConfig().compactBeforeExpiry, true);
		writeFileSync(settings, String.fromCharCode(0xfeff) + JSON.stringify({ cachedCompaction: { compactBeforeExpiry: false }, compaction: { enabled: false } }));
		assert.equal(loadConfig().compactBeforeExpiry, false);
		assert.equal(autoCompactionEnabled(undefined), false);
		writeFileSync(settings, JSON.stringify({ cachedCompaction: { compactBeforeExpiryy: true } }));
		assert.throws(loadConfig, /unknown keys: compactBeforeExpiryy/);
		assert.equal(autoCompactionEnabled(undefined), true);
		mkdirSync(join(project, ".pi"), { recursive: true });
		writeFileSync(join(project, ".pi", "settings.json"), JSON.stringify({ compaction: { enabled: false } }));
		assert.equal(autoCompactionEnabled(project), false);
		writeFileSync(settings, JSON.stringify({ compaction: { enabled: false } }));
		writeFileSync(join(project, ".pi", "settings.json"), JSON.stringify({ compaction: { enabled: true } }));
		assert.equal(autoCompactionEnabled(project), true);
	} finally {
		delete process.env.PI_CODING_AGENT_DIR;
		rmSync(dir, { recursive: true });
	}
});

test("settings: the lead before expiry is 20 s by default, takes whole seconds, and falls back to 20 s when the cache is not longer than the lead", () => {
	const dir = mkdtempSync(join(tmpdir(), "pcc-config-"));
	const settings = join(dir, "settings.json");
	process.env.PI_CODING_AGENT_DIR = dir;
	try {
		assert.equal(loadConfig().expiryLeadSeconds, 20);
		writeFileSync(settings, JSON.stringify({ cachedCompaction: { minContextTokens: 0 } }));
		assert.equal(loadConfig().expiryLeadSeconds, 20);
		writeFileSync(settings, JSON.stringify({ cachedCompaction: { expiryLeadSeconds: 2100 } }));
		const config = loadConfig();
		assert.equal(config.expiryLeadSeconds, 2100);
		assert.equal(expiryLeadMs(config, 3_600_000), 2_100_000);
		assert.equal(expiryLeadMs(config, 2_100_000), 20_000);
		assert.equal(expiryLeadMs(config, 300_000), 20_000);
		for (const bad of [0, -5, 1.5, "60", null]) {
			writeFileSync(settings, JSON.stringify({ cachedCompaction: { expiryLeadSeconds: bad } }));
			assert.throws(loadConfig, /expiryLeadSeconds .* must be a whole number of seconds, at least 1/);
		}
	} finally {
		delete process.env.PI_CODING_AGENT_DIR;
		rmSync(dir, { recursive: true });
	}
});
