/**
 * <wd-date> component – formats a Wikidata time datavalue by precision.
 *
 * Props:
 *   tv {Object} – Wikidata time value object with `time` and `precision` keys
 *                 (the `value` field of a time-type datavalue)
 *
 * Usage:
 *   <wd-date :tv='claim.mainsnak.datavalue.value'></wd-date>
 */

export default {
	name: 'wd-date',
	props: ['tv'],
	methods: {
		// Formatting is done in a method rather than inline in the template to
		// avoid the JS template-literal backslash-escaping trap: \d inside a
		// template literal evaluates to plain "d", silently breaking regexes.
		// Using [0-9] character classes sidesteps the issue entirely.
		formatDate() {
			const t = this.tv;
			if (!t) return '';
			const p = t.precision;
			const time = t.time;
			// Strip a leading "+" sign; keep "-" for BCE dates.
			const s = time.replace(/^\+/, '');
			if (p >= 11) return s.replace(/^(-?[0-9]+-[0-9]+-[0-9]+).*$/, '$1');
			if (p === 10) return s.replace(/^(-?[0-9]+-[0-9]+).*$/, '$1');
			if (p === 9) return s.replace(/^(-?[0-9]+).*$/, '$1');
			if (p === 8) return s.replace(/^(-?[0-9]+)[0-9].*$/, '$1') + '0s';
			if (p === 7) return s.replace(/^(-?[0-9]+)[0-9][0-9].*$/, '$1') + '00s';
			return time + '/' + p;
		},
	},
	template: `<span>{{formatDate()}}</span>`,
};
