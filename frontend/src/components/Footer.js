export default function Footer({ showComicCredits }) {
  return (
    <footer className="site-footer">
      <p className="site-version">1.2.2</p>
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
      {showComicCredits && (
        <details>
          <summary>Comic credits</summary>
          <p>
            <a href="https://www.peppercarrot.com/en/miniFantasyTheater/001__Silent.html" target="_blank" rel="noreferrer">
              Morning Routine
            </a>{" "}
            and{" "}
            <a href="https://www.peppercarrot.com/en/miniFantasyTheater/010__Silent.html" target="_blank" rel="noreferrer">
              Accept Yourself
            </a>{" "}
            by David Revoy, licensed under{" "}
            <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer">
              CC BY-SA 4.0
            </a>
            .
          </p>
          <p>
            <a href="https://commons.wikimedia.org/wiki/File:Wein_catpoker.jpg" target="_blank" rel="noreferrer">
              Cats Playing Poker
            </a>{" "}
            and{" "}
            <a href="https://commons.wikimedia.org/wiki/File:Wain_cat_--_representative.jpg" target="_blank" rel="noreferrer">
              Cats on the Golf Course
            </a>{" "}
            by Louis Wain.
          </p>
        </details>
      )}
    </footer>
  );
}
