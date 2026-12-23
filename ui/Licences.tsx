import agpl from "../LICENSE?raw";
import others from "../licences/THIRD-PARTY.txt?raw";
import { BackLink } from "./BackLink";

/** Free Ground's licence and those of the libraries inside it. The texts are built into the app: nothing is loaded. */
export default function Licences() {
  return (
    <main className="about">
      <BackLink fallback="#/about" />
      <h1>Licences</h1>
      <p>
        Free Ground is free software under the GNU Affero General Public License, version 3 or later. It comes with no
        warranty. You may use, change and share it under that licence. Its complete source code
        is at <code>github.com/SuBHo086/Free-Ground</code>.
      </p>
      <details><summary>GNU Affero General Public License</summary><pre className="lic">{agpl}</pre></details>
      <details><summary>Libraries inside the app</summary><pre className="lic">{others}</pre></details>
    </main>
  );
}
