export interface LoggerOptions {
  quiet?: boolean;
  color?: boolean;
}

const ANSI = {
  reset: "\u001b[0m",
  dim: "\u001b[2m",
  bold: "\u001b[1m",
  green: "\u001b[32m",
  yellow: "\u001b[33m",
  red: "\u001b[31m",
  cyan: "\u001b[36m",
};

export class Logger {
  private readonly quiet: boolean;
  private readonly color: boolean;

  constructor(options: LoggerOptions = {}) {
    this.quiet = options.quiet ?? false;
    this.color = options.color ?? (!process.env.NO_COLOR && Boolean(process.stderr.isTTY));
  }

  private paint(style: keyof typeof ANSI, text: string): string {
    return this.color ? `${ANSI[style]}${text}${ANSI.reset}` : text;
  }

  info(message: string): void {
    if (!this.quiet) process.stderr.write(`${message}\n`);
  }

  step(message: string): void {
    if (!this.quiet) process.stderr.write(`${this.paint("dim", "•")} ${message}\n`);
  }

  success(message: string): void {
    if (!this.quiet) process.stderr.write(`${this.paint("green", "✓")} ${message}\n`);
  }

  warn(message: string): void {
    if (!this.quiet) process.stderr.write(`${this.paint("yellow", "!")} ${message}\n`);
  }

  error(message: string): void {
    process.stderr.write(`${this.paint("red", "✗")} ${message}\n`);
  }

  heading(message: string): void {
    if (!this.quiet) process.stderr.write(`${this.paint("bold", message)}\n`);
  }

  accent(message: string): string {
    return this.paint("cyan", message);
  }
}
