# jasper_nodejs

Generate JasperReports from Node.js using the bundled `jasperstarter.jar` via `java -jar` (cross-platform: Linux, macOS, and Windows).

## ✨ Features

- Runs `jasperstarter.jar` directly via `java -jar` (avoids Windows `jasper.exe` Launch4j registry lookup issues)
- Configurable Java binary (`javaPath`) with automatic `JAVA_HOME` resolution
- Safe process execution using `execFile` (handles spaces, quotes, and special characters without shell escaping bugs)
- Compile `.jrxml` templates to `.jasper` automatically
- Export reports to `pdf`, `xlsx`, `xls`, `docx`, `html`, `xml`, `csv`, and more
- Supports report parameters (including JSON objects) and omits `-P` when `params` is empty
- Supports database connections (PostgreSQL, MySQL)
- Copy-paste debug command generator for PowerShell, CMD, and POSIX shells
- Works with pure Node.js and frameworks (AdonisJS, Express, etc.)

## ☕ Java Requirement

This package requires **Java 8 (JRE or JDK)** to be installed.

> Newer Java versions (e.g. Java 17/21) are incompatible with the bundled JasperStarter runtime (`ClassCastException: AppClassLoader cannot be cast to URLClassLoader`).

### Check Java version

```bash
java -version
```

### Install Java 8

**Linux (Ubuntu / Debian):**

```bash
sudo apt update
sudo apt -y install openjdk-8-jdk
```

**Windows:**

Download Java 8 from [java.com](https://www.java.com/en/download/manual.jsp) or install an OpenJDK 8 distribution (e.g. Eclipse Temurin 8). If multiple Java versions are installed, pass `javaPath` or set `JAVA_HOME` to point to Java 8.

## 📦 Installation

```bash
npm install jasper_nodejs
```

## 🚀 Usage

### Initialize `ReportService`

```js
import ReportService from "jasper_nodejs";

// Default: uses JAVA_HOME/bin/java(.exe) if found, otherwise `java` in PATH
const reportService = new ReportService();

// Or explicitly configure Java / custom JasperStarter path
const customReportService = new ReportService({
  javaPath: "C:\\Program Files\\Java\\jre1.8.0_472\\bin\\java.exe",
  // Optional: custom .jar (run via `java -jar`) or executable binary
  // jasperBinaryPath: "/custom/path/to/jasperstarter.jar",
});
```

#### Java resolution priority

1. `options.javaPath`
2. `${process.env.JAVA_HOME}/bin/java(.exe)` (only if the file exists)
3. `'java'` (from system `PATH`)

### Export a Report

```js
import fs from "node:fs";
import path from "node:path";
import ReportService from "jasper_nodejs";

const reportService = new ReportService();

const outputDir = path.resolve("tmp/reports");
const fileName = "jadwal-report";

// Do NOT pass the existing directory path itself if you want a custom filename.
// Append an extra path segment — JasperStarter uses the last segment as the output filename.
const outputPath = path.join(outputDir, fileName);

// Ensure the parent directory exists
if (!fs.existsSync(outputDir)) {
  fs.mkdirSync(outputDir, { recursive: true });
}

try {
  const stdout = await reportService
    .export({
      // Supports both .jasper and .jrxml (.jrxml is compiled automatically before export)
      reportFile: path.resolve("resources/reports/jadwal.jasper"),
      outputDir: outputPath,
      // Supported formats: view, print, jrprint, pdf, rtf, docx, odt, html, xml,
      // xls, xlsMeta, xlsx, csv, csvMeta, ods, pptx, xhtml
      format: "pdf",
      // Forwarded to JasperReports as $P{key}. Objects are serialized with JSON.stringify().
      // Special characters (quotes, $, `, \) are passed safely via execFile without shell escaping.
      // When omitted or empty ({}), the `-P` flag is skipped.
      params: {
        idproduct: 3,
        details: {
          price: 5000,
          expired: "2025-12-31",
        },
      },
      // Optional database connection (supports empty string password `""`)
      db: {
        driver: "postgres", // e.g. "postgres", "mysql"
        host: "localhost",
        port: 5432,
        dbname: "your_database_name",
        username: "your_database_user",
        password: "your_database_password",
      },
    })
    .run();

  console.log(stdout);
} catch (error) {
  console.error(error);
}
```

### Copy-Paste Debug Command

Replace `.run()` with `.command(shell?)` to get a shell-ready CLI string instead of executing it:

```js
// Default: PowerShell on Windows, POSIX (bash/zsh/sh) on Linux/macOS
const cmd = await reportService.export(options).command();

// Explicitly target Windows Command Prompt (CMD)
const cmdWin = await reportService.export(options).command("cmd");

// Explicitly target PowerShell
const cmdPs = await reportService.export(options).command("powershell");

// Explicitly target POSIX shells (Linux / macOS / Git Bash)
const cmdPosix = await reportService.export(options).command("posix");
```

| `shell` value | Behavior |
| --- | --- |
| `'auto'` *(default)* | Uses `'powershell'` on Windows (`win32`) and `'posix'` on Linux/macOS. |
| `'powershell'` | Prefixes quoted executable paths with `& `, uses single quotes for standard arguments, and switches to `--%` with `CommandLineToArgvW` escaping when arguments contain `"` (e.g. JSON params) or spaces with a trailing `\`. |
| `'cmd'` | Escapes arguments for Windows Command Prompt (`CommandLineToArgvW` rules: doubles backslashes before `"` and trailing backslashes inside quotes). |
| `'posix'` | Uses single-quote escaping suitable for `sh`, `bash`, and `zsh`. |

## 📚 API Reference

### `new ReportService(options?)`

| Option | Type | Description |
| --- | --- | --- |
| `javaPath` | `string` | Path to a specific `java` / `java.exe` binary. Takes priority over `JAVA_HOME` and `PATH`. |
| `jasperBinaryPath` | `string` | Optional override for the bundled `jasperstarter.jar`. Files ending in `.jar` run via `java -jar`; other paths run directly. |

### `reportService.export(options)`

| Option | Type | Required | Description |
| --- | --- | --- | --- |
| `reportFile` | `string` | Yes | Path to a `.jasper` or `.jrxml` file. `.jrxml` files are compiled into the same directory before export. |
| `outputDir` | `string` | Yes | Output directory or directory + custom base filename (without extension). |
| `format` | `string` | No | Output format. Defaults to `'pdf'`. |
| `params` | `Record<string, any>` | No | Report parameters. `undefined` values are skipped, objects are JSON-stringified, and `-P` is omitted when empty. |
| `db` | `DbConfig \| null` | No | Database connection config (`driver`, `host`, `port`, `dbname`, `username`, `password`). |

Returns `{ command(shell?: CommandShell): Promise<string>, run(): Promise<string> }`.

## License

ISC
