const fs = require("node:fs");
const path = require("node:path");
const { syncBuiltinESMExports } = require("node:module");

const entrypoint = process.argv[1] ?? "";
const isPackageManager =
  /(?:pnpm|corepack)/i.test(process.argv.join(" ")) ||
  /(?:pnpm|corepack)/i.test(process.env.npm_execpath ?? "") ||
  /pnpm/i.test(process.env.npm_config_user_agent ?? "");

if (process.platform === "win32" && !isPackageManager) {
  fs.symlinkSync = function copyInsteadOfSymlink(target, destination) {
    const source = fs.realpathSync(target);
    fs.mkdirSync(path.dirname(destination), { recursive: true });

    if (fs.statSync(source).isDirectory()) {
      fs.cpSync(source, destination, {
        recursive: true,
        dereference: true,
        force: true
      });

      if (source.replaceAll("\\", "/").endsWith("/node_modules/@prisma/client")) {
        const generatedClient = path.resolve(source, "..", "..", ".prisma");
        const generatedDestination = path.resolve(destination, "..", "..", ".prisma");
        if (fs.existsSync(generatedClient)) {
          fs.cpSync(generatedClient, generatedDestination, {
            recursive: true,
            dereference: true,
            force: true
          });
        }
      }

      return;
    }

    fs.copyFileSync(source, destination);
  };

  syncBuiltinESMExports();
}
