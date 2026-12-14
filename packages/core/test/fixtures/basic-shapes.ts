export interface ShapeFixture {
  readonly name: string;
  readonly svg: string;
}

export const BASIC_SHAPES: readonly ShapeFixture[] = [
  {
    name: 'circle',
    svg: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" stroke="black" fill="none"/></svg>',
  },
  {
    name: 'rect',
    svg: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" stroke="black" fill="none"/></svg>',
  },
  {
    name: 'triangle',
    svg: '<svg viewBox="0 0 24 24"><polygon points="12,3 21,20 3,20" stroke="black" fill="none"/></svg>',
  },
  {
    name: 'star',
    svg: '<svg viewBox="0 0 24 24"><polygon points="12,2 15.09,8.26 22,9.27 17,14.14 18.18,21.02 12,17.77 5.82,21.02 7,14.14 2,9.27 8.91,8.26" stroke="black" fill="none"/></svg>',
  },
  {
    name: 'arrow',
    svg: '<svg viewBox="0 0 24 24"><line x1="3" y1="12" x2="21" y2="12" stroke="black"/><polyline points="14,5 21,12 14,19" stroke="black" fill="none"/></svg>',
  },
  {
    name: 'diagonal',
    svg: '<svg viewBox="0 0 24 24"><line x1="2" y1="2" x2="22" y2="22" stroke="black"/><line x1="22" y1="2" x2="2" y2="22" stroke="black"/></svg>',
  },
  {
    name: 'curve',
    svg: '<svg viewBox="0 0 24 24"><path d="M 2 18 C 6 2, 18 2, 22 18" stroke="black" fill="none"/></svg>',
  },
];
