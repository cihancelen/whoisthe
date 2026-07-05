/**
 * Inline SVG ikon seti (stroke tabanlı, Lucide tarzı).
 * Teknik not: İkonları asset dosyası yerine string olarak tutmak network
 * isteği doğurmaz, tema rengiyle (currentColor) otomatik uyumludur.
 */

export const ICONS = {
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  board: '<rect x="3" y="4" width="18" height="14" rx="2"/><path d="M12 18v3M8 21h8"/><circle cx="8.5" cy="9" r="1.4"/><circle cx="15.5" cy="12.5" r="1.4"/><path d="M9.6 9.8l4.6 2.1"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
  users: '<circle cx="9" cy="8.5" r="3.5"/><path d="M3.5 20c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5"/><path d="M16 5.6a3.5 3.5 0 0 1 0 5.8M17.5 15.2c1.7.7 2.8 2.3 3.1 4.8"/>',
  notebook: '<path d="M6 3h12a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H6z"/><path d="M6 3a2 2 0 0 0 0 18"/><path d="M10 8h5M10 12h5"/>',
  map: '<path d="M9 4 3.5 6v14L9 18l6 2 5.5-2V4L15 6z"/><path d="M9 4v14M15 6v14"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5 5l2.1 2.1M16.9 16.9 19 19M19 5l-2.1 2.1M7.1 16.9 5 19"/>',
  play: '<path d="M7 4.5v15l12-7.5z"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  pin: '<circle cx="12" cy="8.5" r="5.5"/><path d="M12 14v7.5"/>',
  check: '<path d="M4.5 12.5l5 5L19.5 7"/>',
  trash: '<path d="M4 7h16M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13"/><path d="M10 11v5M14 11v5"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  chat: '<path d="M21 12a8 8 0 0 1-8 8H4l2.2-3.1A8 8 0 1 1 21 12z"/>',
  file: '<path d="M6 2.5h8L19 7.5V21a.5.5 0 0 1-.5.5h-12A.5.5 0 0 1 6 21z"/><path d="M14 2.5v5h5"/>',
  photo: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="8.5" cy="10" r="1.8"/><path d="M21 16l-5-5-6 6-2.5-2.5L3 19"/>',
  flask: '<path d="M9.5 3h5M10.5 3v6L4.8 18.6A2 2 0 0 0 6.6 21.5h10.8a2 2 0 0 0 1.8-2.9L13.5 9V3"/><path d="M7.5 14.5h9"/>',
  chip: '<rect x="7" y="7" width="10" height="10" rx="1.5"/><path d="M10 2.5v4.5M14 2.5v4.5M10 17v4.5M14 17v4.5M2.5 10H7M2.5 14H7M17 10h4.5M17 14h4.5"/>',
  quote: '<path d="M9.5 7.5c-2.5.7-4 2.6-4 5.5v3.5H10V11H7.8c.2-1.6 1-2.5 2.4-3zM19 7.5c-2.5.7-4 2.6-4 5.5v3.5h4.5V11h-2.2c.2-1.6 1-2.5 2.4-3z"/>',
  box: '<path d="M12 2.5 21 7v10l-9 4.5L3 17V7z"/><path d="M3 7l9 4.5L21 7M12 11.5v10"/>',
  link: '<path d="M9.5 14.5 14.5 9.5"/><path d="M11 6.5 13 4.5a4 4 0 0 1 5.7 5.7L16.5 12M7.5 12l-2.2 2.2a4 4 0 0 0 5.7 5.7l2-2"/>',
  wifi: '<path d="M2.5 9a14 14 0 0 1 19 0M5.5 12.5a9.5 9.5 0 0 1 13 0M8.7 16a5 5 0 0 1 6.6 0"/><circle cx="12" cy="19.5" r="1.2" fill="currentColor"/>',
  save: '<path d="M5 3.5h11L20.5 8v12a.5.5 0 0 1-.5.5H5a.5.5 0 0 1-.5-.5v-16a.5.5 0 0 1 .5-.5z"/><path d="M8 3.5V9h7V3.5M8 20v-6h8v6"/>',
  gavel: '<path d="M13.5 4.5 19.5 10.5M11 7 17 13M15.5 2.5l6 6M12.75 5.25 4 14l2.5 2.5 8.75-8.75"/><path d="M3 21h10"/>',
} as const;

export type IconName = keyof typeof ICONS;
