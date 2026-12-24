import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { GenericContainer, Wait } from "testcontainers";
import type { TestProject } from "vitest/node";

declare module "vitest" {
  export interface ProvidedContext {
    postgres: { host: string; port: number };
    valkeyUrl: string;
    storageUrl: string;
  }
}

const repoRoot = new URL("../../../", import.meta.url);

/** Tests use the same image versions as local development. */
function imageFromCompose(name: string): string {
  const compose = readFileSync(new URL("compose.yaml", repoRoot), "utf8");
  const image = compose.match(new RegExp(`image: (${name}:\\S+)`))?.[1];
  if (!image) throw new Error(`No ${name} image found in compose.yaml`);
  return image;
}

/**
 * Starts one PostgreSQL, one Valkey and one storage for the whole test run, on free ports, and removes them
 * afterwards. The development containers and their data are never touched.
 */
export default async function setup(project: TestProject) {
  const [postgres, valkey, storage] = await Promise.all([
    new GenericContainer(imageFromCompose("postgres"))
      .withEnvironment({ POSTGRES_PASSWORD: "test" })
      .withCopyFilesToContainer([
        {
          source: fileURLToPath(new URL("docker/postgres/init.sql", repoRoot)),
          target: "/docker-entrypoint-initdb.d/init.sql",
        },
      ])
      // The data is thrown away, so keep it in memory and skip waiting for the disk.
      .withTmpFs({ "/var/lib/postgresql": "rw" })
      .withCommand(["postgres", "-c", "fsync=off"])
      .withExposedPorts(5432)
      // PostgreSQL starts once to run init.sql and then again for real.
      .withWaitStrategy(Wait.forLogMessage(/database system is ready to accept connections/, 2))
      .start(),
    new GenericContainer(imageFromCompose("valkey/valkey"))
      .withExposedPorts(6379)
      .withWaitStrategy(Wait.forLogMessage(/Ready to accept connections/))
      .start(),
    new GenericContainer(imageFromCompose("rustfs/rustfs"))
      .withEnvironment({ RUSTFS_ACCESS_KEY: "local", RUSTFS_SECRET_KEY: "local_storage" })
      .withExposedPorts(9000)
      .withWaitStrategy(Wait.forHttp("/health", 9000))
      .start(),
  ]);

  project.provide("postgres", { host: postgres.getHost(), port: postgres.getMappedPort(5432) });
  project.provide("valkeyUrl", `redis://${valkey.getHost()}:${valkey.getMappedPort(6379)}`);
  project.provide("storageUrl", `http://${storage.getHost()}:${storage.getMappedPort(9000)}`);

  return async () => {
    await Promise.all([postgres.stop(), valkey.stop(), storage.stop()]);
  };
}
