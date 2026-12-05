import ComicCredits from "./ComicCredits";

export default function Footer({ showComicCredits }) {
  return (
    <footer className="site-footer">
      <p className="site-version">1.2.35</p>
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
      {showComicCredits && <ComicCredits />}
    </footer>
  );
}
