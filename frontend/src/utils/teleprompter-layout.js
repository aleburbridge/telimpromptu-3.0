export const READING_WIDTH = 720;
export const READING_HEIGHT = 480;
export const ROW_HEIGHT = 32;
const START_PADDING = 80;
const COLUMNS = 44;
const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('en', { granularity: 'grapheme' }) : null;
const wideCharacter = /[\u1100-\u11ff\u2329\u232a\u2e80-\ua4cf\uac00-\ud7af\uf900-\ufaff\uff01-\uff60\u{20000}-\u{3fffd}]|\p{Extended_Pictographic}|\p{Regional_Indicator}/u;

function getGraphemes(text) {
    return segmenter ? Array.from(segmenter.segment(text), ({ segment }) => segment) : Array.from(text);
}

function wrapParagraph(text, speakerLength) {
    const characters = getGraphemes(text);
    const rows = [];
    let start = 0;

    while (start < characters.length) {
        let end = start;
        let columns = 0;
        let lastSpace = -1;

        while (end < characters.length) {
            const character = characters[end];
            if (character === ' ') lastSpace = end;
            columns += wideCharacter.test(character) ? 2 : 1;
            if (columns > COLUMNS) break;
            end += 1;
        }

        if (end < characters.length && lastSpace > start) end = lastSpace;
        const speakerEnd = Math.max(start, Math.min(speakerLength, end));
        rows.push({
            speaker: characters.slice(start, speakerEnd).join(''),
            content: characters.slice(speakerEnd, end).join(''),
        });
        start = characters[end] === ' ' ? end + 1 : end;
    }

    return rows.length ? rows : [{ speaker: '', content: '' }];
}

export function layoutDialogue(script) {
    const dialogue = [];
    for (const { speaker, content } of script) {
        const label = speaker?.trim().replace(/\s+/g, ' ') ?? '';
        const previous = dialogue[dialogue.length - 1];
        if (label && previous?.speaker === label) {
            previous.content += '\n' + content.trim();
        } else {
            dialogue.push({ speaker: label, content: content.trim() });
        }
    }

    let height = 0;
    const turns = dialogue.map(({ speaker, content }, index) => {
        const prefix = speaker ? `${speaker}: ` : '';
        const paragraphs = content.split(/\r\n?|\n/).map(text => text.trim().replace(/\s+/g, ' '));
        const rows = paragraphs.flatMap((text, paragraph) => paragraph === 0
            ? wrapParagraph(prefix + text, getGraphemes(prefix).length)
            : wrapParagraph(text, 0));
        const spokenLength = getGraphemes(paragraphs.join(' ')).length;
        const gap = index === dialogue.length - 1 ? 0 : Math.round(ROW_HEIGHT * Math.max(1, Math.min(4, spokenLength / 20)));
        height += rows.length * ROW_HEIGHT + gap;
        return { rows, gap };
    });

    return { turns, startPadding: START_PADDING, end: Math.max(0, height - ROW_HEIGHT) };
}
