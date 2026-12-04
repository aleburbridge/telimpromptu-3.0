export default function ComicCredits() {
  return (
    <details className="comic-credits text-sm text-muted">
      <summary className="cursor-pointer">Comic credits</summary>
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
  );
}
