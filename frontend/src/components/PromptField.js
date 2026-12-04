export default function PromptField({ prompt, players, value, onChange, readOnly = false }) {
  const handleChange = onChange && (event => onChange(event.target.value));

  return (
    <label className="field">
      <span className="field-label whitespace-pre-line">{prompt.description}</span>
      {prompt.type === "player" ? (
        <select className="input" value={value} onChange={handleChange} disabled={readOnly}>
          <option value="">Choose a player</option>
          {players.map(({ id, playerName }) => <option key={id} value={id}>{playerName || "Unnamed Player"}</option>)}
        </select>
      ) : (
        <textarea className="input" value={value} onChange={handleChange} readOnly={readOnly} />
      )}
    </label>
  );
}
