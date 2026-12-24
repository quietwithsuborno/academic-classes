import { Inject, Module, type OnApplicationShutdown } from "@nestjs/common";
import { ENV } from "../../config/config.module.js";
import type { Env } from "../../config/env.js";
import { Storage } from "../../infrastructure/storage.js";
import { FileCleaner } from "./file-cleaner.js";
import { FileStore } from "./file-store.js";
import { FilesController } from "./files.controller.js";

@Module({
  controllers: [FilesController],
  providers: [
    { provide: Storage, inject: [ENV], useFactory: (env: Env) => new Storage(env) },
    FileCleaner,
    FileStore,
  ],
  exports: [FileStore],
})
export class FilesModule implements OnApplicationShutdown {
  constructor(@Inject(Storage) private readonly storage: Storage) {}

  onApplicationShutdown() {
    this.storage.close();
  }
}
