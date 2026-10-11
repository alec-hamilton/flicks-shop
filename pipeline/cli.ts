import { loadDotEnv } from "./config";
import { main } from "./main";

loadDotEnv();

const args = process.argv.slice(2);

// Ctrl-C, or closing the terminal, stops `seed-tmdb` once it has finished the Titles it is
// searching for, keeping what it found. A second Ctrl-C quits at once.
const stop = new AbortController();
if (args[0] === "seed-tmdb") {
  process.once("SIGINT", () => {
    console.log(
      "Stopping once these Titles are done. Ctrl-C again to quit at once."
    );
    stop.abort();
  });
  process.once("SIGTERM", () => stop.abort());
  process.once("SIGHUP", () => stop.abort());
}

main(args, {
  env: process.env,
  log: (line) => console.log(line),
  signal: stop.signal,
})
  .then((exitCode) => {
    process.exitCode = exitCode;
  })
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
