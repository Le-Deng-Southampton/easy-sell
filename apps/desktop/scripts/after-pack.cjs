const { execFile } = require("node:child_process");
const path = require("node:path");
const { promisify } = require("node:util");

const execFileAsync = promisify(execFile);

module.exports = async function applyWindowsExecutableResources(context) {
  if (context.electronPlatformName !== "win32") return;

  const appInfo = context.packager.appInfo;
  const executablePath = path.join(
    context.appOutDir,
    `${appInfo.productFilename}.exe`
  );
  const iconPath = path.resolve(__dirname, "../assets/icon.ico");
  const rceditPath = path.resolve(
    __dirname,
    "../tools/windows/rcedit-x64.exe"
  );
  const args = [
    "--set-version-string",
    "FileDescription",
    appInfo.description || appInfo.productName,
    "--set-version-string",
    "ProductName",
    appInfo.productName,
    "--set-file-version",
    appInfo.shortVersion || appInfo.buildVersion,
    "--set-product-version",
    appInfo.shortVersionWindows || appInfo.getVersionInWeirdWindowsForm(),
    "--set-icon",
    iconPath
  ];

  await execFileAsync(rceditPath, [executablePath, ...args], {
    windowsHide: true
  });
};
