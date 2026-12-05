import React from 'react';

export default function TypingIndicator({ label }) {
    return (
        <span className="typing-indicator">
            {label && <span className="sr-only"> {label}</span>}
            <span className="animated-pencil" aria-hidden="true">✏️</span>
        </span>
    );
}
