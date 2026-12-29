import test from "node:test";
import assert from "node:assert/strict";
import {
	iconsWidth,
	minimum,
	sidebarKey,
	sidebarLimits,
	sidebarWidth,
} from "./sidebar.js";

test("Drag snaps to icons, keeps labels readable and caps the expanded width", () => {
	const max = sidebarLimits(1440).max;
	assert.equal(sidebarWidth(-200, max), iconsWidth);
	assert.equal(sidebarWidth(110, max), iconsWidth);
	assert.equal(sidebarWidth(155, max), minimum);
	assert.equal(sidebarWidth(355, max), 355);
	assert.equal(sidebarWidth(1200, max), max);
});

test("The widest sidebar leaves space for centered search in narrow windows", () => {
	for (const viewport of [761, 770, 900, 1100, 1180, 1440, 1920, 3840]) {
		const { initial, max } = sidebarLimits(viewport);
		assert(initial >= minimum && initial <= max);
		assert(viewport - 2 * max >= 280);
		assert(max <= 460);
	}
	assert.equal(sidebarLimits(770).initial, 216);
});

test("Keyboard resize can enter and leave icon mode and restore a custom width", () => {
	const key = (name, width) => sidebarKey(name, width, 460, 315);
	assert.equal(key("Enter", 315), iconsWidth);
	assert.equal(key("Enter", iconsWidth), 315);
	assert.equal(key("ArrowLeft", minimum), iconsWidth);
	assert.equal(key("ArrowRight", iconsWidth), minimum);
	assert.equal(key("ArrowRight", 459), 460);
	assert.equal(key("Home", 315), iconsWidth);
	assert.equal(key("End", iconsWidth), 460);
	assert.equal(key("Tab", 315), undefined);
});
