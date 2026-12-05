import { Link } from "react-router-dom";
import { COMICS_TITLE } from "../constants/gameTypes";

export default function SiteHeader({ comics, home = "/" }) {
  return (
    <header className="site-header">
      <Link to={home} className="wordmark">
        {comics ? `Telimpromptu ${COMICS_TITLE}` : "Telimpromptu"}
      </Link>
    </header>
  );
}
