import { Client, type ClientChannel } from "ssh2";
import { getRuntimeHostConfig } from "@/lib/runtime/config";
import { loadSshPrivateKey } from "@/lib/runtime/ssh-key";

export type SshLineHandler = (
  line: string,
  stream: "stdout" | "stderr",
) => void | Promise<void>;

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

/**
 * Opens a connection to the runtime host. Implemented with the pure-JS `ssh2`
 * client (not the system `ssh`/`sshpass` binaries) so this works in serverless
 * runtimes like Vercel, which don't ship SSH binaries or a package manager.
 */
function connect(): Promise<Client> {
  const config = getRuntimeHostConfig();
  const password = process.env.RUNWAY_RUNTIME_SSH_PASSWORD;

  let privateKey: string | undefined;
  if (!password) {
    // Throws with a helpful message if no credentials are configured at all.
    privateKey = loadSshPrivateKey();
  }

  return new Promise((resolve, reject) => {
    const conn = new Client();

    conn.on("ready", () => resolve(conn));
    conn.on("error", reject);

    if (password) {
      // Some sshd configs require keyboard-interactive even when password
      // auth is intended; answer any prompt with the configured password.
      conn.on(
        "keyboard-interactive",
        (_name, _instructions, _lang, prompts, finish) => {
          finish(prompts.map(() => password));
        },
      );
    }

    conn.connect({
      host: config.hostIp,
      port: config.sshPort,
      username: config.sshUser,
      readyTimeout: 20_000,
      keepaliveInterval: 15_000,
      keepaliveCountMax: 4,
      ...(password
        ? { password, tryKeyboard: true }
        : { privateKey }),
    });
  });
}

/** Run a command/script over an already-open connection, streaming output line by line. */
function execOnConnection(
  conn: Client,
  command: string,
  input: string | undefined,
  onLine?: SshLineHandler,
): Promise<number> {
  return new Promise((resolve, reject) => {
    conn.exec(command, (err, stream: ClientChannel) => {
      if (err) {
        reject(err);
        return;
      }

      let stdoutBuffer = "";
      let stderrBuffer = "";

      const flush = async (
        buffer: string,
        streamName: "stdout" | "stderr",
        final = false,
      ) => {
        const chunks = final ? [buffer] : buffer.split("\n");
        const remainder = final ? "" : chunks.pop() ?? "";

        for (const chunk of chunks) {
          const line = chunk.replace(/\r$/, "");
          if (line) await onLine?.(line, streamName);
        }

        return remainder;
      };

      stream.on("data", (chunk: Buffer) => {
        stdoutBuffer += chunk.toString("utf8");
        void flush(stdoutBuffer, "stdout").then((rest) => {
          stdoutBuffer = rest;
        });
      });

      stream.stderr.on("data", (chunk: Buffer) => {
        stderrBuffer += chunk.toString("utf8");
        void flush(stderrBuffer, "stderr").then((rest) => {
          stderrBuffer = rest;
        });
      });

      stream.on("close", async (code: number | null) => {
        if (stdoutBuffer) await flush(stdoutBuffer, "stdout", true);
        if (stderrBuffer) await flush(stderrBuffer, "stderr", true);
        resolve(code ?? 1);
      });

      if (input !== undefined) {
        stream.end(input);
      } else {
        stream.end();
      }
    });
  });
}

/** Connect, run `fn`, and always close the connection afterwards. Connection failures resolve to 255 (mirrors the `ssh` binary's exit code for transport failures) so retry helpers keep working. */
async function withConnection(
  fn: (conn: Client) => Promise<number>,
): Promise<number> {
  let conn: Client;
  try {
    conn = await connect();
  } catch {
    return 255;
  }

  try {
    return await fn(conn);
  } finally {
    conn.end();
  }
}

export async function execSshScript(
  script: string,
  options: {
    env?: Record<string, string>;
    onLine?: SshLineHandler;
  } = {},
): Promise<number> {
  return withConnection((conn) =>
    execOnConnection(
      conn,
      "bash -s",
      `${remoteEnvPreamble(options.env)}${script}`,
      options.onLine,
    ),
  );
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
  return withConnection((conn) =>
    execOnConnection(conn, command, undefined, onLine),
  );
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

  const code = await execSshCommand(command, (line, stream) => {
    lines.push({ stream, text: line });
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
