import React from "react";

export const SecretPage = () => (
  <div className="page-frame page-frame--small space-y-6">
    <h1 className="page-title">Secret page</h1>
    <img src="/Gargoyle.jpg" alt="Gargoyle" className="w-full rounded-[var(--radius-panel)]" />
    <div className="panel form-fields">
      <label className="field">
        <span className="field-label">Password</span>
        <input className="input" type="password" />
      </label>
      <button type="button" className="btn btn-primary">Enter</button>
    </div>
  </div>
);
