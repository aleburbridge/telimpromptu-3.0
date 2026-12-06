const BOOK_DASH_CREDITS = [
  {
    title: "An unexpected adventure",
    slug: "an-unexpected-adventure",
    creators: "Carina Jooste, Emma Bosman, Nadene Kriel, and Melissa Fagan",
  },
  {
    title: "Goldfish Genius",
    slug: "goldfish-genius",
    creators: "Thea de Klerk, Sam Wilson, Ester Levinrad, and Chenél Ferreira",
  },
  {
    title: "I can dress myself!",
    slug: "i-can-dress-myself",
    creators: "Nontobeko Kunene, Heidel Dedekind, and Bridget Krone",
  },
  {
    title: "Imagine",
    slug: "imagine",
    creators: "Monique Cleghorn, Sope Martins, Sarah McGregor, and Adrie Le Roux",
  },
  {
    title: "Lefa’s Bath",
    slug: "lefas-bath",
    creators: "Marion Drew, Tyra Peter, Ellen Heydenrych, and Kelly Norwood-Young",
  },
  {
    title: "Lost Toy",
    slug: "lost-toy",
    creators: "Natalie Pierre-Eugene, Glynis Lloyd, Sam Beckbessinger, and Amy Slatem",
  },
  {
    title: "Shongololo",
    slug: "shongololo",
    creators: "Tumisang Shongwe, Stefania Origgi, Sarah McGregor, and Matthew Griffiths",
  },
  {
    title: "Springloaded",
    slug: "springloaded",
    creators: "Judith Browne, Thea de Klerk, Sam Wilson, and Chenél Ferreira",
  },
  {
    title: "The Red Umbrella",
    slug: "the-red-umbrella",
    creators: "Reshoketswe Motau, Lenka Knoetze, Chrissie Kritzinger, and Ester Levinrad",
  },
  {
    title: "To The Top!",
    slug: "to-the-top",
    creators: "Clea Mallinson, Natalya Yoro, Julie Smith-Belton, and Carla Lever",
  },
  {
    title: "Toast",
    slug: "toast",
    creators: "Jennifer Jacobs, Helen Moffett, Diane Awerbuck, and Alex Latimer",
  },
  {
    title: "Where’s that cat?",
    slug: "wheres-that-cat",
    creators: "Thea de Klerk, Sam Wilson, Louis Greenberg, and Chenél Ferreira",
  },
];

export default function ComicCredits() {
  return (
    <details className="comic-credits text-sm text-muted">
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
      <p>
        Public-domain excerpts from{" "}
        <a href="https://commons.wikimedia.org/wiki/File:Album_Caran_d%27Ache_-_album_deuxi%C3%A8me_(IA_albumcarandachea00cara).pdf" target="_blank" rel="noreferrer">
          Album Caran d’Ache
        </a>{" "}
        by Caran d’Ache,{" "}
        <a href="https://archive.org/details/stuffnonsense00frosrich" target="_blank" rel="noreferrer">
          Stuff &amp; Nonsense
        </a>{" "}
        by A. B. Frost, and{" "}
        <a href="https://commons.wikimedia.org/wiki/File:Hokusai_manga_-_(the_sketchbooks_of_Hokusai)_(IA_hokusaimangathes01kats).pdf" target="_blank" rel="noreferrer">
          Hokusai Manga
        </a>{" "}
        by Katsushika Hokusai.
      </p>
      <p>
        Public-domain drawings from{" "}
        <a href="https://www.gutenberg.org/files/39604/39604-h/39604-h.htm" target="_blank" rel="noreferrer">
          Burlesques
        </a>{" "}
        by H. M. Bateman and{" "}
        <a href="https://www.gutenberg.org/cache/epub/57325/pg57325-images.html" target="_blank" rel="noreferrer">
          Artful Anticks
        </a>{" "}
        by Oliver Herford.
      </p>
      <p>
        Color illustrations by W. W. Denslow from{" "}
        <a href="https://www.gutenberg.org/cache/epub/43936/pg43936-images.html" target="_blank" rel="noreferrer">
          The Wonderful Wizard of Oz
        </a>,{" "}
        <a href="https://www.gutenberg.org/files/25883/25883-h/25883-h.htm" target="_blank" rel="noreferrer">
          Denslow’s Humpty Dumpty
        </a>, and{" "}
        <a href="https://www.gutenberg.org/cache/epub/18546/pg18546-images.html" target="_blank" rel="noreferrer">
          Denslow’s Mother Goose
        </a>.
      </p>
      <p>
        Color illustrations by Peter Newell from{" "}
        <a href="https://www.gutenberg.org/cache/epub/17104/pg17104-images.html" target="_blank" rel="noreferrer">
          The Rocket Book
        </a>{" "}
        and{" "}
        <a href="https://www.gutenberg.org/files/17254/17254-h/17254-h.htm" target="_blank" rel="noreferrer">
          The Slant Book
        </a>.
      </p>
      <p>
        <a href="https://www.richjohnson.co.uk/drawing/pen/gregor-samsa" target="_blank" rel="noreferrer">
          Gregor Samsa
        </a>{" "}
        by Rich Johnson.
      </p>
      <details>
        <summary>Book Dash stories</summary>
        <a href="https://bookdash.org/" target="_blank" rel="noreferrer">
          <img src="/book-dash-logo.png" alt="Book Dash" width="88" height="44" className="mx-auto" loading="lazy" />
        </a>
        <p>
          Illustrated excerpts from wordless stories originally published by Book Dash under{" "}
          <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">
            CC BY 4.0
          </a>
          . Selected artwork was resized and, in some cases, cropped for Funnies.
        </p>
        <ul className="space-y-2">
          {BOOK_DASH_CREDITS.map(({ slug, title, creators }) => (
            <li key={slug}>
              <a href={`https://bookdash.org/books/${slug}/`} target="_blank" rel="noreferrer">
                {title}
              </a>{" "}
              by {creators}.
            </li>
          ))}
        </ul>
      </details>
    </details>
  );
}
