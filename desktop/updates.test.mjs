import { test } from "node:test";
import assert from "node:assert/strict";
import { releaseChecker, selectRelease } from "./updates.mjs";

const release = (tag_name, extra) => ({
	tag_name,
	draft: false,
	prerelease: false,
	...extra,
});

test("compare all three version components numerically, accepting the v prefix", () => {
	const versions = [release("v0.9.9"), release("0.10.0"), release("v0.5.13")];
	assert.deepEqual(selectRelease(versions, "0.9.9"), {
		status: "available",
		tag: "0.10.0",
	});
	assert.equal(selectRelease(versions, "0.10.0").status, "current");
	assert.equal(selectRelease(versions, "1.0.0").status, "current");
	assert.equal(
		selectRelease([release("v1.0.12")], "1.0.9").status,
		"available",
	);
	assert.equal(
		selectRelease([release("v1.0.0")], "0.99.99").status,
		"available",
	);
});

test("empty feeds, drafts and previews do not announce an update", () => {
	assert.equal(selectRelease([], "0.4.0").status, "empty");
	const items = [
		release("v5.0.0", { draft: true }),
		release("v4.0.0", { prerelease: true }),
		release("3.0.0-beta.3"),
		release("2.0.0/../main"),
		release("v1.0.0?next=evil"),
		release(null),
	];
	assert.equal(selectRelease(items, "0.4.0").status, "empty");
	assert.throws(() => selectRelease({ message: "error" }, "0.4.0"));
});

test("deduplicate checks and open only the verified tag, ignoring external URLs", async () => {
	const urls = [];
	let calls = 0;
	const checker = releaseChecker(
		"0.4.0",
		(url) => urls.push(url),
		async (url, options) => {
			calls++;
			assert.equal(
				url,
				"https://api.github.com/repos/shkregal/sawnic/releases?per_page=50",
			);
			assert.equal(options.redirect, "error");
			assert.equal(options.headers.Authorization, undefined);
			return Response.json(
				calls === 1
					? [release("v0.5.0", { html_url: "https://example.org/" })]
					: [],
			);
		},
	);
	assert.throws(() => checker.open());
	await Promise.all([checker.check(), checker.check()]);
	assert.equal(calls, 1);
	await checker.open();
	assert.deepEqual(urls, [
		"https://github.com/shkregal/sawnic/releases/tag/v0.5.0",
	]);
	await checker.check();
	assert.throws(() => checker.open());
});

test("offline and rate limited requests can be retried", async () => {
	let count = 0;
	const checker = releaseChecker(
		"0.4.0",
		() => {},
		async () => {
			if (++count === 1) throw new Error("offline");
			if (count === 2) return new Response(null, { status: 403 });
			return Response.json([release("v0.4.0")]);
		},
	);
	await assert.rejects(checker.check());
	await assert.rejects(checker.check());
	assert.equal((await checker.check()).status, "current");
});
