import { execFile } from 'child_process'
import * as fs from 'fs'
import * as path from 'path'
import { fileURLToPath } from 'url'
import { promisify } from 'util'

const execFileAsync = promisify(execFile)

/* =======================
 * ESModule __dirname fix
 * ======================= */
const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

/* =======================
 * Helpers
 * ======================= */
export type CommandShell = 'auto' | 'cmd' | 'powershell' | 'posix'

function resolveJavaBin(javaPath?: string): string {
  if (javaPath) {
    return javaPath
  }

  const javaHome = process.env.JAVA_HOME?.trim().replace(/^"(.*)"$/, '$1')
  if (javaHome) {
    const exeName = process.platform === 'win32' ? 'java.exe' : 'java'
    const candidate = path.join(javaHome, 'bin', exeName)
    if (fs.existsSync(candidate)) {
      return candidate
    }
  }

  return 'java'
}

function quotePosix(arg: string): string {
  if (arg.length === 0) return "''"
  if (/^[A-Za-z0-9_./:=+@-]+$/.test(arg)) return arg
  return `'${arg.replace(/'/g, "'\\''")}'`
}

function quoteWinCmd(arg: string): string {
  if (arg.length === 0) return '""'
  if (!/[\s"&|<>^()%!]/.test(arg)) return arg
  const escaped = arg
    .replace(/(\\*)"/g, '$1$1\\"')
    .replace(/(\\+)$/, '$1$1')
  return `"${escaped}"`
}

function quoteWinPowerShell(arg: string): string {
  if (arg.length === 0) return "''"
  if (!/[\s'"`$(){}|&;<>@,#]/.test(arg)) return arg
  return `'${arg.replace(/'/g, "''")}'`
}

function formatCommand(file: string, args: string[], shell: CommandShell = 'auto'): string {
  const targetShell = shell === 'auto'
    ? (process.platform === 'win32' ? 'powershell' : 'posix')
    : shell

  if (targetShell === 'posix') {
    return [file, ...args].map(quotePosix).join(' ')
  }

  if (targetShell === 'cmd') {
    return [file, ...args].map(quoteWinCmd).join(' ')
  }

  const quotedFile = quoteWinPowerShell(file)
  const exeToken = quotedFile.startsWith("'") ? `& ${quotedFile}` : quotedFile
  const needsStopParsing = args.some(
    (arg) => arg.includes('"') || (/[\s"&|<>^()%!]/.test(arg) && arg.endsWith('\\'))
  )

  if (needsStopParsing) {
    return [exeToken, '--%', ...args.map(quoteWinCmd)].join(' ')
  }

  return [exeToken, ...args.map(quoteWinPowerShell)].join(' ')
}

/* =======================
 * Types
 * ======================= */
export interface DbConfig {
  driver?: string
  host?: string
  port?: number
  dbname?: string
  username?: string
  password?: string
}

export interface ExportOptions {
  reportFile: string
  outputDir: string
  format?: string
  params?: Record<string, any>
  db?: DbConfig | null
}

export interface ReportServiceOptions {
  jasperBinaryPath?: string
  javaPath?: string
  basePath?: string
}

/* =======================
 * Service
 * ======================= */
export class ReportService {
  private jasperTarget: string
  private useJavaJar: boolean
  private javaBin: string

  constructor(options: ReportServiceOptions = {}) {
    const defaultJarPath = path.join(__dirname, 'jasper', 'lib', 'jasperstarter.jar')
    if (options.jasperBinaryPath) {
      this.jasperTarget = options.jasperBinaryPath
      this.useJavaJar = path.extname(options.jasperBinaryPath).toLowerCase() === '.jar'
    } else {
      this.jasperTarget = defaultJarPath
      this.useJavaJar = true
    }

    this.javaBin = resolveJavaBin(options.javaPath)
  }

  private buildInvocation(jasperArgs: string[]): { file: string; args: string[] } {
    if (this.useJavaJar) {
      return {
        file: this.javaBin,
        args: ['-jar', this.jasperTarget, ...jasperArgs],
      }
    }

    return {
      file: this.jasperTarget,
      args: jasperArgs,
    }
  }

  private buildProcessArgs(options: ExportOptions, reportFile: string): string[] {
    const args: string[] = [
      'process',
      reportFile,
      '-o',
      options.outputDir,
      '-f',
      options.format ?? 'pdf',
    ]

    const db = options.db
    if (
      db?.driver &&
      db?.host &&
      db?.dbname &&
      db?.username &&
      typeof db?.password === 'string'
    ) {
      args.push('-t', db.driver, '-H', db.host)
      if (db.port !== undefined && db.port !== null && String(db.port) !== '') {
        args.push('--db-port', String(db.port))
      }
      args.push('-n', db.dbname, '-u', db.username, '-p', db.password)
    }

    const paramArgs = Object.entries(options.params || {})
      .filter(([, value]) => value !== undefined)
      .map(([key, value]) => {
        const val = value !== null && typeof value === 'object'
          ? JSON.stringify(value)
          : String(value)
        return `${key}=${val}`
      })

    if (paramArgs.length > 0) {
      args.push('-P', ...paramArgs)
    }

    return args
  }

  private async checkJava(): Promise<void> {
    try {
      await execFileAsync(this.javaBin, ['-version'], { windowsHide: true })
    } catch {
      throw new Error(
        `❌ Java is required to run JasperReports (tried: ${this.javaBin}).\n` +
        'Please install Java (JRE or JDK 8), set JAVA_HOME, pass `javaPath`, or make sure `java` is in your PATH.'
      )
    }
  }

  private async compileJrxml(jrxmlPath: string): Promise<string> {
    const outputDir = path.dirname(jrxmlPath)
    const outputFile = path.join(
      outputDir,
      `${path.basename(jrxmlPath, '.jrxml')}.jasper`
    )

    const { file, args } = this.buildInvocation(['compile', jrxmlPath, '-o', outputDir])
    const { stderr } = await execFileAsync(file, args, { windowsHide: true })
    if (stderr) console.warn('⚠️ Jasper stderr:', stderr)
    return outputFile
  }

  /** 🔹 Builder export dengan chaining */
  export(options: ExportOptions) {
    const self = this

    return {
      /**
       * Generate command string untuk copy-paste ke terminal.
       * @param shell Default `'auto'` (`'powershell'` di Windows, `'posix'` di Linux/macOS).
       */
      async command(shell: CommandShell = 'auto'): Promise<string> {
        let reportFile = options.reportFile
        if (path.extname(reportFile) === '.jrxml') {
          reportFile = path.join(
            path.dirname(reportFile),
            `${path.basename(reportFile, '.jrxml')}.jasper`
          )
        }

        const { file, args } = self.buildInvocation(self.buildProcessArgs(options, reportFile))
        return formatCommand(file, args, shell)
      },

      async run(): Promise<string> {
        await self.checkJava()

        let reportFile = options.reportFile
        if (path.extname(reportFile) === '.jrxml') {
          reportFile = await self.compileJrxml(reportFile)
        }

        const { file, args } = self.buildInvocation(self.buildProcessArgs(options, reportFile))
        const { stdout, stderr } = await execFileAsync(file, args, { windowsHide: true })
        if (stderr) console.warn('⚠️ Jasper stderr:', stderr)
        return stdout
      }
    }
  }
}

/* =======================
 * Default export
 * ======================= */
export default ReportService
