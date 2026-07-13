import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";

export interface StorageObject {
  key: string;
  url: string;
  size: number;
}

export interface StorageAdapter {
  put(key: string, buffer: Buffer): Promise<StorageObject>;
  delete?(key: string): Promise<void>;
  read?(key: string): Promise<Buffer>;
  getPublicUrl(key: string): string;
}

export class LocalStorageAdapter implements StorageAdapter {
  constructor(private rootDir = resolveLocalStorageRoot()) {}

  async put(key: string, buffer: Buffer): Promise<StorageObject> {
    const filePath = this.resolveKeyPath(key);
    await mkdir(path.dirname(filePath), { recursive: true });
    await writeFile(filePath, buffer);
    return { key, url: this.getPublicUrl(key), size: buffer.byteLength };
  }

  async delete(key: string): Promise<void> {
    await rm(this.resolveKeyPath(key), { force: true });
  }

  async read(key: string): Promise<Buffer> {
    return readFile(this.resolveKeyPath(key));
  }

  getPublicUrl(key: string) {
    return `/uploads/${key}`;
  }

  resolveKeyPath(key: string) {
    const normalizedKey = key.replaceAll("\\", "/").replace(/^\/+/, "");
    const filePath = path.resolve(this.rootDir, normalizedKey);
    const root = path.resolve(this.rootDir);
    if (filePath !== root && !filePath.startsWith(`${root}${path.sep}`)) {
      throw new Error("Invalid storage key");
    }
    return filePath;
  }
}

export function createStorageAdapter() {
  return new LocalStorageAdapter();
}

export function resolveLocalStorageRoot() {
  return path.resolve(process.env.LOCAL_STORAGE_ROOT ?? path.join(process.cwd(), "../../uploads"));
}
