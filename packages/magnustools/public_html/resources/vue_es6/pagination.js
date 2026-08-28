/**
 * <pagination> — compact, smart pagination bar.
 *
 * Always shows first/last page, current page +/-2, and collapses
 * the gaps in between into "..." ellipsis buttons that jump halfway.
 *
 * Props:
 *   offset        {Number}  – current item offset (0-based)
 *   itemsPerPage  {Number}
 *   total         {Number}  – total number of items
 *   showFirstLast {Boolean} – show first/last page buttons (default: false)
 *   showRandom    {Boolean} – show random page button (default: false)
 *   showInfo      {Boolean} – show "X–Y / Z" range info (default: true)
 *
 * Emits:
 *   go-to-page  {Number} – new offset to navigate to
 *
 * CSS classes used (defined in fist-shared.css):
 *   .pagination, .fist-pag-bar, .fist-pag-btn,
 *   .fist-pag-active, .fist-pag-nav, .fist-pag-ellipsis, .fist-pag-info
 */

export default {
	name: 'pagination',

	props: {
		offset: { type: Number, required: true },
		itemsPerPage: { type: Number, required: true },
		total: { type: Number, required: true },
		showFirstLast: { type: Boolean, default: false },
		showRandom: { type: Boolean, default: false },
		showInfo: { type: Boolean, default: true },
	},

	computed: {
		currentPage() {
			return Math.floor(this.offset / this.itemsPerPage) + 1;
		},
		totalPages() {
			return Math.ceil(this.total / this.itemsPerPage);
		},
		firstItem() {
			return this.total > 0 ? this.offset + 1 : 0;
		},
		lastItem() {
			return Math.min(this.offset + this.itemsPerPage, this.total);
		},
		pages() {
			const cur = this.currentPage;
			const last = this.totalPages;
			if (last <= 1) return [];

			const show = new Set([1, last]);
			for (let p = Math.max(2, cur - 2); p <= Math.min(last - 1, cur + 2); p++) {
				show.add(p);
			}
			const nums = Array.from(show).sort((a, b) => a - b);

			const items = [];
			for (let i = 0; i < nums.length; i++) {
				if (i > 0 && nums[i] - nums[i - 1] > 1) {
					items.push({ type: 'ellipsis', jump: Math.round((nums[i - 1] + nums[i]) / 2) });
				}
				items.push({ type: 'page', page: nums[i], active: nums[i] === cur });
			}
			return items;
		},
		hasPrev() { return this.currentPage > 1; },
		hasNext() { return this.currentPage < this.totalPages; },
	},

	methods: {
		offsetFor(page) {
			return (page - 1) * this.itemsPerPage;
		},
		go(page) {
			if (page < 1 || page > this.totalPages) return;
			this.$emit('go-to-page', this.offsetFor(page));
		},
		goFirst() {
			this.go(1);
		},
		goLast() {
			this.go(this.totalPages);
		},
		goRandom() {
			if (this.totalPages <= 1) return;
			let page = Math.floor(Math.random() * this.totalPages) + 1;
			if (page === this.currentPage && this.totalPages > 1) {
				page = (page % this.totalPages) + 1;
			}
			this.go(page);
		},
	},

	template: `
<div class="fist-pag" aria-label="Pagination">
	<div class="fist-pag-bar">
		<button v-if="showFirstLast" class="fist-pag-btn fist-pag-nav"
			:disabled="!hasPrev" @click="goFirst()"
			aria-label="First page" title="First page">
			<i class="bi bi-chevron-double-left"></i>
		</button>
		<button class="fist-pag-btn fist-pag-nav"
			:disabled="!hasPrev" @click="go(currentPage - 1)"
			aria-label="Previous page" title="Previous page">
			<i class="bi bi-chevron-left"></i>
		</button>
		<template v-for="item in pages">
			<button v-if="item.type === 'page'"
				class="fist-pag-btn"
				:class="{ 'fist-pag-active': item.active }"
				:aria-current="item.active ? 'page' : undefined"
				@click="go(item.page)">
				{{ item.page }}
			</button>
			<button v-else
				class="fist-pag-btn fist-pag-ellipsis"
				:title="'Jump to page ' + item.jump"
				@click="go(item.jump)">
				&hellip;
			</button>
		</template>
		<button class="fist-pag-btn fist-pag-nav"
			:disabled="!hasNext" @click="go(currentPage + 1)"
			aria-label="Next page" title="Next page">
			<i class="bi bi-chevron-right"></i>
		</button>
		<button v-if="showFirstLast" class="fist-pag-btn fist-pag-nav"
			:disabled="!hasNext" @click="goLast()"
			aria-label="Last page" title="Last page">
			<i class="bi bi-chevron-double-right"></i>
		</button>
		<button v-if="showRandom" class="fist-pag-btn fist-pag-nav"
			@click="goRandom()"
			aria-label="Random page" title="Random page">
			<i class="bi bi-shuffle"></i>
		</button>
		<span v-if="showInfo" class="fist-pag-info">
			{{ firstItem }}&ndash;{{ lastItem }} / {{ total }}
		</span>
	</div>
</div>`,
};
