#!/usr/bin/env node
import readline from "node:readline";
import {
  fetchBridgeBreakEven,
  fetchBridgeQuotes,
  fetchStablecoinPeg,
  getSampleBreakEven,
  getSamplePeg,
  getSampleQuote,
} from "../src/bridgeEngine.js";
import { handleMcpRequest } from "../src/mcp.js";

const args = process.argv.slice(2);

if (args.includes("--stdio")) {
  const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
  rl.on("line", async (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    try {
      const rpc = JSON.parse(trimmed);
      const out = await handleMcpRequest(rpc);
      if (out !== null) process.stdout.write(JSON.stringify(out) + "\n");
    } catch (err) {
      process.stdout.write(
        JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32700, message: err.message } }) + "\n"
      );
    }
  });
} else if (args.includes("--sample")) {
  console.log(
    JSON.stringify(
      {
        quote: getSampleQuote(),
        peg: getSamplePeg(),
        breakeven: getSampleBreakEven(),
      },
      null,
      2
    )
  );
} else if (args.includes("--quote")) {
  const idx = args.indexOf("--quote");
  const fromChain = args[idx + 1] && !args[idx + 1].startsWith("--") ? args[idx + 1] : "base";
  const toChain = args[idx + 2] && !args[idx + 2].startsWith("--") ? args[idx + 2] : "arbitrum";
  const token = args[idx + 3] && !args[idx + 3].startsWith("--") ? args[idx + 3] : "USDC";
  const amount = args[idx + 4] && !args[idx + 4].startsWith("--") ? args[idx + 4] : "100";
  const out = await fetchBridgeQuotes({ fromChain, toChain, token, amount });
  const { _txBundles, ...clean } = out;
  console.log(JSON.stringify(clean, null, 2));
} else if (args.includes("--peg")) {
  const idx = args.indexOf("--peg");
  const symbols = args[idx + 1] && !args[idx + 1].startsWith("--") ? args[idx + 1] : "USDT,USDC,USDe,USDS,DAI,PYUSD";
  console.log(JSON.stringify(await fetchStablecoinPeg({ symbols }), null, 2));
} else if (args.includes("--breakeven")) {
  const idx = args.indexOf("--breakeven");
  const fromChain = args[idx + 1] && !args[idx + 1].startsWith("--") ? args[idx + 1] : "base";
  const toChain = args[idx + 2] && !args[idx + 2].startsWith("--") ? args[idx + 2] : "arbitrum";
  const amount = args[idx + 3] && !args[idx + 3].startsWith("--") ? args[idx + 3] : "5000";
  const apyDiffPct = args[idx + 4] && !args[idx + 4].startsWith("--") ? args[idx + 4] : "4.5";
  console.log(JSON.stringify(await fetchBridgeBreakEven({ fromChain, toChain, token: "USDC", amount, apyDiffPct }), null, 2));
} else {
  console.log(`BridgePulse x402 CLI
Usage:
  bridgepulse-x402 --sample
  bridgepulse-x402 --quote [base arbitrum USDC 100]
  bridgepulse-x402 --peg [USDT,USDC,USDe,USDS,DAI]
  bridgepulse-x402 --breakeven [base arbitrum 5000 4.5]
  bridgepulse-x402 --stdio`);
}
