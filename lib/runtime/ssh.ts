import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { getRuntimeHostConfig } from "@/lib/runtime/config";
import { loadSshPrivateKey } from "@/lib/runtime/ssh-key";

export type SshLineHandler = (
  line: string,
  stream: "stdout" | "stderr",
) => void | Promise<void>;

function commandExists(name: string) {
  const result = spawnSync("which", [name], { stdio: "ignore" });
  return result.status === 0;
}

function shellEscape(value: string) {
  return `'${value.replace(/'/g, `'\\''`)}'`;
}

/** Export vars inside the remote bash session (SSH does not forward local env). */
function remoteEnvPreamble(env?: Record<string, string>) {
  if (!env || Object.keys(env).length === 0) return "";

  return (
    Object.entries(env)
      .map(([key, value]) => `export ${key}=${shellEscape(value)}`)
      .join("\n") + "\n"
  );
}

function writeTempKeyFile(): string | null {
  try {
    const key = loadSshPrivateKey();
    const keyPath = path.join(
      os.tmpdir(),
      `runway-ssh-${process.pid}-${Date.now()}`,
    );
    fs.writeFileSync(keyPath, key, { mode: 0o600 });
    return keyPath;
  } catch {
    return null;
  }
}

function runSsh(
  args: string[],
  options: {
    input?: string;
    env?: Record<string, string>;
    onLine?: SshLineHandler;
  } = {},
): Promise<number> {
  const config = getRuntimeHostConfig();
  const password = process.env.RUNWAY_RUNTIME_SSH_PASSWORD;
  const keyPath = password ? null : writeTempKeyFile();

  if (!password && !keyPath) {
    throw new Error(
      "SSH credentials missing. Set SSH_PRIVATE_KEY or RUNWAY_RUNTIME_SSH_PASSWORD in .env.local",
    );
  }

  if (password && !commandExists("sshpass")) {
    throw new Error(
      "RUNWAY_RUNTIME_SSH_PASSWORD is set but sshpass is not installed. Run: brew install hudochenkov/sshpass/sshpass",
    );
  }

  const sshTarget = `${config.sshUser}@${config.hostIp}`;
  const commonSshOpts = [
    "-o",
    "StrictHostKeyChecking=no",
    "-o",
    "UserKnownHostsFile=/dev/null",
    "-o",
    "ServerAliveInterval=15",
    "-o",
    "ServerAliveCountMax=4",
    "-o",
    "TCPKeepAlive=yes",
    "-o",
    "ConnectTimeout=20",
    "-p",
    String(config.sshPort),
  ];

  const spawnArgs = password
    ? [
        "sshpass",
        [
          "-p",
          password,
          "ssh",
          ...commonSshOpts,
          "-o",
          "PreferredAuthentications=password",
          "-o",
          "PubkeyAuthentication=no",
          sshTarget,
          ...args,
        ],
      ]
    : [
        "ssh",
        [
          "-i",
          keyPath!,
          ...commonSshOpts,
          sshTarget,
          ...args,
        ],
      ];

  const [command, commandArgs] = spawnArgs as [string, string[]];

  return new Promise((resolve, reject) => {
    const child = spawn(command, commandArgs, {
      env: { ...process.env, ...options.env },
      stdio: ["pipe", "pipe", "pipe"],
    });

    let stdoutBuffer = "";
    let stderrBuffer = "";

    const flush = async (
      buffer: string,
      stream: "stdout" | "stderr",
      final = false,
    ) => {
      const chunks = final ? [buffer] : buffer.split("\n");
      const remainder = final ? "" : chunks.pop() ?? "";

      for (const chunk of chunks) {
        const line = chunk.replace(/\r$/, "");
        if (line) await options.onLine?.(line, stream);
      }

      return remainder;
    };

    child.stdout.on("data", (chunk) => {
      stdoutBuffer += String(chunk);
      void flush(stdoutBuffer, "stdout").then((rest) => {
        stdoutBuffer = rest;
      });
    });

    child.stderr.on("data", (chunk) => {
      stderrBuffer += String(chunk);
      void flush(stderrBuffer, "stderr").then((rest) => {
        stderrBuffer = rest;
      });
    });

    child.on("error", (error) => {
      if (keyPath) fs.unlink(keyPath, () => undefined);
      reject(error);
    });

    child.on("close", async (code) => {
      if (stdoutBuffer) await flush(stdoutBuffer, "stdout", true);
      if (stderrBuffer) await flush(stderrBuffer, "stderr", true);
      if (keyPath) fs.unlink(keyPath, () => undefined);
      resolve(code ?? 1);
    });

    if (options.input) {
      child.stdin.write(options.input);
    }

    child.stdin.end();
  });
}

export async function execSshScript(
  script: string,
  options: {
    env?: Record<string, string>;
    onLine?: SshLineHandler;
  } = {},
): Promise<number> {
  return runSsh(["bash", "-s"], {
    input: `${remoteEnvPreamble(options.env)}${script}`,
    onLine: options.onLine,
  });
}

/** Retry a full remote bash script (handles sshd connection resets). */
export async function execSshScriptWithRetry(
  script: string,
  options: {
    env?: Record<string, string>;
    onLine?: SshLineHandler;
    attempts?: number;
    delayMs?: number;
    /** Only retry these exit codes (default: SSH drops). Real script failures should not rebuild. */
    retryExitCodes?: number[];
  } = {},
): Promise<number> {
  const attempts = options.attempts ?? 5;
  const delayMs = options.delayMs ?? 2500;
  // 255 = ssh failure; 1 sometimes when ssh dies before remote bash starts
  const retryExitCodes = options.retryExitCodes ?? [255, 1];
  let lastCode = 1;

  for (let i = 1; i <= attempts; i++) {
    lastCode = await execSshScript(script, {
      env: options.env,
      onLine: options.onLine,
    });

    if (lastCode === 0) return 0;

    const shouldRetry = retryExitCodes.includes(lastCode);
    if (!shouldRetry || i >= attempts) {
      return lastCode;
    }

    await options.onLine?.(
      `SSH session failed (exit ${lastCode}), retrying in ${delayMs * i}ms (${i}/${attempts})...`,
      "stderr",
    );
    await new Promise((r) => setTimeout(r, delayMs * i));
  }

  return lastCode;
}

export async function execSshCommand(
  command: string,
  onLine?: SshLineHandler,
): Promise<number> {
  return runSsh([command], { onLine });
}

/** Retry a remote command a few times (handles brief SSH drops). */
export async function execSshCommandWithRetry(
  command: string,
  options: {
    onLine?: SshLineHandler;
    attempts?: number;
    delayMs?: number;
  } = {},
): Promise<number> {
  const attempts = options.attempts ?? 3;
  const delayMs = options.delayMs ?? 1500;
  let lastCode = 1;

  for (let i = 1; i <= attempts; i++) {
    lastCode = await execSshCommand(command, options.onLine);
    if (lastCode === 0) return 0;
    if (i < attempts) {
      await options.onLine?.(
        `SSH command failed (exit ${lastCode}), retrying ${i}/${attempts - 1}...`,
        "stderr",
      );
      await new Promise((r) => setTimeout(r, delayMs * i));
    }
  }

  return lastCode;
}

/** Run a remote command and capture full stdout/stderr. */
export async function execSshCommandCapture(
  command: string,
): Promise<{ code: number; stdout: string; stderr: string }> {
  const lines: Array<{ stream: "stdout" | "stderr"; text: string }> = [];

  const code = await runSsh([command], {
    onLine: (line, stream) => {
      lines.push({ stream, text: line });
    },
  });

  return {
    code,
    stdout: lines
      .filter((l) => l.stream === "stdout")
      .map((l) => l.text)
      .join("\n"),
    stderr: lines
      .filter((l) => l.stream === "stderr")
      .map((l) => l.text)
      .join("\n"),
  };
}

