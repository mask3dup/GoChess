import { spawn } from "node:child_process";

const ENGINE = process.env.STOCKFISH_PATH || "stockfish";
const MAX_CONCURRENT = Number(process.env.MAX_CONCURRENT_ANALYSIS || 2);
let active = 0;

export async function analyzePosition({ fen, depth, multiPv }) {
  if (active >= MAX_CONCURRENT) {
    const error = new Error("Analysis capacity is busy. Please retry shortly.");
    error.statusCode = 503;
    throw error;
  }
  active++;

  try {
    return await new Promise((resolve, reject) => {
      const child = spawn(ENGINE, [], { stdio: ["pipe", "pipe", "pipe"] });
      let buffer = "";
      let stderr = "";
      let settled = false;
      let best = [];
      const timeout = setTimeout(() => finish(new Error("Stockfish analysis timed out.")), 25_000);

      function finish(error, value) {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        try { child.kill("SIGKILL"); } catch {}
        if (error) reject(error);
        else resolve(value);
      }

      child.on("error", error => {
        error.statusCode = 503;
        finish(error);
      });
      child.stderr.on("data", chunk => { stderr += chunk.toString().slice(0, 2000); });
      child.stdout.on("data", chunk => {
        buffer += chunk.toString();
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() || "";
        for (const line of lines) {
          if (line.startsWith("info ")) {
            const parsed = parseInfo(line);
            if (parsed) {
              const index = parsed.multipv - 1;
              best[index] = parsed;
            }
          }
          if (line.startsWith("bestmove ")) {
            finish(null, {
              engine: "Stockfish",
              depth,
              bestMove: line.split(/\s+/)[1],
              lines: best.filter(Boolean)
            });
          }
        }
      });

      child.stdin.write("uci\n");
      child.stdin.write("isready\n");
      child.stdin.write(`setoption name MultiPV value ${multiPv}\n`);
      child.stdin.write(`position fen ${fen}\n`);
      child.stdin.write(`go depth ${depth}\n`);
    });
  } finally {
    active--;
  }
}

function parseInfo(line) {
  const depth = Number(line.match(/\bdepth (\d+)/)?.[1] || 0);
  const multipv = Number(line.match(/\bmultipv (\d+)/)?.[1] || 1);
  const cp = line.match(/\bscore cp (-?\d+)/);
  const mate = line.match(/\bscore mate (-?\d+)/);
  const pv = line.match(/\bpv (.+)$/)?.[1];
  if (!pv) return null;
  return {
    depth,
    multipv,
    evaluation: cp ? { type: "cp", value: Number(cp[1]) } :
      mate ? { type: "mate", value: Number(mate[1]) } : null,
    principalVariation: pv.split(/\s+/).slice(0, 20)
  };
}
