type CommandShell = 'auto' | 'cmd' | 'powershell' | 'posix';
interface DbConfig {
    driver?: string;
    host?: string;
    port?: number;
    dbname?: string;
    username?: string;
    password?: string;
}
interface ExportOptions {
    reportFile: string;
    outputDir: string;
    format?: string;
    params?: Record<string, any>;
    db?: DbConfig | null;
}
interface ReportServiceOptions {
    jasperBinaryPath?: string;
    javaPath?: string;
    basePath?: string;
}
declare class ReportService {
    private jasperTarget;
    private useJavaJar;
    private javaBin;
    constructor(options?: ReportServiceOptions);
    private buildInvocation;
    private buildProcessArgs;
    private checkJava;
    private compileJrxml;
    /** 🔹 Builder export dengan chaining */
    export(options: ExportOptions): {
        /**
         * Generate command string untuk copy-paste ke terminal.
         * @param shell Default `'auto'` (`'powershell'` di Windows, `'posix'` di Linux/macOS).
         */
        command(shell?: CommandShell): Promise<string>;
        run(): Promise<string>;
    };
}

export { type CommandShell, type DbConfig, type ExportOptions, ReportService, type ReportServiceOptions, ReportService as default };
