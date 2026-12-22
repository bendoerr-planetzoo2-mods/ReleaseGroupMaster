// How wide a text is, and a text cut to a width with "…": the game's page engine draws none.
// The widths are those of Noto Sans, the game's font, in thousandths of an em, from " " to "~". Any
// other character counts as a wide letter. Copied from Trade Center Master.
const ADVANCE = Object.freeze({
    bold: [
        260, 286, 472, 646, 572, 901, 750, 266, 339, 339, 545, 572, 285, 322, 285, 413, 572, 572, 572, 572, 572, 572, 572, 572,
        572, 572, 285, 285, 572, 572, 572, 477, 897, 690, 672, 637, 740, 560, 549, 724, 765, 389, 331, 664, 565, 943, 813, 796,
        628, 796, 660, 551, 579, 756, 650, 967, 667, 624, 579, 331, 413, 331, 572, 411, 362, 604, 633, 514, 633, 591, 387, 633,
        657, 305, 305, 620, 305, 982, 657, 619, 633, 633, 454, 497, 434, 657, 569, 856, 578, 569, 488, 394, 551, 394, 572,
    ],
    regular: [
        260, 269, 408, 646, 572, 831, 732, 225, 300, 300, 551, 572, 268, 322, 268, 372, 572, 572, 572, 572, 572, 572, 572, 572,
        572, 572, 268, 268, 572, 572, 572, 434, 899, 639, 650, 632, 730, 556, 519, 728, 741, 339, 273, 619, 524, 907, 760, 781,
        605, 781, 622, 549, 556, 731, 600, 930, 586, 566, 572, 329, 372, 329, 572, 444, 281, 561, 615, 480, 615, 564, 344, 615,
        618, 258, 258, 534, 258, 935, 618, 605, 615, 615, 413, 479, 361, 618, 508, 786, 529, 510, 470, 380, 551, 380, 572,
    ],
});
const OTHER = Object.freeze({
    bold: { '…': 855, '–': 500, '·': 285, '−': 570, '±': 572 },
    regular: { '…': 791, '–': 500, '·': 268, '−': 551, '±': 572 },
});
const WIDE = 650;
export function textEm(text, weight = 'bold') {
    const table = ADVANCE[weight] || ADVANCE.bold;
    const other = OTHER[weight] || OTHER.bold;
    let w = 0;
    for (const ch of String(text == null ? '' : text)) {
        const c = ch.charCodeAt(0);
        w += c >= 32 && c < 127 ? table[c - 32] : (other[ch] ?? WIDE);
    }
    return w / 1000;
}
// A text exactly as wide as its room fits, whatever rounding makes of it
const SLACK = 1e-6;
// Cut at a word if that leaves two thirds of the room, else mid-word
export function fitTextEm(text, maxEm, weight = 'bold') {
    const s = text == null ? '' : String(text);
    if (textEm(s, weight) <= maxEm + SLACK) return s;
    let n = s.length - 1;
    while (n > 0 && textEm(s.slice(0, n), weight) + textEm('…', weight) > maxEm + SLACK) n -= 1;
    const room = s.slice(0, n);
    const space = room.lastIndexOf(' ');
    const cut = space >= Math.ceil(((n + 1) * 2) / 3) ? room.slice(0, space) : room;
    return `${cut.replace(/[\s,:;·–-]+$/, '')}…`;
}
