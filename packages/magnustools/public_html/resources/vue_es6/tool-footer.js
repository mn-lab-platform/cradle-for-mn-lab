/**
 * <tool-footer> — shared footer for FIST tools.
 *
 * Renders links to sibling tools, excluding the current one.
 *
 * Props:
 *   tool  {String} – current tool key to exclude from links
 *                     ("fist2", "wdfist", "wd4wp", "file_candidates")
 *
 * Slots:
 *   extra – additional content before the tool links (e.g. API docs link)
 *
 * Usage:
 *   <tool-footer tool="wdfist"></tool-footer>
 *   <tool-footer tool="fist2"><template #extra><a href="API.md">API</a> &mdash; </template></tool-footer>
 */

const TOOLS = [
	{ key: 'fist2', label: 'FIST2', path: '../fist2/' },
	{ key: 'wdfist', label: 'WDFIST', path: '../wdfist/' },
	{ key: 'file_candidates', label: 'File Candidates', path: '../file_candidates/' },
	{ key: 'wd4wp', label: 'WD4WP', path: '../wd4wp/' },
];

export default {
	name: 'tool-footer',
	props: {
		tool: { type: String, default: '' },
	},
	computed: {
		links() {
			return TOOLS.filter(t => t.key !== this.tool);
		},
	},
	template: `
<div class="container text-center text-muted tool-footer py-3">
	<slot name="extra"></slot>
	<template v-for="(t, i) in links">
		<span v-if="i > 0"> &mdash; </span>
		<a :href="t.path">{{ t.label }}</a>
	</template>
</div>`,
};
