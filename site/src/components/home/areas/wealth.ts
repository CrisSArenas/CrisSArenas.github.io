/* The fictional family of the Family Office Portfolio, one entry for each asset class. Every number is the one the tool uses (see areas.test.ts). Values in $m. */
export interface Block { id: string; name: string; value: number; /* a normal year moves it by about this much */ swing: number; crisis: number; quick: boolean; text: string }
export const BLOCKS: Block[] = [
  { id: 'us', name: 'US stocks', value: 134, swing: .16, crisis: -.37, quick: true, text: 'The largest block. It makes the wealth grow over the years, and it falls hard in a crisis.' },
  { id: 'hedge', name: 'Hedge funds', value: 94, swing: .065, crisis: -.18, quick: false, text: 'Funds with different strategies. One of them largely repeats a stock manager the family already has.' },
  { id: 'pe', name: 'Private equity', value: 85, swing: .22, crisis: -.27, quick: false, text: 'Funds that buy whole companies. Another $28 million is already promised to them and can be called at any time.' },
  { id: 'company', name: 'Family company', value: 78, swing: .34, crisis: -.50, quick: false, text: 'All of this is one single company. The policy of the family allows 8% of the wealth here, and it is 12.6%.' },
  { id: 'muni', name: 'Municipal bonds', value: 74, swing: .05, crisis: -.02, quick: true, text: 'Loans to states and cities, with interest that is mostly free of federal income tax. A crisis barely moves them.' },
  { id: 'intl', name: 'International stocks', value: 55, swing: .17, crisis: -.42, quick: true, text: 'Spreads the stocks over other countries. In a crisis, they still fall together.' },
  { id: 'credit', name: 'Private credit', value: 36, swing: .09, crisis: -.14, quick: false, text: 'Loans to companies through a fund. The interest is higher, and the money is locked in.' },
  { id: 'property', name: 'Real estate', value: 35, swing: .13, crisis: -.17, quick: false, text: 'A property fund that pays rent income. Getting the money out can take months.' },
  { id: 'cash', name: 'Cash', value: 29, swing: .01, crisis: 0, quick: true, text: 'Pays for the spending and the capital calls, so that nothing has to be sold at a bad moment.' }
];
export const TOTAL = BLOCKS.reduce((s, b) => s + b.value, 0);
export const AFTER = BLOCKS.reduce((s, b) => s + b.value * (1 + b.crisis), 0);
export const QUICK = BLOCKS.filter(b => b.quick).reduce((s, b) => s + b.value, 0);
