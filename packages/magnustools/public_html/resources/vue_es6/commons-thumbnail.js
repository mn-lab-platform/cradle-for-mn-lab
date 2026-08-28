/**
 * <commons-thumbnail> component – displays a Wikimedia Commons file as an
 * image, audio player, or video player depending on media type.
 *
 * Props:
 *   filename      {String}  – Commons filename without the "File:" prefix
 *   width         {Number}  – thumbnail width in pixels
 *   height        {Number}  – thumbnail height (defaults to width)
 *   nolink        {Boolean} – render image without a link
 *   videothumbnail{Boolean} – render video files as a static thumbnail image
 *   loading       {String}  – native <img> loading attribute ("lazy" / "eager")
 *
 * Usage:
 *   <commons-thumbnail filename="Example.jpg" :width="200"></commons-thumbnail>
 */

const COMMONS_BASE = 'https://commons.wikimedia.org';

const EXT_MEDIATYPE = {
    jpg: 'BITMAP', jpeg: 'BITMAP', png: 'BITMAP', gif: 'BITMAP',
    webp: 'BITMAP', tif: 'BITMAP', tiff: 'BITMAP', bmp: 'BITMAP', xcf: 'BITMAP',
    svg: 'DRAWING',
    ogg: 'AUDIO', oga: 'AUDIO', mp3: 'AUDIO', flac: 'AUDIO', wav: 'AUDIO',
    midi: 'AUDIO', mid: 'AUDIO',
    ogv: 'VIDEO', webm: 'VIDEO', mp4: 'VIDEO',
    pdf: 'OFFICE', djvu: 'OFFICE', djv: 'OFFICE',
};

const EXT_MIME = {
    jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif',
    webp: 'image/webp', tif: 'image/tiff', tiff: 'image/tiff', bmp: 'image/bmp',
    xcf: 'image/x-xcf', svg: 'image/svg+xml',
    ogg: 'audio/ogg', oga: 'audio/ogg', mp3: 'audio/mpeg', flac: 'audio/flac',
    wav: 'audio/wav', midi: 'audio/midi', mid: 'audio/midi',
    ogv: 'video/ogg', webm: 'video/webm', mp4: 'video/mp4',
    pdf: 'application/pdf', djvu: 'image/vnd.djvu', djv: 'image/vnd.djvu',
};

export default {
    name: 'commons-thumbnail',
    props: ['filename', 'width', 'height', 'nolink', 'videothumbnail', 'loading'],
    computed: {
        img() {
            if (!this.filename) return null;
            const ext = this.filename.split('.').pop().toLowerCase();
            const encodedName = encodeURIComponent(this.filename.replace(/ /g, '_'));
            const redirect = `${COMMONS_BASE}/wiki/Special:Redirect/file/${encodedName}`;
            const w = this.width || 300;
            return {
                mediatype: EXT_MEDIATYPE[ext] || 'UNKNOWN',
                mime: EXT_MIME[ext] || '',
                url: redirect,
                thumburl: `${redirect}?width=${w}px`,
                thumbwidth: w,
                thumbheight: this.height || null,
                descriptionurl: `${COMMONS_BASE}/wiki/File:${encodedName}`,
            };
        },
        elementStyle() {
            return 'width:' + (this.width || 300) + 'px';
        },
    },
    template: `
<span v-if='!img'></span>
<span v-else>
    <span v-if='img.mediatype=="AUDIO"'>
        <audio preload="metadata" controls :style='elementStyle'>
            <source :src='img.url' :type="img.mime" />
            Your browser doesn't support the HTML audio tag. Be sad.
        </audio>
    </span>
    <span v-else-if='img.mediatype=="VIDEO" && !videothumbnail'>
        <video preload="metadata" controls :style='elementStyle'>
            <source :src='img.url' :type="img.mime" />
            Your browser doesn't support the HTML video tag. Be sad.
        </video>
    </span>
    <span v-else-if='videothumbnail || img.mediatype=="BITMAP" || img.mediatype=="DRAWING" || img.mediatype=="OFFICE"'>
        <span v-if='nolink'>
            <img :src='img.thumburl' :alt='filename' :loading='loading' border=0 :width='img.thumbwidth' :height='img.thumbheight' class="wiki_thumbnail" />
        </span>
        <a v-else target='_blank' :href='img.descriptionurl' :title='filename'>
            <img :src='img.thumburl' :alt='filename' :loading='loading' border=0 :width='img.thumbwidth' :height='img.thumbheight' class="wiki_thumbnail" />
        </a>
    </span>
    <span v-else>
        <i>Don't know how to show a {{img.mediatype}}</i>
    </span>
</span>`,
};
