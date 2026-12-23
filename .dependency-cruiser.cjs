// Module boundaries (architecture rules R1, R2, R3). Run with: pnpm boundaries

const questionBank = "^(packages/question-bank/|@academic-classes/question-bank)";

/** @type {import("dependency-cruiser").IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: "question-bank-only-from-composition-root",
      comment:
        "The Question Bank becomes a separate product later. Other code uses its types from packages/contracts; only the files that assemble the API, or its test database, may import the package itself.",
      severity: "error",
      from: { pathNot: "^(packages/question-bank/|apps/api/src/(app\\.module|cli/(migrate|sample-data))\\.ts$|apps/api/test/staff-app\\.ts$)" },
      to: { path: questionBank },
    },
    {
      name: "question-bank-stays-independent",
      comment:
        "The Question Bank must be able to move to another repository, so it may use only contracts and db.",
      severity: "error",
      from: { path: "^packages/question-bank/" },
      to: {
        path: "^(apps/|packages/)",
        pathNot: "^packages/(question-bank|contracts|db|testing)/",
      },
    },
    {
      name: "contracts-depend-on-nothing",
      comment: "Contracts are shared by every app, so they cannot pull in an app or another package.",
      severity: "error",
      from: { path: "^packages/contracts/" },
      to: { path: "^(apps/|packages/)", pathNot: "^packages/contracts/" },
    },
    {
      name: "db-knows-no-module",
      comment: "packages/db is technical. It must not know about any business module.",
      severity: "error",
      from: { path: "^packages/db/" },
      to: { path: "^(apps/|packages/)", pathNot: "^packages/(db|testing)/" },
    },
    {
      name: "web-uses-contracts-only",
      comment: "The web app talks to the API over HTTP. It may share only types and schemas.",
      severity: "error",
      from: { path: "^apps/web/" },
      to: {
        path: "^(apps/api/|packages/|@academic-classes/)",
        pathNot: "^(packages/|@academic-classes/)contracts/",
      },
    },
    {
      name: "api-module-only-through-index",
      comment: "R1: use another module only through its index.ts.",
      severity: "error",
      from: { path: "^apps/api/src/modules/([^/]+)/" },
      to: {
        path: "^apps/api/src/modules/[^/]+/",
        pathNot: "^apps/api/src/modules/($1/|[^/]+/index\\.ts$)",
      },
    },
    {
      name: "module-setup-only-in-commands",
      comment:
        "setup.ts holds what the commands need from a module, such as its migrations. It loads no NestJS, so commands start fast.",
      severity: "error",
      from: { path: "^apps/api/src/modules/[^/]+/setup\\.ts$" },
      to: { path: "(^|/)node_modules/@nestjs/", reachable: true },
    },
    {
      name: "no-circular",
      comment: "R3: no circular dependencies.",
      severity: "error",
      from: { path: "^(apps/api|packages)/" },
      to: { circular: true },
    },
    {
      name: "no-circular-modules",
      comment: "R3: two modules may not depend on each other, even through different files.",
      severity: "error",
      scope: "folder",
      from: { path: "^apps/api/src/modules/[^/]+$" },
      to: { circular: true },
    },
    {
      name: "postgres-driver-only-in-db",
      comment: "Database connections are created only in packages/db, and in test support.",
      severity: "error",
      from: { pathNot: "^packages/(db|testing)/" },
      to: { path: "(^|/)node_modules/pg/" },
    },
    {
      name: "testing-only-in-tests",
      comment: "packages/testing starts Docker containers. Code that ships must not use it.",
      severity: "error",
      from: { pathNot: "^(packages/testing/|(apps|packages)/[^/]+/test/)" },
      to: { path: "^(packages/testing/|@academic-classes/testing)" },
    },
    {
      name: "no-unresolved",
      comment: "An import that cannot be found would escape every rule above.",
      severity: "error",
      from: { path: "^(apps/api|packages)/" },
      to: { couldNotResolve: true },
    },
  ],
  options: {
    doNotFollow: { path: "(node_modules|/dist/)" },
    exclude: { path: "(^|/)(\\.next|\\.turbo|public|migrations)/" },
    tsPreCompilationDeps: true,
    enhancedResolveOptions: {
      exportsFields: ["exports"],
      conditionNames: ["import", "types", "default"],
      extensions: [".ts", ".tsx", ".js", ".mjs", ".cjs"],
    },
  },
};
