import { loadDotEnv } from "./config";
import { main } from "./main";

loadDotEnv();

main(process.argv.slice(2), {
  env: process.env,
  log: (line) => console.log(line),
})
  .then((exitCode) => {
    process.exitCode = exitCode;
  })
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
