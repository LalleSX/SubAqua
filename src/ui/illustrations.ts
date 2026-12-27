import type { Subject } from '../world/portraits.ts'

/** Ink silhouettes for the marine-life index. */
const silhouettes: Record<Subject,string> = {
  veil:'<path d="M56 35Q33 40 8 12q5 38 40 46l10 7 3 21 3-21 10-7Q108 51 115 12 86 41 66 35l-5-5Z"/>',
  comb:'<path fill-rule="evenodd" d="M37 39C37 2 83 2 83 39S37 76 37 39M59 13Q39 40 59 64Q47 39 59 13M62 13Q76 40 62 64Q82 39 62 13"/><path fill="none" stroke="currentColor" stroke-width="2" d="M48 54C50 66 29 62 32 78S11 87 14 80M69 56C60 76 81 63 81 79Q81 90 98 83"/>',
  squid:'<path d="M13 46 7 28Q33 18 42 32Q77 34 74 47T41 60Q21 74 7 63ZM65 41Q80 25 86 43T66 54Z"/><path fill="none" stroke="currentColor" stroke-width="4" d="M80 44Q93 40 96 33T110 26M78 45Q96 51 109 40M79 47Q102 51 101 62T115 67M77 50Q82 68 90 70"/>',
  angler:'<path fill-rule="evenodd" d="M16 43 4 25 7 69 21 55Q48 90 95 63L71 53 89 41Q62 14 46 26L26 19 29 31ZM63 39a4 4 0 1 0 8 0 4 4 0 1 0-8 0"/><path stroke="currentColor" stroke-width="3" fill="none" d="M62 28Q89-12 103 29"/><circle cx="103" cy="31" r="6"/>',
  aster: '<path d="M4 54Q19 27 44 31q31 4 48 9l8-6q1-12 17-17l-10 18 2 15-16-5-31 13q-4 9-33 20l14-17Q14 65 4 54Z"/><path d="m52 14 2 6 6 2-6 2-2 6-2-6-6-2 6-2ZM74 16l2 5 5 2-5 2-2 5-2-5-5-2 5-2Z"/>',
  manta: '<path d="M56 39Q34 34 8 20q10 31 44 37l9 23 9-23q35-8 43-37-22 12-47 19c4-5 5-11 0-15l-3 7h-5l-3-7q-6 7 1 15Z"/><path d="M60 46v42" fill="none" stroke="currentColor" stroke-width="2"/>',
  whale: '<path d="M9 49Q8 31 44 31q31 0 52 12l9-10q-2-10 11-16-2 14-7 18 2 4 2 12l-14 3-34 7q-6 11-24 13l5-12Q12 63 9 49Z"/>',
  turtle: '<path d="M42 37Q8 25 6 55l27-7q1 10 13 19L33 79q11 6 22-4l5 4 5-4q12 11 22 4L74 67q12-9 13-19l27 7q0-30-36-18-3-4-10-6 4-18-8-18T52 31q-7 2-10 6Z"/>',
  jelly: '<path d="M28 49q0-35 32-35t32 35q-8 6-16 0-8 6-16 0-8 6-16 0-8 6-16 0Z"/><path d="M36 49c7 12-9 12 0 23m11-22c12 11-9 13 0 30m12-30c-10 15 7 20 1 34m12-34c12 11-9 13 0 30m11-30c-10 10 8 13 0 21" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>',
  banner: '<path d="M25 51q18-13 25-27t44 2Q68 19 61 24l21 28 20-16-5 17 6 15-22-11q-5 9-24 16Z"/>',
  shoal: '<path id="sprat" d="M22 30q17-13 37 0l11-6-2 7 2 7-11-6q-21 11-37-2Zm34 17q17-13 37 0l11-6-2 7 2 7-11-6q-21 11-37-2ZM15 63q17-13 37 0l11-6-2 7 2 7-11-6q-21 11-37-2Z"/>',
  tang: '<path d="M15 49q16-26 39-25l26 7-3 6 11 9 20-13q-9 15 0 31L87 52 68 69Q35 76 15 49Z"/>',
  dolphin: '<path d="M7 57Q15 50 23 48 30 31 55 26 61 14 78 8 70 19 74 29 95 38 102 60 112 60 117 68 107 67 100 68 97 77 88 81 93 69 96 62 86 48 71 46 58 45 50 51 50 62 58 70 45 67 40 54 28 58 17 58 11 59 7 57Z"/>',
  lantern: '<path d="M9 45q28-20 54-12l10-6 5 9 15 8 16-9-4 12 4 13-17-10-26 7-11 10-1-8Q18 63 9 45Z"/>'
}
export function illustration(id:Subject) {
  return '<svg class="specimen" viewBox="0 0 120 94" aria-hidden="true">'+silhouettes[id]+'</svg>'
}
