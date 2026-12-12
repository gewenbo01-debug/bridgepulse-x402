/**
 * Live zero-API-key Cross-Chain Bridge Aggregator (Relay + deBridge DLN + LI.FI),
 * DefiLlama Stablecoin Depeg Radar, and Cross-Chain Yield Break-Even Engine.
 */

import crypto from "node:crypto";
import { CHAIN_REGISTRY, PAY_TO_ADDRESS } from "./config.js";

const CHAIN_ALIASES = {
  base: "base",
  "8453": "base",
  arbitrum: "arbitrum",
  arb: "arbitrum",
  "42161": "arbitrum",
  optimism: "optimism",
  op: "optimism",
  "10": "optimism",
  polygon: "polygon",
  matic: "polygon",
  pol: "polygon",
  "137": "polygon",
  ethereum: "ethereum",
  eth: "ethereum",
  mainnet: "ethereum",
  "1": "ethereum",
};

const STABLE_CACHE = { ts: 0, assets: null };
const CACHE_TTL_MS = 5 * 60 * 1000;

export function resolveChainKey(raw = "") {
  return CHAIN_ALIASES[String(raw || "").trim().toLowerCase()] || null;
}

export function isValidEvmAddress(addr = "") {
  return typeof addr === "string" && /^0x[0-9a-fA-F]{40}$/.test(addr.trim());
}

export function toAtomicUnits(amountStr, decimals) {
  const clean = String(amountStr).trim();
  if (!/^\d+(\.\d+)?$/.test(clean)) return null;
  const [whole, frac = ""] = clean.split(".");
  const paddedFrac = (frac + "0".repeat(decimals)).slice(0, decimals);
  const val = BigInt(whole) * 10n ** BigInt(decimals) + BigInt(paddedFrac || "0");
  return val > 0n ? val.toString() : null;
}

export function fromAtomicUnits(atomicStr, decimals, precision = 6) {
  try {
    const val = BigInt(String(atomicStr || "0"));
    const div = 10n ** BigInt(decimals);
    const whole = val / div;
    const rem = val % div;
    const fracFull = rem.toString().padStart(decimals, "0");
    return Number(`${whole}.${fracFull.slice(0, precision)}`);
  } catch {
    return 0;
  }
}

function makeReceipt(payload) {
  return crypto.createHash("sha256").update(JSON.stringify(payload)).digest("hex");
}

export function validateQuoteParams({ fromChain, toChain, token = "USDC", amount = "100", sender } = {}) {
  const srcKey = resolveChainKey(fromChain);
  const dstKey = resolveChainKey(toChain);
  if (!srcKey) return `Unsupported fromChain '${fromChain}'. Supported: base, arbitrum, optimism, polygon, ethereum.`;
  if (!dstKey) return `Unsupported toChain '${toChain}'. Supported: base, arbitrum, optimism, polygon, ethereum.`;
  if (srcKey === dstKey) return "fromChain and toChain must be different chains.";
  const sym = String(token || "USDC").trim().toUpperCase();
  if (!CHAIN_REGISTRY[srcKey].tokens[sym]) {
    return `Token '${sym}' is not configured on ${srcKey}.`;
  }
  if (!CHAIN_REGISTRY[dstKey].tokens[sym]) {
    return `Token '${sym}' is not configured on ${dstKey}.`;
  }
  const amtNum = Number(amount);
  if (!Number.isFinite(amtNum) || amtNum <= 0 || amtNum > 10_000_000) {
    return "amount must be a positive number <= 10,000,000.";
  }
  const dec = CHAIN_REGISTRY[srcKey].tokens[sym].decimals;
  if (!toAtomicUnits(amount, dec)) {
    return "amount has invalid numeric format.";
  }
  if (sender && !isValidEvmAddress(sender)) {
    return "sender must be a valid 0x EVM address.";
  }
  return null;
}

export function validateTxParams(params = {}) {
  const err = validateQuoteParams(params);
  if (err) return err;
  if (!params.sender || !isValidEvmAddress(params.sender)) {
    return "sender EVM address (0x + 40 hex) is required for executable calldata.";
  }
  if (params.aggregator && !["relay", "dln", "lifi"].includes(String(params.aggregator).toLowerCase())) {
    return "aggregator must be one of: relay, dln, lifi.";
  }
  return null;
}

export function validatePegParams({ symbols } = {}) {
  if (symbols && String(symbols).length > 120) {
    return "symbols parameter is too long (max 120 chars).";
  }
  return null;
}

export function validateBreakevenParams({ fromChain, toChain, token = "USDC", amount = "5000", apyDiffPct = "4.5" } = {}) {
  const qErr = validateQuoteParams({ fromChain, toChain, token, amount });
  if (qErr) return qErr;
  const apy = Number(apyDiffPct);
  if (!Number.isFinite(apy) || apy <= 0 || apy > 500) {
    return "apyDiffPct must be a positive number between 0 and 500.";
  }
  return null;
}

async function queryRelay({ srcCfg, dstCfg, srcToken, dstToken, atomicAmount, sender, fetchFn }) {
  const res = await fetchFn("https://api.relay.link/quote", {
    method: "POST",
    headers: { "Content-Type": "application/json", "User-Agent": "BridgePulse-x402/1.0" },
    body: JSON.stringify({
      user: sender,
      originChainId: srcCfg.chainId,
      destinationChainId: dstCfg.chainId,
      originCurrency: srcToken.address,
      destinationCurrency: dstToken.address,
      amount: atomicAmount,
      tradeType: "EXACT_INPUT",
    }),
    signal: AbortSignal.timeout(6500),
  });
  if (!res.ok) throw new Error(`Relay HTTP ${res.status}`);
  const data = await res.json();
  const outAtomic = data?.details?.currencyOut?.amount;
  if (!outAtomic) throw new Error("Relay missing currencyOut.amount");
  const outFormatted = fromAtomicUnits(outAtomic, dstToken.decimals);
  const gasUsd = Number(data?.fees?.gas?.amountUsd || 0);
  const relayerUsd = Number(data?.fees?.relayer?.amountUsd || 0);
  const etaSeconds = Number(data?.details?.timeEstimate ?? 5);

  const steps = data?.steps || [];
  const approveStep = steps.find((s) => s.id === "approve" || s.id === "approval");
  const depositStep = steps.find((s) => s.id === "deposit") || steps[steps.length - 1];
  const approveData = approveStep?.items?.[0]?.data || null;
  const depositData = depositStep?.items?.[0]?.data || null;

  return {
    aggregator: "relay",
    routeTool: data?.protocol?.v2?.orderId ? "relay-v2" : "relay-solver",
    outAmountAtomic: String(outAtomic),
    outAmountFormatted: outFormatted,
    outUsd: Number(data?.details?.currencyOut?.amountUsd || outFormatted),
    gasUsd: Number(gasUsd.toFixed(6)),
    protocolFeeUsd: Number(relayerUsd.toFixed(6)),
    etaSeconds,
    txBundle: depositData
      ? {
          approveTx: approveData
            ? {
                to: approveData.to,
                data: approveData.data,
                value: String(approveData.value || "0"),
                chainId: Number(approveData.chainId || srcCfg.chainId),
                gasLimit: String(approveData.gas || "65000"),
              }
            : null,
          bridgeTx: {
            to: depositData.to,
            data: depositData.data,
            value: String(depositData.value || "0"),
            chainId: Number(depositData.chainId || srcCfg.chainId),
            gasLimit: String(depositData.gas || "250000"),
          },
        }
      : null,
  };
}

async function queryDln({ srcCfg, dstCfg, srcToken, dstToken, atomicAmount, sender, fetchFn }) {
  const qs = new URLSearchParams({
    srcChainId: String(srcCfg.chainId),
    srcChainTokenIn: srcToken.address,
    srcChainTokenInAmount: atomicAmount,
    dstChainId: String(dstCfg.chainId),
    dstChainTokenOut: dstToken.address,
    dstChainTokenOutAmount: "auto",
    dstChainTokenOutRecipient: sender,
    srcChainOrderAuthorityAddress: sender,
    dstChainOrderAuthorityAddress: sender,
    prependOperatingExpenses: "true",
    affiliateFeePercent: "0",
  });
  const res = await fetchFn(`https://dln.debridge.finance/v1.0/dln/order/create-tx?${qs.toString()}`, {
    headers: { "User-Agent": "BridgePulse-x402/1.0" },
    signal: AbortSignal.timeout(6500),
  });
  if (!res.ok) throw new Error(`DLN HTTP ${res.status}`);
  const data = await res.json();
  const dstOut = data?.estimation?.dstChainTokenOut;
  const outAtomic = dstOut?.recommendedAmount || dstOut?.amount;
  if (!outAtomic) throw new Error("DLN missing dstChainTokenOut");
  const outFormatted = fromAtomicUnits(outAtomic, dstToken.decimals);
  const feeUsd = Number(data?.protocolFeeApproximateUsdValue || 0);
  const etaSeconds = Number(data?.order?.approximateFulfillmentDelay ?? 3);
  const tx = data?.tx || null;

  return {
    aggregator: "dln",
    routeTool: "debridge-dln",
    outAmountAtomic: String(outAtomic),
    outAmountFormatted: outFormatted,
    outUsd: Number((dstOut?.recommendedApproximateUsdValue ?? outFormatted).toFixed(6)),
    gasUsd: 0.002,
    protocolFeeUsd: Number(feeUsd.toFixed(6)),
    etaSeconds,
    txBundle: tx?.to && tx?.data
      ? {
          approveTx: tx.allowanceTarget
            ? {
                note: "Approve ERC-20 allowanceTarget before broadcasting bridgeTx",
                token: srcToken.address,
                spender: tx.allowanceTarget,
                amountAtomic: atomicAmount,
                chainId: srcCfg.chainId,
              }
            : null,
          bridgeTx: {
            to: tx.to,
            data: tx.data,
            value: String(tx.value || "0"),
            chainId: srcCfg.chainId,
            gasLimit: "300000",
          },
        }
      : null,
  };
}

async function queryLifi({ srcCfg, dstCfg, srcToken, dstToken, atomicAmount, sender, fetchFn }) {
  const qs = new URLSearchParams({
    fromChain: String(srcCfg.chainId),
    toChain: String(dstCfg.chainId),
    fromToken: srcToken.address,
    toToken: dstToken.address,
    fromAmount: atomicAmount,
    fromAddress: sender,
  });
  const res = await fetchFn(`https://li.quest/v1/quote?${qs.toString()}`, {
    headers: { "User-Agent": "BridgePulse-x402/1.0" },
    signal: AbortSignal.timeout(6500),
  });
  if (!res.ok) throw new Error(`LIFI HTTP ${res.status}`);
  const data = await res.json();
  const est = data?.estimate;
  const outAtomic = est?.toAmount;
  if (!outAtomic) throw new Error("LIFI missing estimate.toAmount");
  const outFormatted = fromAtomicUnits(outAtomic, dstToken.decimals);
  const gasUsd = (est?.gasCosts || []).reduce((acc, g) => acc + Number(g.amountUSD || 0), 0);
  const feeUsd = (est?.feeCosts || []).reduce((acc, f) => acc + Number(f.amountUSD || 0), 0);
  const etaSeconds = Number(est?.executionDuration ?? 120);
  const tx = data?.transactionRequest || null;

  return {
    aggregator: "lifi",
    routeTool: data?.tool || "lifi",
    outAmountAtomic: String(outAtomic),
    outAmountFormatted: outFormatted,
    outUsd: Number(outFormatted.toFixed(6)),
    gasUsd: Number(gasUsd.toFixed(6)),
    protocolFeeUsd: Number(feeUsd.toFixed(6)),
    etaSeconds,
    txBundle: tx?.to && tx?.data
      ? {
          approveTx: est?.approvalAddress
            ? {
                note: "Approve ERC-20 approvalAddress before broadcasting bridgeTx",
                token: srcToken.address,
                spender: est.approvalAddress,
                amountAtomic: atomicAmount,
                chainId: srcCfg.chainId,
              }
            : null,
          bridgeTx: {
            to: tx.to,
            data: tx.data,
            value: String(tx.value || "0"),
            chainId: Number(tx.chainId || srcCfg.chainId),
            gasLimit: String(tx.gasLimit || "350000"),
          },
        }
      : null,
  };
}

export async function fetchBridgeQuotes(
  { fromChain = "base", toChain = "arbitrum", token = "USDC", amount = "100", sender = PAY_TO_ADDRESS } = {},
  fetchFn = fetch
) {
  const err = validateQuoteParams({ fromChain, toChain, token, amount, sender });
  if (err) throw new Error(err);

  const srcKey = resolveChainKey(fromChain);
  const dstKey = resolveChainKey(toChain);
  const sym = String(token).trim().toUpperCase();
  const srcCfg = CHAIN_REGISTRY[srcKey];
  const dstCfg = CHAIN_REGISTRY[dstKey];
  const srcToken = srcCfg.tokens[sym];
  const dstToken = dstCfg.tokens[sym];
  const atomicAmount = toAtomicUnits(amount, srcToken.decimals);
  const inputAmountNum = Number(amount);

  const settled = await Promise.allSettled([
    queryRelay({ srcCfg, dstCfg, srcToken, dstToken, atomicAmount, sender, fetchFn }),
    queryDln({ srcCfg, dstCfg, srcToken, dstToken, atomicAmount, sender, fetchFn }),
    queryLifi({ srcCfg, dstCfg, srcToken, dstToken, atomicAmount, sender, fetchFn }),
  ]);

  const quotes = [];
  const errors = [];
  const names = ["relay", "dln", "lifi"];
  settled.forEach((r, idx) => {
    if (r.status === "fulfilled") {
      quotes.push(r.value);
    } else {
      errors.push({ aggregator: names[idx], error: r.reason?.message || "Upstream error" });
    }
  });

  if (quotes.length === 0) {
    throw new Error(`All bridge aggregators failed: ${errors.map((e) => `${e.aggregator}: ${e.error}`).join("; ")}`);
  }

  quotes.sort((a, b) => b.outAmountFormatted - a.outAmountFormatted || a.etaSeconds - b.etaSeconds);
  const best = quotes[0];
  const worst = quotes[quotes.length - 1];
  const spreadAmount = Math.max(0, best.outAmountFormatted - worst.outAmountFormatted);
  const spreadBps = Number(((spreadAmount / inputAmountNum) * 10000).toFixed(2));
  const fastest = [...quotes].sort((a, b) => a.etaSeconds - b.etaSeconds)[0];

  const payload = {
    service: "bridgepulse-x402",
    timestampUtc: new Date().toISOString(),
    route: {
      fromChain: srcKey,
      fromChainId: srcCfg.chainId,
      toChain: dstKey,
      toChainId: dstCfg.chainId,
      token: sym,
      inputAmount: inputAmountNum,
      inputAtomic: atomicAmount,
    },
    summary: {
      aggregatorsResponded: quotes.length,
      bestAggregator: best.aggregator,
      bestRouteTool: best.routeTool,
      bestOutAmount: best.outAmountFormatted,
      bestEtaSeconds: best.etaSeconds,
      fastestAggregator: fastest.aggregator,
      fastestEtaSeconds: fastest.etaSeconds,
      worstAggregator: worst.aggregator,
      worstOutAmount: worst.outAmountFormatted,
      spreadBps,
      savingsOnOrder: Number(spreadAmount.toFixed(6)),
      savingsPer10k: Number(((spreadBps / 10000) * 10000).toFixed(2)),
    },
    quotes: quotes.map(({ txBundle, ...rest }) => ({
      ...rest,
      hasExecutableCalldata: Boolean(txBundle?.bridgeTx?.data),
    })),
    errors,
    _internalTxBundles: Object.fromEntries(quotes.map((q) => [q.aggregator, q.txBundle])),
  };

  const { _internalTxBundles, ...publicPayload } = payload;
  return {
    ...publicPayload,
    auditReceipt: makeReceipt(publicPayload),
    _txBundles: _internalTxBundles,
  };
}

export async function fetchBridgeTx(
  {
    fromChain = "base",
    toChain = "arbitrum",
    token = "USDC",
    amount = "100",
    sender = PAY_TO_ADDRESS,
    aggregator = "",
  } = {},
  fetchFn = fetch
) {
  const err = validateTxParams({ fromChain, toChain, token, amount, sender, aggregator });
  if (err) throw new Error(err);

  const quoteRes = await fetchBridgeQuotes({ fromChain, toChain, token, amount, sender }, fetchFn);
  const pref = String(aggregator || "").trim().toLowerCase();
  const chosenQuote =
    (pref && quoteRes.quotes.find((q) => q.aggregator === pref)) ||
    quoteRes.quotes.find((q) => quoteRes._txBundles?.[q.aggregator]?.bridgeTx) ||
    quoteRes.quotes[0];

  const txBundle = quoteRes._txBundles?.[chosenQuote.aggregator] || null;
  if (!txBundle?.bridgeTx) {
    throw new Error(`No executable calldata available from ${chosenQuote.aggregator}`);
  }

  const out = {
    service: "bridgepulse-x402",
    timestampUtc: quoteRes.timestampUtc,
    route: quoteRes.route,
    sender,
    selectedAggregator: chosenQuote.aggregator,
    routeTool: chosenQuote.routeTool,
    expectedOutAmount: chosenQuote.outAmountFormatted,
    etaSeconds: chosenQuote.etaSeconds,
    gasUsd: chosenQuote.gasUsd,
    protocolFeeUsd: chosenQuote.protocolFeeUsd,
    approveTx: txBundle.approveTx,
    bridgeTx: txBundle.bridgeTx,
    alternativeQuotes: quoteRes.quotes,
  };
  return { ...out, auditReceipt: makeReceipt(out) };
}

export async function fetchStablecoinPeg({ symbols = "USDT,USDC,USDe,USDS,DAI,PYUSD,FDUSD,FRAX" } = {}, fetchFn = fetch) {
  const err = validatePegParams({ symbols });
  if (err) throw new Error(err);

  const now = Date.now();
  let peggedAssets = STABLE_CACHE.assets;
  if (!peggedAssets || now - STABLE_CACHE.ts > CACHE_TTL_MS) {
    const res = await fetchFn("https://stablecoins.llama.fi/stablecoins?includePrices=true", {
      headers: { "User-Agent": "BridgePulse-x402/1.0" },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error(`DefiLlama stablecoins HTTP ${res.status}`);
    const data = await res.json();
    peggedAssets = Array.isArray(data?.peggedAssets) ? data.peggedAssets : [];
    STABLE_CACHE.ts = now;
    STABLE_CACHE.assets = peggedAssets;
  }

  const wanted = String(symbols || "USDT,USDC,USDe,USDS,DAI,PYUSD,FDUSD,FRAX")
    .split(",")
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean)
    .slice(0, 12);

  const bySymbol = new Map();
  for (const asset of peggedAssets) {
    const sym = String(asset?.symbol || "").toUpperCase();
    if (!sym || bySymbol.has(sym)) continue;
    bySymbol.set(sym, asset);
  }

  const coins = [];
  for (const sym of wanted) {
    const a = bySymbol.get(sym);
    if (!a) continue;
    const price = Number(a.price ?? 1);
    const devBps = Number(((price - 1) * 10000).toFixed(2));
    const absBps = Math.abs(devBps);
    const circ = Number(a?.circulating?.peggedUSD || 0);
    const prevDay = Number(a?.circulatingPrevDay?.peggedUSD || circ);
    const prevWeek = Number(a?.circulatingPrevWeek?.peggedUSD || circ);
    const chg24hPct = prevDay > 0 ? Number((((circ - prevDay) / prevDay) * 100).toFixed(3)) : 0;
    const chg7dPct = prevWeek > 0 ? Number((((circ - prevWeek) / prevWeek) * 100).toFixed(3)) : 0;
    const status = absBps >= 40 ? "DEPEG_ALERT" : absBps >= 15 ? "WATCH" : "NORMAL";
    const chainEntries = Object.entries(a?.chainCirculating || {})
      .map(([chain, obj]) => ({ chain, usdB: Number(((obj?.current?.peggedUSD || 0) / 1e9).toFixed(2)) }))
      .sort((x, y) => y.usdB - x.usdB)
      .slice(0, 3);

    coins.push({
      symbol: sym,
      name: a.name || sym,
      pegMechanism: a.pegMechanism || "unknown",
      price: Number(price.toFixed(6)),
      pegDeviationBps: devBps,
      stressStatus: status,
      circulatingUsdB: Number((circ / 1e9).toFixed(3)),
      supplyDelta24hPct: chg24hPct,
      supplyDelta7dPct: chg7dPct,
      topChains: chainEntries,
    });
  }

  const alerts = coins.filter((c) => c.stressStatus !== "NORMAL").length;
  const maxAbsDevBps = coins.reduce((m, c) => Math.max(m, Math.abs(c.pegDeviationBps)), 0);
  const marketRegime = alerts >= 2 || maxAbsDevBps >= 40 ? "STRESSED" : maxAbsDevBps >= 15 ? "CAUTIOUS" : "CALM";

  const out = {
    service: "bridgepulse-x402",
    timestampUtc: new Date().toISOString(),
    indexedStablecoinsTotal: peggedAssets.length,
    marketRegime,
    maxAbsDeviationBps: maxAbsDevBps,
    alertCount: alerts,
    coins,
  };
  return { ...out, auditReceipt: makeReceipt(out) };
}

export async function fetchBridgeBreakEven(
  {
    fromChain = "base",
    toChain = "arbitrum",
    token = "USDC",
    amount = "5000",
    apyDiffPct = "4.5",
    sender = PAY_TO_ADDRESS,
  } = {},
  fetchFn = fetch
) {
  const err = validateBreakevenParams({ fromChain, toChain, token, amount, apyDiffPct });
  if (err) throw new Error(err);

  const q = await fetchBridgeQuotes({ fromChain, toChain, token, amount, sender }, fetchFn);
  const amountNum = Number(amount);
  const apyDiff = Number(apyDiffPct);
  const best = q.quotes[0];
  const oneWayBridgeLoss = Math.max(0, amountNum - best.outAmountFormatted);
  const oneWayTotalUsd = oneWayBridgeLoss + best.gasUsd;
  const destGasBufferUsd = q.route.toChain === "ethereum" ? 4.5 : 0.08;
  const roundTripCostUsd = Number((oneWayTotalUsd * 2 + destGasBufferUsd).toFixed(4));
  const dailyYieldGainUsd = Number(((amountNum * (apyDiff / 100)) / 365).toFixed(4));
  const breakEvenDays = dailyYieldGainUsd > 0 ? Number((roundTripCostUsd / dailyYieldGainUsd).toFixed(2)) : 9999;
  const net30dProfitUsd = Number((dailyYieldGainUsd * 30 - roundTripCostUsd).toFixed(4));
  const shouldBridge = breakEvenDays <= 14 && net30dProfitUsd > 0;

  const out = {
    service: "bridgepulse-x402",
    timestampUtc: q.timestampUtc,
    route: q.route,
    apyDiffPct: apyDiff,
    bestAggregator: best.aggregator,
    oneWayCostUsd: Number(oneWayTotalUsd.toFixed(4)),
    roundTripCostUsd,
    dailyYieldGainUsd,
    breakEvenDays,
    net30dProfitUsd,
    shouldBridge,
    verdict: shouldBridge
      ? `BRIDGE_NOW: breaks even in ${breakEvenDays} days; +$${net30dProfitUsd} net over 30d`
      : `HOLD: ${breakEvenDays}d break-even exceeds 14d threshold`,
  };
  return { ...out, auditReceipt: makeReceipt(out) };
}

export function getSampleQuote() {
  return {
    sample: true,
    service: "bridgepulse-x402",
    route: { fromChain: "base", fromChainId: 8453, toChain: "arbitrum", toChainId: 42161, token: "USDC", inputAmount: 100 },
    summary: {
      aggregatorsResponded: 3,
      bestAggregator: "relay",
      bestRouteTool: "relay-solver",
      bestOutAmount: 99.967555,
      bestEtaSeconds: 1,
      fastestAggregator: "relay",
      fastestEtaSeconds: 1,
      worstAggregator: "lifi",
      worstOutAmount: 99.75,
      spreadBps: 21.76,
      savingsOnOrder: 0.217555,
      savingsPer10k: 21.76,
    },
    quotes: [
      { aggregator: "relay", routeTool: "relay-solver", outAmountFormatted: 99.967555, gasUsd: 0.000761, protocolFeeUsd: 0.03244, etaSeconds: 1, hasExecutableCalldata: true },
      { aggregator: "dln", routeTool: "debridge-dln", outAmountFormatted: 99.920018, gasUsd: 0.002, protocolFeeUsd: 0.0799, etaSeconds: 1, hasExecutableCalldata: true },
      { aggregator: "lifi", routeTool: "polymerStandard", outAmountFormatted: 99.75, gasUsd: 0.0022, protocolFeeUsd: 0.2487, etaSeconds: 1080, hasExecutableCalldata: true },
    ],
  };
}

export function getSamplePeg() {
  return {
    sample: true,
    service: "bridgepulse-x402",
    indexedStablecoinsTotal: 477,
    marketRegime: "CALM",
    maxAbsDeviationBps: 5.4,
    alertCount: 0,
    coins: [
      { symbol: "USDT", name: "Tether", price: 0.99946, pegDeviationBps: -5.4, stressStatus: "NORMAL", circulatingUsdB: 185.2, supplyDelta7dPct: 0.42 },
      { symbol: "USDC", name: "USD Coin", price: 0.99984, pegDeviationBps: -1.6, stressStatus: "NORMAL", circulatingUsdB: 75.8, supplyDelta7dPct: 0.91 },
      { symbol: "USDe", name: "Ethena USDe", price: 0.99997, pegDeviationBps: -0.3, stressStatus: "NORMAL", circulatingUsdB: 6.1, supplyDelta7dPct: 1.15 },
    ],
  };
}

export function getSampleBreakEven() {
  return {
    sample: true,
    service: "bridgepulse-x402",
    route: { fromChain: "base", toChain: "arbitrum", token: "USDC", inputAmount: 5000 },
    apyDiffPct: 4.5,
    bestAggregator: "relay",
    oneWayCostUsd: 1.62,
    roundTripCostUsd: 3.32,
    dailyYieldGainUsd: 0.6164,
    breakEvenDays: 5.39,
    net30dProfitUsd: 15.17,
    shouldBridge: true,
    verdict: "BRIDGE_NOW: breaks even in 5.39 days; +$15.17 net over 30d",
  };
}
