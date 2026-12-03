import React from "react";
import { Link } from "react-router-dom";

export default function About() {
  return (
    <div className="mt-3">
      <div className="panel space-y-2">
        <h3 className="section-title">💡 About</h3>
        <p>
          Telimpromptu is a free multiplayer game where players create and
          present mad-libs style news broadcasts
        </p>
        <Link
          to="/script-writing"
          className="text-link"
        >
          Want to write your own script? Click here
        </Link>
      </div>
    </div>
  );
}
