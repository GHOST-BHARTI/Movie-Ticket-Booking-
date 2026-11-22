const timeFmt = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit' });
const dayFmt = new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
const longFmt = new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });

export const time = (d) => timeFmt.format(new Date(d));
export const longDay = (d) => longFmt.format(new Date(d));

/** "Today", "Tomorrow", or "Wed, 12 Nov". */
export function dayLabel(d) {
  const date = new Date(d);
  const start = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((start(date) - start(new Date())) / 86400000);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  return dayFmt.format(date);
}

export const dayKey = (d) => {
  const x = new Date(d);
  return `${x.getFullYear()}-${x.getMonth()}-${x.getDate()}`;
};

export const rupees = (n) => `₹${Number(n).toLocaleString('en-IN')}`;

export function runtime(minutes) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h ? `${h}h ${m}m` : `${m}m`;
}

/**
 * Generated posters: each film gets a fixed pair of colours from its title,
 * so the same film always looks the same without storing images.
 */
const POSTER_PALETTES = [
  ['#7A2E3A', '#E5A23A'],
  ['#1F4E5A', '#9ED0C6'],
  ['#4B2A63', '#F08A7E'],
  ['#2F3D2A', '#D9C27A'],
  ['#5C2418', '#F2B48C'],
  ['#233057', '#B9C6F2'],
  ['#3D2A1E', '#E8D3A8'],
  ['#5A1F45', '#F5C2D6'],
];

export function posterColors(title = '') {
  let h = 0;
  for (let i = 0; i < title.length; i += 1) h = (h * 31 + title.charCodeAt(i)) >>> 0;
  return POSTER_PALETTES.at(h % POSTER_PALETTES.length);
}
