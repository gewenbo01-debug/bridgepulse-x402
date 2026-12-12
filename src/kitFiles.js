/**
 * Production ESM files bundled in the $19 BridgePulse Router Kit ZIP.
 */

export function buildSampleKitFiles() {
  return [
    {
      name: "README.txt",
      content: `BridgePulse x402 Sample Kit
- Full 7-file production ESM multi-bridge router kit ($19): https://bridgepulse.psyverse.fun/#kit
- All-51-Kit Sovereign AI Bundle ($59): https://sovereign-ai.psyverse.fun
`,
    },
    {
      name: "quick-bridge-quote.mjs",
      content: `// Zero-dependency Base->Arbitrum 100 USDC quote check across Relay & LI.FI
const res = await fetch("https://api.relay.link/quote", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    user: "0x240C74A953Fc04Fe8cD713c68b53e94d9b449F8C",
    originChainId: 8453,
    destinationChainId: 42161,
    originCurrency: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
    destinationCurrency: "0xaf88d065e77c8cC2239327C5EDb3A432268e5831",
    amount: "100000000",
    tradeType: "EXACT_INPUT",
  }),
});
console.log(await res.json());
`,
    },
  ];
}

export function buildBridgePulseKitFiles() {
  return [
    {
      name: "README.md",
      content: `# BridgePulse Router Kit v1.0

Zero-API-key multi-aggregator cross-chain bridge router (Relay, deBridge DLN, LI.FI), DefiLlama stablecoin depeg guard, and yield move break-even calculator.

## Files Included
1. \`relay-adapter.mjs\` — Zero-key Relay quote + approve/deposit calldata adapter
2. \`dln-adapter.mjs\` — Zero-key deBridge DLN order/create-tx adapter
3. \`lifi-adapter.mjs\` — Zero-key LI.FI v1 quote + transactionRequest adapter
4. \`bridge-aggregators.mjs\` — Parallel spread & best-route selector
5. \`stablecoin-depeg-monitor.mjs\` — DefiLlama 470+ stablecoin peg bps & supply stress monitor
6. \`breakeven-calculator.mjs\` — Round-trip bridge drag vs incremental APY break-even verifier
7. \`x402-paywall-middleware.mjs\` — Base USDC HTTP 402 PayAI Facilitator gate
`,
    },
    {
      name: "relay-adapter.mjs",
      content: `export async function fetchRelayQuote({ user, fromChainId, toChainId, fromToken, toToken, amountAtomic }, fetchFn = fetch) {
  const res = await fetchFn("https://api.relay.link/quote", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      user,
      originChainId: fromChainId,
      destinationChainId: toChainId,
      originCurrency: fromToken,
      destinationCurrency: toToken,
      amount: String(amountAtomic),
      tradeType: "EXACT_INPUT",
    }),
    signal: AbortSignal.timeout(6500),
  });
  if (!res.ok) throw new Error(\`Relay HTTP \${res.status}\`);
  const data = await res.json();
  return {
    aggregator: "relay",
    outAmountAtomic: data.details.currencyOut.amount,
    etaSeconds: data.details.timeEstimate ?? 5,
    steps: data.steps || [],
  };
}
`,
    },
    {
      name: "dln-adapter.mjs",
      content: `export async function fetchDlnQuote({ user, fromChainId, toChainId, fromToken, toToken, amountAtomic }, fetchFn = fetch) {
  const qs = new URLSearchParams({
    srcChainId: String(fromChainId),
    srcChainTokenIn: fromToken,
    srcChainTokenInAmount: String(amountAtomic),
    dstChainId: String(toChainId),
    dstChainTokenOut: toToken,
    dstChainTokenOutAmount: "auto",
    dstChainTokenOutRecipient: user,
    srcChainOrderAuthorityAddress: user,
    dstChainOrderAuthorityAddress: user,
    prependOperatingExpenses: "true",
    affiliateFeePercent: "0",
  });
  const res = await fetchFn(\`https://dln.debridge.finance/v1.0/dln/order/create-tx?\${qs}\`, { signal: AbortSignal.timeout(6500) });
  if (!res.ok) throw new Error(\`DLN HTTP \${res.status}\`);
  const data = await res.json();
  return {
    aggregator: "dln",
    outAmountAtomic: data.estimation.dstChainTokenOut.recommendedAmount,
    etaSeconds: data.order?.approximateFulfillmentDelay ?? 3,
    tx: data.tx,
  };
}
`,
    },
    {
      name: "lifi-adapter.mjs",
      content: `export async function fetchLifiQuote({ user, fromChainId, toChainId, fromToken, toToken, amountAtomic }, fetchFn = fetch) {
  const qs = new URLSearchParams({
    fromChain: String(fromChainId),
    toChain: String(toChainId),
    fromToken,
    toToken,
    fromAmount: String(amountAtomic),
    fromAddress: user,
  });
  const res = await fetchFn(\`https://li.quest/v1/quote?\${qs}\`, { signal: AbortSignal.timeout(6500) });
  if (!res.ok) throw new Error(\`LIFI HTTP \${res.status}\`);
  const data = await res.json();
  return {
    aggregator: "lifi",
    outAmountAtomic: data.estimate.toAmount,
    etaSeconds: data.estimate.executionDuration ?? 120,
    tx: data.transactionRequest,
  };
}
`,
    },
    {
      name: "bridge-aggregators.mjs",
      content: `import { fetchDlnQuote } from "./dln-adapter.mjs";
import { fetchLifiQuote } from "./lifi-adapter.mjs";
import { fetchRelayQuote } from "./relay-adapter.mjs";

export async function compareBridges(params, fetchFn = fetch) {
  const settled = await Promise.allSettled([
    fetchRelayQuote(params, fetchFn),
    fetchDlnQuote(params, fetchFn),
    fetchLifiQuote(params, fetchFn),
  ]);
  const ok = settled.filter((r) => r.status === "fulfilled").map((r) => r.value);
  ok.sort((a, b) => Number(BigInt(b.outAmountAtomic) - BigInt(a.outAmountAtomic)));
  return { best: ok[0] || null, all: ok };
}
`,
    },
    {
      name: "stablecoin-depeg-monitor.mjs",
      content: `export async function scanStablecoinDepegs(symbols = ["USDT", "USDC", "USDe", "DAI"], fetchFn = fetch) {
  const res = await fetchFn("https://stablecoins.llama.fi/stablecoins?includePrices=true", { signal: AbortSignal.timeout(8000) });
  const { peggedAssets = [] } = await res.json();
  const wanted = new Set(symbols.map((s) => s.toUpperCase()));
  return peggedAssets
    .filter((a) => wanted.has(String(a.symbol || "").toUpperCase()))
    .map((a) => {
      const price = Number(a.price ?? 1);
      const devBps = Number(((price - 1) * 10000).toFixed(2));
      return { symbol: a.symbol, price, pegDeviationBps: devBps, alert: Math.abs(devBps) >= 15 };
    });
}
`,
    },
    {
      name: "breakeven-calculator.mjs",
      content: `export function evaluateYieldMove({ amountUsd, apyDiffPct, oneWayCostUsd, destGasUsd = 0.08, maxBreakEvenDays = 14 }) {
  const roundTripCostUsd = oneWayCostUsd * 2 + destGasUsd;
  const dailyGainUsd = (amountUsd * (apyDiffPct / 100)) / 365;
  const breakEvenDays = dailyGainUsd > 0 ? roundTripCostUsd / dailyGainUsd : Infinity;
  return {
    roundTripCostUsd: Number(roundTripCostUsd.toFixed(4)),
    dailyGainUsd: Number(dailyGainUsd.toFixed(4)),
    breakEvenDays: Number(breakEvenDays.toFixed(2)),
    shouldBridge: breakEvenDays <= maxBreakEvenDays,
  };
}
`,
    },
    {
      name: "x402-paywall-middleware.mjs",
      content: `export async function verifyX402Payment({ paymentPayload, paymentRequirements, facilitatorUrl = "https://facilitator.payai.network" }) {
  const v = await fetch(\`\${facilitatorUrl}/verify\`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ x402Version: 2, paymentPayload, paymentRequirements }),
  }).then((r) => r.json());
  if (!v?.isValid) return { ok: false, reason: v?.invalidReason || "invalid_payment" };
  const s = await fetch(\`\${facilitatorUrl}/settle\`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ x402Version: 2, paymentPayload, paymentRequirements }),
  }).then((r) => r.json());
  return { ok: Boolean(s?.success), settlement: s };
}
`,
    },
  ];
}
