// Reads the real length of an audio file from its own data.
// iOS Safari reports some files (often downloaded m4a) as twice as long, with silence after the song.
// Returns seconds, or 0 when the format is unknown (then the browser's value is used).

const str = (v, p, n) => { let s = ''; for (let i = 0; i < n; i++) s += String.fromCharCode(v.getUint8(p + i)); return s; };

export async function realDuration(blob) {
  try {
    if (blob.size < 12) return 0;
    const head = new DataView(await blob.slice(0, 12).arrayBuffer());
    if (str(head, 4, 4) === 'ftyp') return await mp4Duration(blob);
    if (str(head, 0, 4) === 'RIFF' || str(head, 0, 4) === 'fLaC' || str(head, 0, 4) === 'OggS' || str(head, 0, 4) === 'FORM') return 0;
    return frameDuration(new DataView(await blob.arrayBuffer()));
  } catch (e) {
    console.warn('duration read failed', e);
    return 0;
  }
}

/* ---------- MP4 / M4A ---------- */

// Calls fn(type, bodyStart, bodyEnd) for every box between start and end.
function boxes(v, start, end, fn) {
  let p = start;
  while (p + 8 <= end) {
    let size = v.getUint32(p), head = 8;
    if (size === 1) { size = Number(v.getBigUint64(p + 8)); head = 16; }
    else if (size === 0) size = end - p;
    if (size < head || p + size > end) break;
    fn(str(v, p + 4, 4), p + head, p + size);
    p += size;
  }
}

// mvhd and mdhd share this layout.
function timeHeader(v, p) {
  const long = v.getUint8(p) === 1;
  const scale = v.getUint32(p + (long ? 20 : 12));
  const dur = long ? Number(v.getBigUint64(p + 24)) : v.getUint32(p + 16);
  return { scale, dur: !long && dur === 0xffffffff ? 0 : dur };
}

async function mp4Duration(blob) {
  const m = { movie: null, mehd: 0, tracks: [], defaults: {}, fragments: {}, sidx: 0 };
  let pos = 0;
  while (pos + 8 <= blob.size) {
    const h = new DataView(await blob.slice(pos, pos + 16).arrayBuffer());
    let size = h.getUint32(0);
    const type = str(h, 4, 4);
    if (size === 1) size = Number(h.getBigUint64(8));
    else if (size === 0) size = blob.size - pos;
    if (size < 8) break;
    if (type === 'moov' || type === 'moof' || type === 'sidx') {
      const v = new DataView(await blob.slice(pos, pos + size).arrayBuffer());
      boxes(v, 0, v.byteLength, (t, s, e) => {
        if (t === 'moov') readMoov(v, s, e, m);
        else if (t === 'moof') readMoof(v, s, e, m);
        else if (t === 'sidx') readSidx(v, s, m);
      });
    }
    pos += size;
  }

  const audio = m.tracks.find((t) => t.kind === 'soun') || m.tracks[0];
  const movie = m.movie?.scale ? m.movie.dur / m.movie.scale : 0;
  // Fragmented files (streaming downloads): add up the fragments, the headers are often empty.
  if (audio?.scale && m.fragments[audio.id]) return m.fragments[audio.id] / audio.scale;
  if (m.sidx) return m.sidx;
  if (m.mehd && m.movie?.scale) return m.mehd / m.movie.scale;
  return movie || (audio?.scale ? audio.dur / audio.scale : 0);
}

function readMoov(v, start, end, m) {
  boxes(v, start, end, (t, s, e) => {
    if (t === 'mvhd') m.movie = timeHeader(v, s);
    else if (t === 'trak') {
      const track = {};
      boxes(v, s, e, (t2, s2, e2) => {
        if (t2 === 'tkhd') track.id = v.getUint32(s2 + (v.getUint8(s2) === 1 ? 20 : 12));
        else if (t2 === 'mdia') boxes(v, s2, e2, (t3, s3) => {
          if (t3 === 'mdhd') Object.assign(track, timeHeader(v, s3));
          else if (t3 === 'hdlr') track.kind = str(v, s3 + 8, 4);
        });
      });
      m.tracks.push(track);
    } else if (t === 'mvex') boxes(v, s, e, (t2, s2) => {
      if (t2 === 'mehd') m.mehd = v.getUint8(s2) === 1 ? Number(v.getBigUint64(s2 + 4)) : v.getUint32(s2 + 4);
      else if (t2 === 'trex') m.defaults[v.getUint32(s2 + 4)] = v.getUint32(s2 + 12);
    });
  });
}

function readMoof(v, start, end, m) {
  boxes(v, start, end, (t, s, e) => {
    if (t !== 'traf') return;
    let id = 0, def = 0;
    boxes(v, s, e, (t2, s2) => {
      const flags = v.getUint32(s2) & 0xffffff;
      if (t2 === 'tfhd') {
        id = v.getUint32(s2 + 4);
        let p = s2 + 8;
        if (flags & 0x01) p += 8;
        if (flags & 0x02) p += 4;
        def = flags & 0x08 ? v.getUint32(p) : m.defaults[id] || 0;
      } else if (t2 === 'trun') {
        const count = v.getUint32(s2 + 4);
        let total = 0;
        if (flags & 0x100) {
          let p = s2 + 8 + (flags & 0x01 ? 4 : 0) + (flags & 0x04 ? 4 : 0);
          const step = 4 * [0x100, 0x200, 0x400, 0x800].filter((f) => flags & f).length;
          for (let i = 0; i < count; i++, p += step) total += v.getUint32(p);
        } else total = count * def;
        m.fragments[id] = (m.fragments[id] || 0) + total;
      }
    });
  });
}

function readSidx(v, p, m) {
  const long = v.getUint8(p) === 1;
  const scale = v.getUint32(p + 8);
  let q = p + (long ? 28 : 20);
  const count = v.getUint16(q + 2);
  let total = 0;
  for (let i = 0, r = q + 4; i < count; i++, r += 12) total += v.getUint32(r + 4);
  if (scale) m.sidx += total / scale;
}

/* ---------- MP3 and raw AAC: count the frames ---------- */

const MP3_RATES = [44100, 48000, 32000];
const AAC_RATES = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350];
const KBPS = {
  '1-1': [32, 64, 96, 128, 160, 192, 224, 256, 288, 320, 352, 384, 416, 448],
  '1-2': [32, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 384],
  '1-3': [32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320],
  '2-1': [32, 48, 56, 64, 80, 96, 112, 128, 144, 160, 176, 192, 224, 256],
  '2-2': [8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160],
  '2-3': [8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160],
};

// The frame starting at p: its size in bytes and length in seconds, or null.
function frameAt(v, p) {
  if (p + 7 > v.byteLength || v.getUint8(p) !== 0xff) return null;
  const b1 = v.getUint8(p + 1), b2 = v.getUint8(p + 2);
  if ((b1 & 0xf6) === 0xf0) { // AAC (ADTS)
    const rate = AAC_RATES[(b2 >> 2) & 15];
    const size = ((v.getUint8(p + 3) & 3) << 11) | (v.getUint8(p + 4) << 3) | (v.getUint8(p + 5) >> 5);
    const blocks = (v.getUint8(p + 6) & 3) + 1;
    return rate && size >= 7 ? { size, secs: (1024 * blocks) / rate } : null;
  }
  if ((b1 & 0xe0) !== 0xe0) return null;
  const version = (b1 >> 3) & 3, layer = 4 - ((b1 >> 1) & 3); // version: 3 = MPEG1, 2 = MPEG2, 0 = MPEG2.5
  if (version === 1 || layer === 4) return null;
  const mpeg1 = version === 3;
  const kbps = KBPS[`${mpeg1 ? 1 : 2}-${layer}`][(b2 >> 4) - 1];
  const base = MP3_RATES[(b2 >> 2) & 3];
  if (!kbps || !base) return null;
  const rate = mpeg1 ? base : version === 2 ? base / 2 : base / 4;
  const pad = (b2 >> 1) & 1;
  const samples = layer === 1 ? 384 : layer === 3 && !mpeg1 ? 576 : 1152;
  const size = layer === 1 ? (Math.floor((12000 * kbps) / rate) + pad) * 4 : Math.floor((samples * 125 * kbps) / rate) + pad;
  return { size, secs: samples / rate };
}

function frameDuration(v) {
  let p = 0;
  // skip ID3v2 tags
  while (p + 10 <= v.byteLength && str(v, p, 3) === 'ID3') {
    p += 10 + ((v.getUint8(p + 6) << 21) | (v.getUint8(p + 7) << 14) | (v.getUint8(p + 8) << 7) | v.getUint8(p + 9));
  }
  let secs = 0, bytes = 0, synced = false;
  const first = p;
  while (p + 7 <= v.byteLength) {
    const f = frameAt(v, p);
    // after losing sync, only trust a header that is followed by another one
    if (!f || (!synced && !frameAt(v, p + f.size))) { synced = false; p++; continue; }
    synced = true;
    secs += f.secs;
    bytes += f.size;
    p += f.size;
  }
  // If most of the file isn't frames, this wasn't really MP3/AAC.
  return bytes > (v.byteLength - first) * 0.5 ? secs : 0;
}
