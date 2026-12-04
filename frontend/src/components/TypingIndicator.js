import React from 'react';

export default function TypingIndicator({ label }) {
    return (
        <span className="typing-indicator">
            {label && <span className="sr-only"> {label}</span>}
            <span aria-hidden="true">✏️<span className="typing-dots">...</span></span>
        </span>
    );
}
