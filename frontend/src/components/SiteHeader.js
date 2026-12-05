import { Link } from "react-router-dom";
import { FUNNIES_TITLE } from "../constants/gameTypes";

export default function SiteHeader({ comics, home = "/" }) {
  return (
    <header className="site-header">
      <Link to={home} className="wordmark">
        {comics ? `Telimpromptu ${FUNNIES_TITLE}` : "Telimpromptu"}
      </Link>
    </header>
  );
}
