import { BroadcastIcon } from "@primer/octicons-react";

export default function Footer() {
  return (
    <footer className="site-footer">
      <p className="site-version"><BroadcastIcon /> 1.3.86</p>
      <p>
        Made by{" "}
        <a href="https://github.com/aleburbridge" target="_blank" rel="noreferrer">
          Alex Bridgeman
        </a>{" "}
        &amp;{" "}
        <a href="https://github.com/Chris-Perkins" target="_blank" rel="noreferrer">
          Nep Perkins
        </a>
      </p>
    </footer>
  );
}
