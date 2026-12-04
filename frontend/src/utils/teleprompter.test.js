import { layoutDialogue, ROW_HEIGHT } from './teleprompter-layout';
import { changePlayback, getPlayback, getPlaybackPosition } from './teleprompter-playback';

describe('room playback', () => {
    test('preserves the speed from older rooms and waits for someone to start', () => {
        const playback = getPlayback({ teleprompterSpeed: 3 });

        expect(playback).toMatchObject({ speed: 3, paused: true });
        expect(getPlaybackPosition(playback, 10000, 500)).toBe(0);
    });

    test('viewers join at the same point and speed changes continue from that point', () => {
        const playing = changePlayback(getPlayback({}), { paused: false }, 1000, 500);

        expect(getPlaybackPosition(playing, 1800, 500)).toBe(40);
        const faster = changePlayback(playing, { speedStep: 1 }, 1800, 500);
        expect(getPlaybackPosition(faster, 1800, 500)).toBe(40);
        expect(getPlaybackPosition(faster, 2200, 500)).toBe(70);

        const paused = changePlayback(faster, { paused: true }, 2200, 500);
        expect(getPlaybackPosition(paused, 50000, 500)).toBe(70);
        const resumed = changePlayback(paused, { paused: false }, 50000, 500);
        expect(getPlaybackPosition(resumed, 50400, 500)).toBe(100);
    });

    test('reversing at the end moves immediately from the final line', () => {
        const playing = changePlayback(getPlayback({ teleprompterSpeed: 0 }), { speedStep: 5, paused: false }, 1000, 500);
        expect(getPlaybackPosition(playing, 100000, 500)).toBe(500);
        const reversing = changePlayback(playing, { speedStep: -10 }, 100000, 500);
        expect(getPlaybackPosition(reversing, 100400, 500)).toBe(450);
        expect(getPlaybackPosition(reversing, 200000, 500)).toBe(0);
    });
});

describe('dialogue layout', () => {
    test('leaves one row after a short answer and more space after longer dialogue', () => {
        const { turns, end } = layoutDialogue([
            { speaker: 'Alex', content: 'Yep.' },
            { speaker: 'Sam', content: 'This longer answer takes up a whole line.' },
            { speaker: 'Alex', content: 'A multi-line answer can give a reader more space to finish speaking before the next person takes their turn.' },
            { speaker: 'Sam', content: 'Good night.' },
        ]);

        expect(turns[0].gap).toBe(ROW_HEIGHT);
        expect(turns[1].gap).toBeGreaterThan(ROW_HEIGHT);
        expect(turns[2].gap).toBeGreaterThan(turns[1].gap);
        expect(turns[3].gap).toBe(0);
        expect(end).toBe(turns.slice(0, -1).reduce((height, { rows, gap }) => height + rows.length * ROW_HEIGHT + gap, 0));
    });

    test('preserves hard breaks and wraps long words without separating emoji sequences', () => {
        const { turns } = layoutDialogue([
            { speaker: 'Alex', content: 'Hello.\n\n' + 'a'.repeat(43) + '👩‍🚀' },
        ]);

        expect(turns[0].rows).toEqual([
            { speaker: 'Alex: ', content: 'Hello.' },
            { speaker: '', content: '' },
            { speaker: '', content: 'a'.repeat(43) },
            { speaker: '', content: '👩‍🚀' },
        ]);
    });

    test('prints one speaker label for consecutive lines and starts a new turn when the speaker changes', () => {
        const { turns } = layoutDialogue([
            { speaker: 'Alex', content: 'First line.' },
            { speaker: ' Alex ', content: 'Second line.' },
            { speaker: 'Sam', content: 'A reply.' },
            { speaker: 'Alex', content: 'A new turn.' },
        ]);

        expect(turns.map(({ rows }) => rows)).toEqual([
            [{ speaker: 'Alex: ', content: 'First line.' }, { speaker: '', content: 'Second line.' }],
            [{ speaker: 'Sam: ', content: 'A reply.' }],
            [{ speaker: 'Alex: ', content: 'A new turn.' }],
        ]);
    });
});
