export const COLOURS = [
  {
    id: 0,
    key: 'red',
    name: 'Red',
    hotkey: '1',
    symbol: '●',
    symbolName: 'Circle',
    tabletop: '#e53935',
    tabletopHi: '#ff9080',
    tabletopLo: '#8e1b18',
    arcade: '#ff2e63',
    arcadeHi: '#ff99b8',
    arcadeLo: '#99002b',
    textOnPeg: '#ffffff'
  },
  {
    id: 1,
    key: 'blue',
    name: 'Blue',
    hotkey: '2',
    symbol: '▲',
    symbolName: 'Triangle',
    tabletop: '#1e88e5',
    tabletopHi: '#8fd3ff',
    tabletopLo: '#0d47a1',
    arcade: '#00d2ff',
    arcadeHi: '#a6f0ff',
    arcadeLo: '#006a8a',
    textOnPeg: '#ffffff'
  },
  {
    id: 2,
    key: 'green',
    name: 'Green',
    hotkey: '3',
    symbol: '■',
    symbolName: 'Square',
    tabletop: '#2e9e4f',
    tabletopHi: '#9cf2a8',
    tabletopLo: '#145728',
    arcade: '#00f59b',
    arcadeHi: '#a6ffdc',
    arcadeLo: '#007a4d',
    textOnPeg: '#ffffff'
  },
  {
    id: 3,
    key: 'yellow',
    name: 'Yellow',
    hotkey: '4',
    symbol: '◆',
    symbolName: 'Diamond',
    tabletop: '#f5c518',
    tabletopHi: '#fff4a3',
    tabletopLo: '#a67c00',
    arcade: '#ffe600',
    arcadeHi: '#fff799',
    arcadeLo: '#998a00',
    textOnPeg: '#2a1d00'
  },
  {
    id: 4,
    key: 'purple',
    name: 'Purple',
    hotkey: '5',
    symbol: '★',
    symbolName: 'Star',
    tabletop: '#8e24aa',
    tabletopHi: '#df99f2',
    tabletopLo: '#4a0072',
    arcade: '#c724ff',
    arcadeHi: '#eb99ff',
    arcadeLo: '#5e0080',
    textOnPeg: '#ffffff'
  },
  {
    id: 5,
    key: 'orange',
    name: 'Orange',
    hotkey: '6',
    symbol: '✚',
    symbolName: 'Cross',
    tabletop: '#f46a1f',
    tabletopHi: '#ffc299',
    tabletopLo: '#993400',
    arcade: '#ff7b00',
    arcadeHi: '#ffc699',
    arcadeLo: '#994000',
    textOnPeg: '#ffffff'
  },
  {
    id: 6,
    key: 'cyan',
    name: 'Teal',
    hotkey: '7',
    symbol: '⬟',
    symbolName: 'Pentagon',
    tabletop: '#0097a7',
    tabletopHi: '#85eef5',
    tabletopLo: '#004f58',
    arcade: '#08f7fe',
    arcadeHi: '#b3fcff',
    arcadeLo: '#007a80',
    textOnPeg: '#062b30'
  },
  {
    id: 7,
    key: 'pink',
    name: 'Rose',
    hotkey: '8',
    symbol: '✖',
    symbolName: 'X',
    tabletop: '#d81b60',
    tabletopHi: '#ff96ba',
    tabletopLo: '#78002e',
    arcade: '#ff52d9',
    arcadeHi: '#ffb3ee',
    arcadeLo: '#8c0070',
    textOnPeg: '#ffffff'
  }
];

export const PRESETS = {
  easy: {
    id: 'easy',
    label: 'Easy',
    shortDesc: '4 pegs · 6 colours · No duplicates · 12 tries',
    codeLength: 4,
    numColours: 6,
    allowDuplicates: false,
    maxAttempts: 12
  },
  classic: {
    id: 'classic',
    label: 'Classic',
    shortDesc: '4 pegs · 6 colours · Duplicates · 10 tries',
    codeLength: 4,
    numColours: 6,
    allowDuplicates: true,
    maxAttempts: 10
  },
  hard: {
    id: 'hard',
    label: 'Hard',
    shortDesc: '5 pegs · 8 colours · Duplicates · 12 tries',
    codeLength: 5,
    numColours: 8,
    allowDuplicates: true,
    maxAttempts: 12
  }
};

export const CUSTOM_LIMITS = {
  codeLength: { min: 4, max: 6 },
  numColours: { min: 6, max: 8 },
  maxAttempts: { min: 8, max: 12 }
};

export const MODES = {
  codebreaker: {
    id: 'codebreaker',
    label: 'Codebreaker',
    desc: 'You crack the computer’s secret code'
  },
  codemaker: {
    id: 'codemaker',
    label: 'Codemaker',
    desc: 'Set a secret code & watch the AI crack it'
  },
  passplay: {
    id: 'passplay',
    label: 'Pass & Play',
    desc: 'Two players share one device'
  }
};

export const AI_LEVELS = {
  novice: {
    id: 'novice',
    label: 'Novice',
    desc: 'Makes occasional slips — fun and beatable'
  },
  logical: {
    id: 'logical',
    label: 'Logical',
    desc: 'Always respects every clue given'
  },
  master: {
    id: 'master',
    label: 'Master',
    desc: 'Optimal minimax solver (Classic in ≤ 5 tries)'
  }
};

export const THEMES = [
  { id: 'tabletop-wood', label: 'Warm Tabletop', short: 'Wood', metaColor: '#452c1b' },
  { id: 'tabletop-dark', label: 'Dark Tabletop', short: 'Slate', metaColor: '#1b2028' },
  { id: 'arcade-neon', label: 'Retro Arcade', short: 'Neon', metaColor: '#0c0820' }
];
