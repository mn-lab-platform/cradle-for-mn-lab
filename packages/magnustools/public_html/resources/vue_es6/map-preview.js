/**
 * <map-preview> component – renders a simple Leaflet map centred on a
 * latitude/longitude coordinate.
 *
 * Leaflet (and its CSS) must be loaded before this component is mounted.
 * The Wikimedia Maps tile server is used by default.
 *
 * Props:
 *   lat  {Number|String} – latitude
 *   lon  {Number|String} – longitude
 *   zoom {Number|String} – initial zoom level
 *
 * Usage:
 *   <map-preview lat="51.5" lon="-0.1" zoom="13"></map-preview>
 */

import { state } from './state.js';

let _mapcounter = 0;

export default {
    name: 'map-preview',
    props: ['lat', 'lon', 'zoom'],
    data() {
        return { id: '' };
    },
    created() {
        _mapcounter++;
        this.id = 'map_preview_' + _mapcounter;
    },
    mounted() {
        if (state.tt) state.tt.updateInterface(this.$el);
        this.generate_map();
    },
    updated() {
        if (state.tt) state.tt.updateInterface(this.$el);
    },
    methods: {
        generate_map() {
            const map = L.map(this.id).setView([this.lat * 1, this.lon * 1], this.zoom * 1);
            L.tileLayer('https://maps.wikimedia.org/osm-intl/{z}/{x}/{y}.png', {
                maxZoom: 18,
            }).addTo(map);
        },
    },
    template: `<div :id='id' class="map_preview"></div>`,
};
