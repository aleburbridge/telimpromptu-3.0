import React from 'react';
import TypingIndicator from './TypingIndicator';

export default function PlayersAndRoles({ players, pendingPlayerIds, pendingLabel = 'Has unsubmitted prompts' }) {
    return (
        <section className="panel space-y-2" aria-label="Players and roles">
            <p className="section-label">Players and roles</p>
            {players ? (
                <ul className="player-list">
                    {players.map(({ id, role, playerName }) => (
                        <li key={id} className="break-words py-2 text-sm">
                            {role && <span className="font-semibold capitalize">{role}: </span>}
                            {playerName || 'Unnamed Player'}
                            {pendingPlayerIds?.has(id) && <TypingIndicator label={pendingLabel} />}
                        </li>
                    ))}
                </ul>
            ) : (
                <p className="text-sm text-muted" role="status">Loading players…</p>
            )}
        </section>
    );
}
