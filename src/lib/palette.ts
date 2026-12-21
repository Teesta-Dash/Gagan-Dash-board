export const C = {
  labsa: '#f5b041',
  spent: '#2dd4bf',
  lab: '#60a5fa',
  acid: '#a3e635',
  trade: '#f472b6',
  order: '#a78bfa',
  due: '#fb7185',
  good: '#34d399',
  grid: 'rgba(148,163,184,0.13)',
  axis: '#46576a',
  text: '#a9b8c9',
} as const;

export const REGISTER_META = {
  'labsa-sale': { label: 'LABSA 90% sales', short: 'LABSA', color: C.labsa, gst: '18% GST' },
  'spent-sale': { label: 'Acid 75–98% sales', short: 'Acid 75–98%', color: C.spent, gst: '5% GST' },
  'lab-purchase': { label: 'LAB purchases', short: 'LAB', color: C.lab, gst: '18% GST' },
  'acid-purchase': { label: 'Acid 98% purchases', short: 'Acid 98%', color: C.acid, gst: '5% GST' },
  'other-purchase': { label: 'Other purchases', short: 'Other', color: C.trade, gst: 'mixed' },
} as const;

export type RegisterKey = keyof typeof REGISTER_META;