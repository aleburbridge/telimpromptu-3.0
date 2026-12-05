import React from "react";
import { Link } from "react-router-dom";

export const UnderDevelopment = () => (
  <div className="page-frame page-frame--small space-y-6">
    <div className="space-y-2">
      <h1 className="page-title">Under construction</h1>
      <p className="text-muted">Script writing is still in development.</p>
    </div>
    <img className="block w-full rounded-[var(--radius-panel)]" src="/error.png" alt="" />
    <Link to="/" className="text-link">← Back to games</Link>
  </div>
);
