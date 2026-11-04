import { readFileSync } from "node:fs";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Client } from "pg";
import { parseCsv } from "./csv";
import type { StagingRow } from "./staging";
import { legacyCertifications, legacyTitle } from "./testing/fixtures";
import {
  connectTestDatabase,
  loadStagingFixture,
  runSeedTmdb,
  runTransform,
  type SeedTmdbRun,
} from "./testing/testDatabase";
import {
  fakeClock,
  fakeTmdb,
  firstPage,
  tmdbFilm,
  tmdbSeries,
  type FakeTmdb,
} from "./testing/tmdb";
import { TmdbTooManyRequests, TmdbUnavailable } from "./tmdb";

describe("seed-tmdb", () => {
  let db: Client;

  beforeAll(async () => {
    db = await connectTestDatabase();
  });

  afterAll(async () => {
    await db.end();
  });

  /** Builds the clean catalogue the seeder reads from the given legacy Titles. */
  async function catalogue(...title: StagingRow[]): Promise<void> {
    await loadStagingFixture(db, { certification: legacyCertifications, title });
    expect((await runTransform()).exitCode).toBe(0);
  }

  const matchesFile = "tmdb-matches.csv";
  const uncertainList = "review-lists/staff/uncertain-tmdb-matches.csv";

  /** The rows of the TMDB override file a run left, each keyed by column. */
  function matches(run: SeedTmdbRun): Record<string, string>[] {
    const [header, ...rows] = parseCsv(run.overrides[matchesFile]);
    return rows.map((fields) =>
      Object.fromEntries(header.map((column, i) => [column, fields[i]]))
    );
  }

  it("should record an exact title-and-year match as automatic", async () => {
    await catalogue(
      legacyTitle({
        titleid: 1234,
        title1: "THE THIRD MAN",
        yearmade: "1949-01-01 00:00:00",
      })
    );
    const tmdb = fakeTmdb({
      films: {
        "THE THIRD MAN": [
          tmdbFilm({
            id: 1092,
            title: "The Third Man",
            release_date: "1949-08-31",
            poster_path: "/third-man.jpg",
            original_language: "en",
          }),
          tmdbFilm({
            id: 52021,
            title: "The Third Man on the Mountain",
            release_date: "1959-11-10",
          }),
        ],
      },
    });

    const run = await runSeedTmdb(tmdb);

    expect(run.exitCode).toBe(0);
    expect(run.overrides[matchesFile]).toEqual(
      [
        "﻿Title number,Name,Alternative title,Year made,Status,Media type,TMDB ID,Poster path,Original language,Candidates",
        "1234,THE THIRD MAN,,1949,automatic,movie,1092,/third-man.jpg,en,",
        "",
      ].join("\n")
    );
    expect(matches(run)).toHaveLength(1);
  });

  it.each([
    ["one year before", "1948-01-01 00:00:00"],
    ["one year after", "1950-01-01 00:00:00"],
    ["two years before", "1947-01-01 00:00:00"],
    ["two years after", "1951-01-01 00:00:00"],
  ])(
    "should still be confident of a match when the year made is %s TMDB's",
    async (_, yearmade) => {
      await catalogue(
        legacyTitle({ titleid: 1234, title1: "THE THIRD MAN", yearmade })
      );
      const tmdb = fakeTmdb({
        films: {
          "THE THIRD MAN": [
            tmdbFilm({
              id: 1092,
              title: "The Third Man",
              release_date: "1949-08-31",
            }),
          ],
        },
      });

      const run = await runSeedTmdb(tmdb);

      expect(run.exitCode).toBe(0);
      expect(matches(run)).toEqual([
        expect.objectContaining({
          "Title number": "1234",
          Status: "automatic",
          "TMDB ID": "1092",
        }),
      ]);
    }
  );

  describe("a TV episode disc", () => {
    it("should match the series named before its series, season, disc, volume, part or episode number, if it started by the disc's year", async () => {
      await catalogue(
        legacyTitle({
          titleid: 9143,
          title1: "FRIENDS SERIES 6 EPS 17-20",
          yearmade: "1999-01-01 00:00:00",
        }),
        legacyTitle({
          titleid: 7079,
          title1: "STAR TREK VOYAGER 4.4",
          yearmade: "1997-01-01 00:00:00",
        }),
        legacyTitle({
          titleid: 8922,
          title1: "GORMENGHAST PT.1",
          yearmade: "2000-01-01 00:00:00",
        }),
        legacyTitle({
          titleid: 9500,
          title1: "SHAMELESS SERIES 6 DISC 5",
          yearmade: "2009-01-01 00:00:00",
        }),
        legacyTitle({
          titleid: 9700,
          title1: "BLACKADDER (SERIES 2, PART 2)",
          yearmade: "1986-01-01 00:00:00",
        })
      );
      const tmdb = fakeTmdb({
        tv: {
          FRIENDS: [
            tmdbSeries({
              id: 1668,
              name: "Friends",
              first_air_date: "1994-09-22",
            }),
          ],
          "STAR TREK VOYAGER": [
            tmdbSeries({
              id: 1855,
              name: "Star Trek: Voyager",
              first_air_date: "1995-01-16",
            }),
          ],
          BLACKADDER: [
            tmdbSeries({
              id: 7246,
              name: "Blackadder",
              first_air_date: "1983-06-15",
            }),
          ],
          GORMENGHAST: [
            tmdbSeries({
              id: 4398,
              name: "Gormenghast",
              first_air_date: "2000-01-17",
            }),
          ],
          // The American remake started after the disc was made.
          SHAMELESS: [
            tmdbSeries({
              id: 34307,
              name: "Shameless",
              first_air_date: "2011-01-09",
              vote_count: 3000,
            }),
            tmdbSeries({
              id: 1906,
              name: "Shameless",
              first_air_date: "2004-01-13",
              vote_count: 120,
            }),
          ],
        },
      });

      const run = await runSeedTmdb(tmdb);

      expect(tmdb.searches).toContain("tv: FRIENDS");
      expect(
        matches(run).map((m) => [
          m.Name,
          m.Status,
          m["Media type"],
          m["TMDB ID"],
        ])
      ).toEqual([
        ["STAR TREK VOYAGER 4.4", "automatic", "tv", "1855"],
        ["GORMENGHAST PT.1", "automatic", "tv", "4398"],
        ["FRIENDS SERIES 6 EPS 17-20", "automatic", "tv", "1668"],
        ["SHAMELESS SERIES 6 DISC 5", "automatic", "tv", "1906"],
        ["BLACKADDER (SERIES 2, PART 2)", "automatic", "tv", "7246"],
      ]);
    });

    it("should be uncertain between series of the same name that both started by the disc's year", async () => {
      await catalogue(
        legacyTitle({
          titleid: 9600,
          title1: "DOCTOR WHO SERIES 2 DISC 1",
          yearmade: "2006-01-01 00:00:00",
        })
      );
      const tmdb = fakeTmdb({
        tv: {
          "DOCTOR WHO": [
            tmdbSeries({
              id: 57243,
              name: "Doctor Who",
              first_air_date: "2005-03-26",
              vote_count: 3000,
            }),
            tmdbSeries({
              id: 121,
              name: "Doctor Who",
              first_air_date: "1963-11-23",
              vote_count: 500,
            }),
          ],
        },
      });

      const run = await runSeedTmdb(tmdb);

      const [match] = matches(run);
      expect(match.Status).toEqual("uncertain");
      expect(
        JSON.parse(match.Candidates).map((c: { id: number }) => c.id)
      ).toEqual([57243, 121]);
    });

    it("should only look for a series when its name finds no film", async () => {
      await catalogue(
        legacyTitle({
          titleid: 7300,
          title1: "KILL BILL VOL. 1",
          yearmade: "2003-01-01 00:00:00",
        })
      );
      const tmdb = fakeTmdb({
        films: {
          "KILL BILL VOL. 1": [
            tmdbFilm({
              id: 24,
              title: "Kill Bill: Vol. 1",
              release_date: "2003-10-10",
            }),
          ],
        },
      });

      const run = await runSeedTmdb(tmdb);

      expect(tmdb.searches).toEqual([
        "films: KILL BILL VOL. 1",
        "tv: KILL BILL VOL. 1",
      ]);
      expect(matches(run)).toEqual([
        expect.objectContaining({
          Status: "automatic",
          "Media type": "movie",
          "TMDB ID": "24",
        }),
      ]);
    });
  });

  it("should find nothing more than two years from the year made", async () => {
    await catalogue(
      legacyTitle({
        titleid: 1234,
        title1: "THE THIRD MAN",
        yearmade: "1952-01-01 00:00:00",
      })
    );
    const tmdb = fakeTmdb({
      films: {
        "THE THIRD MAN": [
          tmdbFilm({
            id: 1092,
            title: "The Third Man",
            release_date: "1949-08-31",
          }),
        ],
      },
    });

    const run = await runSeedTmdb(tmdb);

    expect(matches(run)).toEqual([expect.objectContaining({ Status: "none" })]);
  });

  it("should be confident of a candidate with its name that has at least 10 votes and 10 times any other's", async () => {
    await catalogue(
      legacyTitle({
        titleid: 147,
        title1: "THUMBELINA",
        yearmade: "1994-01-01 00:00:00",
      }),
      legacyTitle({
        titleid: 70,
        title1: "ANNA CHRISTIE",
        yearmade: "1930-01-01 00:00:00",
      }),
      legacyTitle({
        titleid: 99,
        title1: "THE QUIET ONE",
        yearmade: "1948-01-01 00:00:00",
      })
    );
    const tmdb = fakeTmdb({
      films: {
        THUMBELINA: [
          tmdbFilm({
            id: 28032,
            title: "Thumbelina",
            release_date: "1994-03-30",
            vote_count: 555,
          }),
          tmdbFilm({
            id: 318207,
            title: "Thumbelina",
            release_date: "1993-01-01",
            vote_count: 0,
          }),
          tmdbFilm({
            id: 86641,
            title: "Thumbelina",
            release_date: "1993-12-16",
            vote_count: 4,
          }),
        ],
        // Two versions made the same year, neither 10 times the other.
        "ANNA CHRISTIE": [
          tmdbFilm({
            id: 42812,
            title: "Anna Christie",
            release_date: "1930-02-21",
            vote_count: 59,
          }),
          tmdbFilm({
            id: 238069,
            title: "Anna Christie",
            release_date: "1930-12-22",
            vote_count: 12,
          }),
        ],
        // Too few votes to tell anything apart.
        "THE QUIET ONE": [
          tmdbFilm({
            id: 501,
            title: "The Quiet One",
            release_date: "1948-11-13",
            vote_count: 9,
          }),
          tmdbFilm({
            id: 502,
            title: "The Quiet One",
            release_date: "1949-02-01",
            vote_count: 0,
          }),
        ],
      },
    });

    const run = await runSeedTmdb(tmdb);

    expect(
      matches(run).map((m) => [m["Title number"], m.Status, m["TMDB ID"]])
    ).toEqual([
      ["70", "uncertain", ""],
      ["99", "uncertain", ""],
      ["147", "automatic", "28032"],
    ]);
  });

  it("should leave out results with no year when the Title has a year made", async () => {
    await catalogue(
      legacyTitle({
        titleid: 4,
        title1: "AVALON",
        yearmade: "1990-01-01 00:00:00",
      }),
      legacyTitle({
        titleid: 35,
        title1: "ERASERHEAD",
        yearmade: "1980-01-01 00:00:00",
      })
    );
    const tmdb = fakeTmdb({
      films: {
        AVALON: [
          tmdbFilm({ id: 2302, title: "Avalon", release_date: "1990-10-05" }),
          tmdbFilm({ id: 1593121, title: "Avalon", release_date: "" }),
        ],
        ERASERHEAD: [
          tmdbFilm({
            id: 1423815,
            title: "Eraserheads: The Final Set Concert",
            release_date: "",
          }),
        ],
      },
    });

    const run = await runSeedTmdb(tmdb);

    expect(matches(run).map((m) => [m.Status, m["TMDB ID"]])).toEqual([
      ["automatic", "2302"],
      ["none", ""],
    ]);
  });

  it("should search by a name without its note in brackets, or its article at the end", async () => {
    await catalogue(
      legacyTitle({
        titleid: 1,
        title1: "THE FLY (ORIGINAL)",
        yearmade: "1958-01-01 00:00:00",
      }),
      legacyTitle({
        titleid: 2,
        title1: "DEAD LANDS, THE",
        yearmade: "2014-01-01 00:00:00",
      })
    );
    const tmdb = fakeTmdb({
      films: {
        "THE FLY": [
          tmdbFilm({ id: 11815, title: "The Fly", release_date: "1958-07-16" }),
        ],
        "THE DEAD LANDS": [
          tmdbFilm({
            id: 238603,
            title: "The Dead Lands",
            release_date: "2014-10-30",
          }),
        ],
      },
    });

    const run = await runSeedTmdb(tmdb);

    expect([...tmdb.searches].sort()).toEqual([
      "films: THE DEAD LANDS",
      "films: THE FLY",
      "tv: THE DEAD LANDS",
      "tv: THE FLY",
    ]);
    expect(matches(run).map((m) => [m.Name, m.Status, m["TMDB ID"]])).toEqual([
      ["THE FLY (ORIGINAL)", "automatic", "11815"],
      ["DEAD LANDS, THE", "automatic", "238603"],
    ]);
  });

  it("should match names whether or not they start with The, A or An", async () => {
    await catalogue(
      legacyTitle({
        titleid: 60,
        title1: "THE NIGHT OF THE LIVING DEAD",
        yearmade: "1968-01-01 00:00:00",
      }),
      legacyTitle({
        titleid: 108,
        title1: "AMERICAN WEREWOLF IN LONDON",
        yearmade: "1981-01-01 00:00:00",
      })
    );
    const tmdb = fakeTmdb({
      films: {
        "THE NIGHT OF THE LIVING DEAD": [
          tmdbFilm({
            id: 10331,
            title: "Night of the Living Dead",
            release_date: "1968-10-04",
          }),
        ],
        "AMERICAN WEREWOLF IN LONDON": [
          tmdbFilm({
            id: 814,
            title: "An American Werewolf in London",
            release_date: "1981-08-21",
          }),
        ],
      },
    });

    const run = await runSeedTmdb(tmdb);

    expect(matches(run).map((m) => [m.Status, m["TMDB ID"]])).toEqual([
      ["automatic", "10331"],
      ["automatic", "814"],
    ]);
  });

  it("should match names ignoring case, accents, spacing and punctuation", async () => {
    await catalogue(
      legacyTitle({
        titleid: 1,
        title1: "AMELIE",
        yearmade: "2001-01-01 00:00:00",
      }),
      legacyTitle({
        titleid: 2,
        title1: "WHAT'S EATING GILBERT GRAPE?",
        yearmade: "1993-01-01 00:00:00",
      })
    );
    const tmdb = fakeTmdb({
      films: {
        AMELIE: [
          tmdbFilm({
            id: 194,
            title: "Amélie",
            original_title: "Le Fabuleux Destin d'Amélie Poulain",
            release_date: "2001-04-25",
          }),
        ],
        "WHAT'S EATING GILBERT GRAPE?": [
          tmdbFilm({
            id: 1587,
            title: "What's Eating Gilbert Grape",
            release_date: "1993-12-17",
          }),
        ],
      },
    });

    const run = await runSeedTmdb(tmdb);

    expect(matches(run).map((m) => [m.Status, m["TMDB ID"]])).toEqual([
      ["automatic", "194"],
      ["automatic", "1587"],
    ]);
  });

  it("should find a foreign Title by its alternative title when its name finds nothing certain", async () => {
    await catalogue(
      legacyTitle({
        titleid: 7001,
        title1: "LOVE'S A BITCH",
        title2: "AMORES PERROS",
        yearmade: "2000-01-01 00:00:00",
      })
    );
    const tmdb = fakeTmdb({
      films: {
        "LOVE'S A BITCH": [
          tmdbFilm({
            id: 90210,
            title: "Love Is a Bitch",
            release_date: "2001-05-01",
          }),
        ],
        "AMORES PERROS": [
          tmdbFilm({
            id: 55,
            title: "Amores Perros",
            original_title: "Amores perros",
            release_date: "2000-06-16",
            poster_path: "/amores-perros.jpg",
            original_language: "es",
          }),
        ],
      },
    });

    const run = await runSeedTmdb(tmdb);

    expect(matches(run)).toEqual([
      expect.objectContaining({
        "Title number": "7001",
        "Alternative title": "AMORES PERROS",
        Status: "automatic",
        "Media type": "movie",
        "TMDB ID": "55",
        "Poster path": "/amores-perros.jpg",
        "Original language": "es",
      }),
    ]);
  });

  it("should find a TV series, searching films and TV by name", async () => {
    await catalogue(
      legacyTitle({
        titleid: 3120,
        title1: "FAWLTY TOWERS",
        yearmade: "1975-01-01 00:00:00",
      })
    );
    const tmdb = fakeTmdb({
      films: {
        "FAWLTY TOWERS": [
          tmdbFilm({
            id: 40411,
            title: "Fawlty Towers: Re-Opened",
            release_date: "2009-05-24",
          }),
        ],
      },
      tv: {
        "FAWLTY TOWERS": [
          tmdbSeries({
            id: 2382,
            name: "Fawlty Towers",
            first_air_date: "1975-09-19",
            poster_path: "/fawlty-towers.jpg",
          }),
        ],
      },
    });

    const run = await runSeedTmdb(tmdb);

    expect(tmdb.searches).toEqual([
      "films: FAWLTY TOWERS",
      "tv: FAWLTY TOWERS",
    ]);
    expect(matches(run)).toEqual([
      expect.objectContaining({
        "Title number": "3120",
        Status: "automatic",
        "Media type": "tv",
        "TMDB ID": "2382",
        "Poster path": "/fawlty-towers.jpg",
        "Original language": "en",
      }),
    ]);
  });

  it("should record none when neither of a Title's names finds anything", async () => {
    await catalogue(
      legacyTitle({
        titleid: 8800,
        title1: "THE KNACK... AND HOW TO GET IT",
        title2: "THE KNACK",
        yearmade: "1965-01-01 00:00:00",
      })
    );
    const tmdb = fakeTmdb({
      // Not a year TMDB's film could be the Title's.
      films: {
        "THE KNACK": [
          tmdbFilm({
            id: 3053,
            title: "The Knack",
            release_date: "1985-05-02",
          }),
        ],
      },
    });

    const run = await runSeedTmdb(tmdb);

    expect(tmdb.searches).toEqual([
      "films: THE KNACK... AND HOW TO GET IT",
      "tv: THE KNACK... AND HOW TO GET IT",
      "films: THE KNACK",
      "tv: THE KNACK",
    ]);
    expect(matches(run)).toEqual([
      {
        "Title number": "8800",
        Name: "THE KNACK... AND HOW TO GET IT",
        "Alternative title": "THE KNACK",
        "Year made": "1965",
        Status: "none",
        "Media type": "",
        "TMDB ID": "",
        "Poster path": "",
        "Original language": "",
        Candidates: "",
      },
    ]);
    expect(run.files[uncertainList]).toEqual(
      "﻿Title number,Name,Alternative title,Year made,Candidates,Default,Decision\n"
    );
  });

  describe("with a TMDB override file", () => {
    /** A Title of each outcome: automatic (1234), uncertain (4410) and none (8800). */
    const decided = [
      legacyTitle({
        titleid: 1234,
        title1: "THE THIRD MAN",
        yearmade: "1949-01-01 00:00:00",
      }),
      legacyTitle({
        titleid: 4410,
        title1: "THE LADYKILLERS",
        yearmade: "1900-01-01 00:00:00",
      }),
      legacyTitle({
        titleid: 8800,
        title1: "THE KNACK",
        yearmade: "1965-01-01 00:00:00",
      }),
    ];
    const brief = legacyTitle({
      titleid: 5678,
      title1: "BRIEF ENCOUNTER",
      yearmade: "1945-01-01 00:00:00",
    });
    const recorded = {
      films: {
        "THE THIRD MAN": [
          tmdbFilm({
            id: 1092,
            title: "The Third Man",
            release_date: "1949-08-31",
          }),
        ],
        "THE LADYKILLERS": [
          tmdbFilm({
            id: 5506,
            title: "The Ladykillers",
            release_date: "1955-12-08",
          }),
          tmdbFilm({
            id: 5516,
            title: "The Ladykillers",
            release_date: "2004-03-26",
          }),
        ],
        "BRIEF ENCOUNTER": [
          tmdbFilm({
            id: 851,
            title: "Brief Encounter",
            release_date: "1945-11-24",
          }),
        ],
      },
    };

    it("should never search for a Title that already has a decision, whatever it is", async () => {
      await catalogue(...decided);
      const first = await runSeedTmdb(fakeTmdb(recorded));
      // A later backup has a new Title.
      await catalogue(...decided, brief);
      const tmdb = fakeTmdb(recorded);

      const second = await runSeedTmdb(tmdb, { overrides: first.overrides });

      expect(second.exitCode).toBe(0);
      expect(tmdb.searches).toEqual([
        "films: BRIEF ENCOUNTER",
        "tv: BRIEF ENCOUNTER",
      ]);
      expect(matches(second).map((m) => [m["Title number"], m.Status])).toEqual(
        [
          ["1234", "automatic"],
          ["4410", "uncertain"],
          ["5678", "automatic"],
          ["8800", "none"],
        ]
      );
      expect(
        matches(second).filter((m) => m["Title number"] !== "5678")
      ).toEqual(matches(first));
      // Every run lists every uncertain match, not only those it found.
      expect(second.files[uncertainList]).toEqual(first.files[uncertainList]);
      expect(second.files[uncertainList]).toContain("4410,THE LADYKILLERS");
    });

    it("should report how many Titles it searched for and how many have each status, writing the summary to its run folder", async () => {
      await catalogue(...decided);
      const first = await runSeedTmdb(fakeTmdb(recorded));
      await catalogue(...decided, brief);

      const run = await runSeedTmdb(fakeTmdb(recorded), {
        overrides: first.overrides,
      });

      const summary = [
        "Searched TMDB for 1 Title",
        "",
        "Titles by TMDB match status, in tmdb-matches.csv",
        "  confirmed: 0",
        "  automatic: 2",
        "  uncertain: 1",
        "  none: 1",
        "",
        "Review lists",
        "  review-lists/staff/uncertain-tmdb-matches.csv: 1 row, for Dave or staff",
      ].join("\n");
      expect(run.log.join("\n")).toContain(summary);
      expect(run.files["seeding.txt"]).toContain(summary);
      expect(run.files["seeding.txt"]).toMatch(
        /^TMDB seeding run .+: PASSED\n/
      );
    });

    it("should search for nothing while the file is invalid, naming the file and row, and leave it as it is", async () => {
      await catalogue(...decided);
      const invalid =
        "Title number,Status,Media type,TMDB ID,Poster path,Original language,Candidates\n" +
        "1234,probable,movie,1092,,,\n";
      const tmdb = fakeTmdb(recorded);

      const run = await runSeedTmdb(tmdb, {
        overrides: { [matchesFile]: invalid },
      });

      expect(run.exitCode).toBe(1);
      expect(tmdb.searches).toEqual([]);
      expect(run.overrides[matchesFile]).toEqual(invalid);
      expect(run.log).toContain(
        '  tmdb-matches.csv row 2: Status "probable" is not confirmed, automatic, uncertain or none'
      );
    });

    it("should write a file that passes every transform's override checks", async () => {
      const hamlet = legacyTitle({
        titleid: 4411,
        title1: "HAMLET",
        yearmade: "1900-01-01 00:00:00",
      });
      await catalogue(...decided, hamlet);
      const seeded = await runSeedTmdb(
        fakeTmdb({
          films: {
            ...recorded.films,
            HAMLET: [
              tmdbFilm({
                id: 10688,
                title: "Hamlet",
                release_date: "1948-05-04",
              }),
              tmdbFilm({
                id: 10549,
                title: "Hamlet",
                release_date: "1996-12-25",
              }),
            ],
          },
        })
      );
      const folder = await mkdtemp(path.join(tmpdir(), "flicks-shop-list-"));
      await writeFile(
        path.join(folder, "list.csv"),
        "Title number,Decision\n4410,1\n"
      );
      const run = await runSeedTmdb(fakeTmdb({}), {
        overrides: seeded.overrides,
        args: [path.join(folder, "list.csv")],
      });

      const transformed = await runTransform(run.overrides);

      expect(matches(run).map((m) => m.Status)).toEqual([
        "automatic",
        "confirmed",
        "uncertain",
        "none",
      ]);
      expect(transformed.report.invalidOverrides).toEqual([]);
      expect(transformed.exitCode).toBe(0);
    });
  });

  describe("stopped part-way", () => {
    /** Titles 1 to `n`, called REEL 1 to REEL `n`. */
    function reels(n: number): StagingRow[] {
      return Array.from({ length: n }, (_, i) =>
        legacyTitle({ titleid: i + 1, title1: `REEL ${i + 1}` })
      );
    }

    /** The Titles a run searched for, by Title number, from its searches. */
    function searchedFor(tmdb: FakeTmdb): number[] {
      const numbers = tmdb.searches.map((s) => Number(s.split("REEL ")[1]));
      return [...new Set(numbers)].sort((a, b) => a - b);
    }

    function titleNumbers(run: SeedTmdbRun): number[] {
      return matches(run).map((m) => Number(m["Title number"]));
    }

    it("should keep what it found when stopped, and search only for the rest when run again", async () => {
      await catalogue(...reels(12));
      const stop = new AbortController();
      // Stopped while searching, it finishes the Titles it is searching for.
      const first = await runSeedTmdb(
        fakeTmdb({}, (searches) => {
          if (searches.length === 3) {
            stop.abort();
          }
        }),
        { signal: stop.signal }
      );

      const found = titleNumbers(first);
      expect(first.exitCode).toBe(1);
      expect(found.length).toBeGreaterThan(0);
      expect(found.length).toBeLessThan(12);
      expect(first.log).toContain(
        `Stopped with ${12 - found.length} Titles still to search for. Run again to carry on.`
      );

      const tmdb = fakeTmdb({});
      const second = await runSeedTmdb(tmdb, { overrides: first.overrides });

      expect(second.exitCode).toBe(0);
      expect(searchedFor(tmdb)).toEqual(
        reels(12)
          .map((_, i) => i + 1)
          .filter((n) => !found.includes(n))
      );
      expect(titleNumbers(second)).toEqual(reels(12).map((_, i) => i + 1));
    });

    it("should keep what it found when a search fails, and search for the rest next run", async () => {
      await catalogue(...reels(12));
      const first = await runSeedTmdb(
        fakeTmdb({}, (searches) => {
          if (searches[searches.length - 1] === "films: REEL 2") {
            throw new Error("fetch failed");
          }
        })
      );

      const found = titleNumbers(first);
      expect(first.exitCode).toBe(1);
      expect(found).not.toContain(2);
      expect(first.log[0]).toMatch(/^TMDB seeding run .+: FAILED$/);
      expect(first.log).toEqual(
        expect.arrayContaining([
          "Searching TMDB for Title 2 failed: fetch failed",
          `Stopped with ${12 - found.length} Titles still to search for. Run again to carry on.`,
        ])
      );

      const tmdb = fakeTmdb({});
      const second = await runSeedTmdb(tmdb, { overrides: first.overrides });

      expect(searchedFor(tmdb)).toContain(2);
      expect(titleNumbers(second)).toEqual(reels(12).map((_, i) => i + 1));
    });

    it("should save what it has found every 100 Titles, so a run that dies loses little", async () => {
      await catalogue(...reels(150));
      const overridesDir = await mkdtemp(
        path.join(tmpdir(), "flicks-shop-overrides-")
      );
      let saved = "";
      const tmdb = fakeTmdb({}, (searches) => {
        // Searching for the last Title, where the run could die.
        if (searches[searches.length - 1] === "films: REEL 150") {
          saved = readFileSync(path.join(overridesDir, matchesFile), "utf8");
        }
      });

      await runSeedTmdb(tmdb, { overridesDir });

      const [, ...rows] = parseCsv(saved);
      expect(rows.length).toBeGreaterThanOrEqual(100);
      expect(rows.map(([titleNumber]) => titleNumber)).not.toContain("150");
    });

    it("should search for several Titles at once", async () => {
      await catalogue(...reels(20));
      const tmdb = fakeTmdb({});

      await runSeedTmdb(tmdb);

      expect(tmdb.mostAtOnce).toBeGreaterThan(1);
    });
  });

  describe("a reviewer's decisions on the uncertain list", () => {
    /** Three Titles of unknown year, each with two candidates. */
    const uncertain = [
      legacyTitle({
        titleid: 4410,
        title1: "THE LADYKILLERS",
        yearmade: "1900-01-01 00:00:00",
      }),
      legacyTitle({
        titleid: 4411,
        title1: "HAMLET",
        yearmade: "1900-01-01 00:00:00",
      }),
      legacyTitle({
        titleid: 4412,
        title1: "THE 39 STEPS",
        yearmade: "1900-01-01 00:00:00",
      }),
    ];
    const recorded = {
      films: {
        "THE LADYKILLERS": [
          tmdbFilm({
            id: 5506,
            title: "The Ladykillers",
            release_date: "1955-12-08",
          }),
          tmdbFilm({
            id: 5516,
            title: "The Ladykillers",
            release_date: "2004-03-26",
            poster_path: "/ladykillers-2004.jpg",
          }),
        ],
        HAMLET: [
          tmdbFilm({ id: 10688, title: "Hamlet", release_date: "1948-05-04" }),
          tmdbFilm({ id: 10549, title: "Hamlet", release_date: "1996-12-25" }),
        ],
        "THE 39 STEPS": [
          tmdbFilm({
            id: 260,
            title: "The 39 Steps",
            release_date: "1935-06-06",
          }),
          tmdbFilm({
            id: 19971,
            title: "The 39 Steps",
            release_date: "1959-03-23",
          }),
        ],
      },
    };

    /** Saves a filled-in list where a developer might, and returns its path. */
    async function save(list: string): Promise<string> {
      const folder = await mkdtemp(path.join(tmpdir(), "flicks-shop-list-"));
      const file = path.join(folder, "uncertain-tmdb-matches.csv");
      await writeFile(file, list);
      return file;
    }

    it("should record a reviewer's choice as confirmed, a candidate or None, which later runs keep", async () => {
      await catalogue(...uncertain);
      const listed = await runSeedTmdb(fakeTmdb(recorded));
      // The reviewer chooses the remake, says Hamlet is neither and leaves the last blank.
      const filledIn = listed.files[uncertainList]
        .replace('movie/5516",None,', 'movie/5516",None,2')
        .replace('movie/10549",None,', 'movie/10549",None, none ');
      const tmdb = fakeTmdb(recorded);

      const decided = await runSeedTmdb(tmdb, {
        overrides: listed.overrides,
        args: [await save(filledIn)],
      });

      expect(decided.exitCode).toBe(0);
      expect(tmdb.searches).toEqual([]);
      expect(decided.log).toContain(
        "Recorded 2 decisions from the uncertain list."
      );
      const [ladykillers, hamlet, steps] = matches(decided);
      const before = matches(listed);
      expect(ladykillers).toEqual({
        ...before[0],
        Status: "confirmed",
        "Media type": "movie",
        "TMDB ID": "5516",
        "Poster path": "/ladykillers-2004.jpg",
        "Original language": "en",
      });
      expect(hamlet).toEqual({ ...before[1], Status: "confirmed" });
      expect(steps).toEqual(before[2]);
      expect(
        decided.files[uncertainList].split("\n").map((line) => line.slice(0, 4))
      ).toEqual(["﻿Tit", "4412", "2. T", ""]);

      const later = await runSeedTmdb(fakeTmdb(recorded), {
        overrides: decided.overrides,
      });

      expect(later.overrides[matchesFile]).toEqual(
        decided.overrides[matchesFile]
      );
    });

    it("should let a reviewer change a decision with a later list", async () => {
      await catalogue(...uncertain);
      const listed = await runSeedTmdb(fakeTmdb(recorded));
      const list = await save("Title number,Decision\n4410,2\n");
      const decided = await runSeedTmdb(fakeTmdb(recorded), {
        overrides: listed.overrides,
        args: [list],
      });

      const changed = await runSeedTmdb(fakeTmdb(recorded), {
        overrides: decided.overrides,
        args: [await save("Title number,Decision\n4410,1\n")],
      });

      expect(matches(changed)[0]).toEqual(
        expect.objectContaining({ Status: "confirmed", "TMDB ID": "5506" })
      );
    });

    it.each([
      [
        "with no Decision column",
        "Title number,Default\n4410,2\n",
        [{ row: 1, problem: "No Decision column" }],
      ],
      [
        "with a decision that isn't None or a candidate's number",
        "Title number,Decision\n4410,the remake\n",
        [
          {
            row: 2,
            problem:
              'Decision "the remake" is not None or a candidate\'s number',
          },
        ],
      ],
      [
        "choosing a candidate the Title doesn't have",
        "Title number,Decision\n4411,None\n4410,3\n",
        [{ row: 3, problem: "Title 4410 has candidates 1 to 2, not 3" }],
      ],
      [
        "deciding for a Title with no candidates",
        "Title number,Decision\n1234,1\n",
        [
          {
            row: 2,
            problem: "Title 1234 has no TMDB candidates to choose from",
          },
        ],
      ],
      [
        "with contradictory rows",
        "Title number,Decision\n4410,1\n4410,2\n",
        [
          { row: 2, problem: "Contradicts row 3" },
          { row: 3, problem: "Contradicts row 2" },
        ],
      ],
    ])(
      "should record nothing and search for nothing from a list %s, naming the file and row",
      async (_, list, problems) => {
        await catalogue(...uncertain);
        const listed = await runSeedTmdb(fakeTmdb(recorded));
        const file = await save(list);
        const tmdb = fakeTmdb(recorded);

        const run = await runSeedTmdb(tmdb, {
          overrides: listed.overrides,
          args: [file],
        });

        expect(run.exitCode).toBe(1);
        expect(tmdb.searches).toEqual([]);
        expect(run.overrides).toEqual(listed.overrides);
        expect(run.log).toEqual(
          expect.arrayContaining(
            problems.map((p) => `  ${file} row ${p.row}: ${p.problem}`)
          )
        );
      }
    );
  });

  describe("TMDB's rate limit", () => {
    it("should search no more than TMDB's limit of about 40 times in any second", async () => {
      await catalogue(
        ...Array.from({ length: 50 }, (_, i) =>
          legacyTitle({ titleid: i + 1, title1: `REEL ${i + 1}` })
        )
      );
      const clock = fakeClock();
      const times: number[] = [];
      const tmdb = fakeTmdb({}, () => {
        times.push(clock.now());
      });

      const run = await runSeedTmdb(tmdb, { clock });

      expect(run.exitCode).toBe(0);
      expect(times).toHaveLength(100);
      const busiestSecond = Math.max(
        ...times.map((t) => times.filter((u) => u >= t && u < t + 1000).length)
      );
      expect(busiestSecond).toBeLessThanOrEqual(40);
    });

    it("should wait as long as TMDB asks when it says too many requests, then search again", async () => {
      await catalogue(
        legacyTitle({
          titleid: 1234,
          title1: "THE THIRD MAN",
          yearmade: "1949-01-01 00:00:00",
        })
      );
      const clock = fakeClock();
      const times: number[] = [];
      const tmdb = fakeTmdb(
        {
          films: {
            "THE THIRD MAN": [
              tmdbFilm({
                id: 1092,
                title: "The Third Man",
                release_date: "1949-08-31",
              }),
            ],
          },
        },
        (searches) => {
          times.push(clock.now());
          if (searches.length === 1) {
            throw new TmdbTooManyRequests(10);
          }
        }
      );

      const run = await runSeedTmdb(tmdb, { clock });

      expect(run.exitCode).toBe(0);
      expect(tmdb.searches).toEqual([
        "films: THE THIRD MAN",
        "films: THE THIRD MAN",
        "tv: THE THIRD MAN",
      ]);
      expect(times[1] - times[0]).toBeGreaterThanOrEqual(10_000);
      expect(matches(run)).toEqual([
        expect.objectContaining({ Status: "automatic", "TMDB ID": "1092" }),
      ]);
    });

    it("should give up on a Title, keeping what it found, when TMDB keeps saying too many requests", async () => {
      await catalogue(legacyTitle({ titleid: 1234, title1: "THE THIRD MAN" }));
      const tmdb = fakeTmdb({}, () => {
        throw new TmdbTooManyRequests(1);
      });

      const run = await runSeedTmdb(tmdb);

      expect(run.exitCode).toBe(1);
      expect(tmdb.searches).toHaveLength(5);
      expect(run.log).toContain(
        "Searching TMDB for Title 1234 failed: TMDB said too many requests 5 times running"
      );
    });

    it("should wait 5 seconds, then 10, and so on, each time TMDB doesn't answer, and search again", async () => {
      await catalogue(
        legacyTitle({
          titleid: 1234,
          title1: "THE THIRD MAN",
          yearmade: "1949-01-01 00:00:00",
        })
      );
      const clock = fakeClock();
      const times: number[] = [];
      const tmdb = fakeTmdb(
        {
          films: {
            "THE THIRD MAN": [
              tmdbFilm({
                id: 1092,
                title: "The Third Man",
                release_date: "1949-08-31",
              }),
            ],
          },
        },
        (searches) => {
          times.push(clock.now());
          if (searches.length <= 2) {
            throw new TmdbUnavailable(
              "The operation was aborted due to timeout"
            );
          }
        }
      );

      const run = await runSeedTmdb(tmdb, { clock });

      expect(run.exitCode).toBe(0);
      expect(times.slice(0, 3)).toEqual([0, 5_000, 15_000]);
      expect(tmdb.searches).toEqual([
        "films: THE THIRD MAN",
        "films: THE THIRD MAN",
        "films: THE THIRD MAN",
        "tv: THE THIRD MAN",
      ]);
      expect(matches(run)).toEqual([
        expect.objectContaining({ Status: "automatic", "TMDB ID": "1092" }),
      ]);
    });

    it("should give up on a Title TMDB doesn't answer five times running, keeping what it found", async () => {
      await catalogue(
        legacyTitle({ titleid: 1234, title1: "THE THIRD MAN" }),
        legacyTitle({ titleid: 5678, title1: "BRIEF ENCOUNTER" })
      );
      const tmdb = fakeTmdb({}, (searches) => {
        if (searches[searches.length - 1].endsWith("BRIEF ENCOUNTER")) {
          throw new TmdbUnavailable("The operation was aborted due to timeout");
        }
      });

      const run = await runSeedTmdb(tmdb);

      expect(
        tmdb.searches.filter((s) => s.endsWith("BRIEF ENCOUNTER"))
      ).toHaveLength(5);
      expect(run.exitCode).toBe(1);
      expect(run.log).toContain(
        "Searching TMDB for Title 5678 failed: TMDB didn't answer 5 times running: The operation was aborted due to timeout"
      );
      expect(matches(run).map((m) => m["Title number"])).toEqual(["1234"]);
    });
  });

  it("should be uncertain when its name finds two matches, whatever its alternative title finds", async () => {
    await catalogue(
      legacyTitle({
        titleid: 2208,
        title1: "THE VANISHING",
        title2: "SPOORLOOS",
        yearmade: "1988-01-01 00:00:00",
      })
    );
    const vanishing = tmdbFilm({
      id: 1561,
      title: "The Vanishing",
      original_title: "Spoorloos",
      release_date: "1988-10-27",
    });
    const tmdb = fakeTmdb({
      films: {
        "THE VANISHING": [
          vanishing,
          tmdbFilm({
            id: 9661,
            title: "The Vanishing",
            release_date: "1989-01-12",
          }),
        ],
        SPOORLOOS: [vanishing],
      },
    });

    const run = await runSeedTmdb(tmdb);

    const [match] = matches(run);
    expect(match.Status).toEqual("uncertain");
    expect(
      JSON.parse(match.Candidates).map((c: { id: number }) => c.id)
    ).toEqual([1561, 9661]);
  });

  it("should also search within its year made when TMDB has more than a page of results", async () => {
    await catalogue(
      legacyTitle({
        titleid: 6100,
        title1: "HOME",
        yearmade: "2008-01-01 00:00:00",
      })
    );
    const otherHomes = Array.from({ length: 20 }, (_, i) =>
      tmdbFilm({
        id: 9000 + i,
        title: "Home",
        release_date: `${1950 + i}-06-01`,
      })
    );
    const tmdb = fakeTmdb({
      films: {
        HOME: firstPage(otherHomes, 4),
        "HOME in 2008": [
          tmdbFilm({
            id: 33988,
            title: "Home",
            release_date: "2008-12-03",
            original_language: "fr",
          }),
        ],
      },
    });

    const run = await runSeedTmdb(tmdb);

    expect(tmdb.searches).toEqual([
      "films: HOME",
      "tv: HOME",
      "films: HOME in 2008",
    ]);
    expect(matches(run)).toEqual([
      expect.objectContaining({ Status: "automatic", "TMDB ID": "33988" }),
    ]);
  });

  describe("a remake", () => {
    const ladykillers = fakeTmdb({
      films: {
        "THE LADYKILLERS": [
          tmdbFilm({
            id: 5506,
            title: "The Ladykillers",
            release_date: "1955-12-08",
            poster_path: "/ladykillers-1955.jpg",
          }),
          tmdbFilm({
            id: 5516,
            title: "The Ladykillers",
            release_date: "2004-03-26",
            poster_path: null,
          }),
        ],
      },
    });

    it("should match the version its year made picks out", async () => {
      await catalogue(
        legacyTitle({
          titleid: 4410,
          title1: "THE LADYKILLERS",
          yearmade: "2004-01-01 00:00:00",
        })
      );

      const run = await runSeedTmdb(ladykillers);

      expect(matches(run)).toEqual([
        expect.objectContaining({
          "Title number": "4410",
          Status: "automatic",
          "TMDB ID": "5516",
          "Poster path": "",
        }),
      ]);
    });

    it("should be uncertain when the year can't tell the versions apart, listing both for Dave or staff", async () => {
      // The legacy 1900 year means unknown.
      await catalogue(
        legacyTitle({
          titleid: 4410,
          title1: "THE LADYKILLERS",
          yearmade: "1900-01-01 00:00:00",
        })
      );

      const run = await runSeedTmdb(ladykillers);

      expect(run.exitCode).toBe(0);
      const [match] = matches(run);
      expect(match).toEqual({
        "Title number": "4410",
        Name: "THE LADYKILLERS",
        "Alternative title": "",
        "Year made": "",
        Status: "uncertain",
        "Media type": "",
        "TMDB ID": "",
        "Poster path": "",
        "Original language": "",
        Candidates: expect.any(String),
      });
      expect(JSON.parse(match.Candidates)).toEqual([
        {
          media_type: "movie",
          id: 5506,
          title: "The Ladykillers",
          original_title: "The Ladykillers",
          year: 1955,
          poster_path: "/ladykillers-1955.jpg",
          original_language: "en",
          vote_count: 1000,
        },
        {
          media_type: "movie",
          id: 5516,
          title: "The Ladykillers",
          original_title: "The Ladykillers",
          year: 2004,
          poster_path: null,
          original_language: "en",
          vote_count: 1000,
        },
      ]);
      expect(run.files[uncertainList]).toEqual(
        [
          "﻿Title number,Name,Alternative title,Year made,Candidates,Default,Decision",
          '4410,THE LADYKILLERS,,,"1. The Ladykillers (1955, film): https://www.themoviedb.org/movie/5506',
          '2. The Ladykillers (2004, film): https://www.themoviedb.org/movie/5516",None,',
          "",
        ].join("\n")
      );
    });
  });
});
