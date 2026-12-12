/**
 * Streamable HTTP & stdio MCP Server for BridgePulse x402.
 */

import {
  fetchBridgeBreakEven,
  fetchBridgeQuotes,
  fetchBridgeTx,
  fetchStablecoinPeg,
  getSampleBreakEven,
  getSamplePeg,
  getSampleQuote,
  validateBreakevenParams,
  validatePegParams,
  validateQuoteParams,
  validateTxParams,
} from "./bridgeEngine.js";
import { PAY_TO_ADDRESS, PRICING, SERVICE_ID, SERVICE_NAME, SERVICE_VERSION } from "./config.js";
import { buildPaymentRequiredBody, extractPaymentHeader, verifyAndSettleX402 } from "./x402.js";

const TOOL_LIST = [
  {
    name: "get_bridge_quote",
    description:
      "Compare live cross-chain bridge quotes across Relay, deBridge DLN, and LI.FI (Base, Arbitrum, Optimism, Polygon, Ethereum) with output amount, fees, ETA, and spread bps (or pass sample=true).",
    annotations: {
      title: "Cross-Chain Bridge Quote Comparator",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        fromChain: { type: "string", description: "base, arbitrum, optimism, polygon, or ethereum" },
        toChain: { type: "string", description: "base, arbitrum, optimism, polygon, or ethereum" },
        token: { type: "string", enum: ["USDC", "USDT", "ETH"], maxLength: 10, description: "USDC, USDT, or ETH" },
        amount: { type: "string", description: "Human amount e.g. 100" },
        sample: { type: "boolean" },
      },
    },
  },
  {
    name: "get_bridge_tx",
    description:
      "Return executable unsigned ERC-20 approveTx and bridgeTx calldata from the top live bridge aggregator for a sender EVM address (or pass sample=true).",
    annotations: {
      title: "Unsigned Cross-Chain Bridge Calldata",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: true,
    },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        fromChain: { type: "string" },
        toChain: { type: "string" },
        token: { type: "string", enum: ["USDC", "USDT", "ETH"], maxLength: 10 },
        amount: { type: "string" },
        sender: { type: "string", description: "0x EVM sender address" },
        aggregator: { type: "string", description: "Optional: relay, dln, or lifi" },
        sample: { type: "boolean" },
      },
    },
  },
  {
    name: "get_stablecoin_peg",
    description:
      "Inspect live stablecoin peg deviation in bps, 24h/7d circulating supply delta, and depeg stress status across DefiLlama stablecoins (or pass sample=true).",
    annotations: {
      title: "Stablecoin Depeg & Supply Stress Radar",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        symbols: { type: "string", description: "Comma-separated e.g. USDT,USDC,USDe,USDS,DAI" },
        sample: { type: "boolean" },
      },
    },
  },
  {
    name: "get_bridge_breakeven",
    description:
      "Compute gas-adjusted round-trip bridge drag, break-even days, and net 30-day profit when moving capital for a higher cross-chain APY (or pass sample=true).",
    annotations: {
      title: "Cross-Chain Yield Move Break-Even Oracle",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        fromChain: { type: "string" },
        toChain: { type: "string" },
        token: { type: "string", enum: ["USDC", "USDT", "ETH"], maxLength: 10 },
        amount: { type: "string" },
        apyDiffPct: { type: "string", description: "Incremental APY percentage points e.g. 4.5" },
        sample: { type: "boolean" },
      },
    },
  },
  {
    name: "get_bridge_quote_paid",
    description:
      "Paid x402 endpoint ($0.002 Base USDC): live 3-aggregator cross-chain bridge quote comparison with SHA-256 auditReceipt.",
    annotations: {
      title: "Paid Bridge Quote (x402)",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["fromChain", "toChain", "token", "amount"],
      properties: {
        fromChain: { type: "string" },
        toChain: { type: "string" },
        token: { type: "string", enum: ["USDC", "USDT", "ETH"], maxLength: 10 },
        amount: { type: "string" },
      },
    },
  },
  {
    name: "get_bridge_tx_paid",
    description:
      "Paid x402 endpoint ($0.004 Base USDC): executable unsigned approveTx + bridgeTx calldata with SHA-256 auditReceipt.",
    annotations: {
      title: "Paid Bridge Calldata (x402)",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: true,
    },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["fromChain", "toChain", "token", "amount", "sender"],
      properties: {
        fromChain: { type: "string" },
        toChain: { type: "string" },
        token: { type: "string", enum: ["USDC", "USDT", "ETH"], maxLength: 10 },
        amount: { type: "string" },
        sender: { type: "string" },
        aggregator: { type: "string" },
      },
    },
  },
  {
    name: "get_stablecoin_peg_paid",
    description:
      "Paid x402 endpoint ($0.002 Base USDC): live DefiLlama stablecoin depeg & supply velocity radar with SHA-256 auditReceipt.",
    annotations: {
      title: "Paid Stablecoin Peg Radar (x402)",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["symbols"],
      properties: {
        symbols: { type: "string" },
      },
    },
  },
  {
    name: "get_bridge_breakeven_paid",
    description:
      "Paid x402 endpoint ($0.002 Base USDC): live gas-adjusted cross-chain yield break-even verdict with SHA-256 auditReceipt.",
    annotations: {
      title: "Paid Bridge Break-Even (x402)",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["fromChain", "toChain", "token", "amount", "apyDiffPct"],
      properties: {
        fromChain: { type: "string" },
        toChain: { type: "string" },
        token: { type: "string", enum: ["USDC", "USDT", "ETH"], maxLength: 10 },
        amount: { type: "string" },
        apyDiffPct: { type: "string" },
      },
    },
  },
];

function okText(data) {
  return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
}

function errText(message, extra = {}) {
  return {
    isError: true,
    content: [{ type: "text", text: JSON.stringify({ error: message, ...extra }, null, 2) }],
  };
}

async function runPaidMcpTool({ headers, amountAtomic, resourceUrl, description, bazaarMeta, runner, fetchFn }) {
  const paymentPayload = extractPaymentHeader(headers);
  if (!paymentPayload) {
    return errText("Payment Required via Base USDC x402", {
      paymentRequired: buildPaymentRequiredBody({ amountAtomic, resourceUrl, description, bazaarMeta }),
    });
  }
  const settled = await verifyAndSettleX402({ paymentPayload, amountAtomic, resourceUrl, description, fetchFn });
  if (!settled.ok) {
    return errText(`x402 settlement failed: ${settled.reason}`);
  }
  const out = await runner();
  return okText({ ...out, x402_settlement: settled.settlement });
}

export async function handleMcpRequest(
  rpc,
  { baseUrl = "https://bridgepulse.psyverse.fun", headers = {}, fetchFn = fetch } = {}
) {
  const id = rpc?.id ?? null;
  const method = rpc?.method;
  const params = rpc?.params || {};

  if (method === "notifications/initialized") {
    return null;
  }
  if (method === "initialize") {
    return {
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion: "2024-11-05",
        capabilities: { tools: {} },
        serverInfo: { name: SERVICE_ID, title: SERVICE_NAME, version: SERVICE_VERSION },
      },
    };
  }
  if (method === "tools/list") {
    return { jsonrpc: "2.0", id, result: { tools: TOOL_LIST } };
  }
  if (method === "tools/call") {
    const tool = params.name;
    const args = params.arguments || {};
    try {
      if (tool === "get_bridge_quote") {
        if (args.sample) return { jsonrpc: "2.0", id, result: okText(getSampleQuote()) };
        const p = {
          fromChain: args.fromChain || "base",
          toChain: args.toChain || "arbitrum",
          token: args.token || "USDC",
          amount: args.amount || "100",
        };
        const v = validateQuoteParams(p);
        if (v) return { jsonrpc: "2.0", id, result: errText(v) };
        const res = await fetchBridgeQuotes(p, fetchFn);
        const { _txBundles, ...clean } = res;
        return { jsonrpc: "2.0", id, result: okText(clean) };
      }
      if (tool === "get_bridge_tx") {
        if (args.sample) return { jsonrpc: "2.0", id, result: okText(getSampleQuote()) };
        const p = {
          fromChain: args.fromChain || "base",
          toChain: args.toChain || "arbitrum",
          token: args.token || "USDC",
          amount: args.amount || "100",
          sender: args.sender || PAY_TO_ADDRESS,
          aggregator: args.aggregator || "",
        };
        const v = validateTxParams(p);
        if (v) return { jsonrpc: "2.0", id, result: errText(v) };
        return { jsonrpc: "2.0", id, result: okText(await fetchBridgeTx(p, fetchFn)) };
      }
      if (tool === "get_stablecoin_peg") {
        if (args.sample) return { jsonrpc: "2.0", id, result: okText(getSamplePeg()) };
        const p = { symbols: args.symbols || "USDT,USDC,USDe,USDS,DAI,PYUSD" };
        const v = validatePegParams(p);
        if (v) return { jsonrpc: "2.0", id, result: errText(v) };
        return { jsonrpc: "2.0", id, result: okText(await fetchStablecoinPeg(p, fetchFn)) };
      }
      if (tool === "get_bridge_breakeven") {
        if (args.sample) return { jsonrpc: "2.0", id, result: okText(getSampleBreakEven()) };
        const p = {
          fromChain: args.fromChain || "base",
          toChain: args.toChain || "arbitrum",
          token: args.token || "USDC",
          amount: args.amount || "5000",
          apyDiffPct: args.apyDiffPct || "4.5",
        };
        const v = validateBreakevenParams(p);
        if (v) return { jsonrpc: "2.0", id, result: errText(v) };
        return { jsonrpc: "2.0", id, result: okText(await fetchBridgeBreakEven(p, fetchFn)) };
      }
      if (tool === "get_bridge_quote_paid") {
        const v = validateQuoteParams(args);
        if (v) return { jsonrpc: "2.0", id, result: errText(v) };
        const res = await runPaidMcpTool({
          headers,
          amountAtomic: PRICING.quoteAtomic,
          resourceUrl: `${baseUrl}/api/bridge/quote`,
          description: "Cross-chain bridge quote comparator ($0.002 Base USDC)",
          bazaarMeta: { method: "GET", queryParams: args, outputExample: getSampleQuote() },
          runner: async () => {
            const r = await fetchBridgeQuotes(args, fetchFn);
            const { _txBundles, ...clean } = r;
            return clean;
          },
          fetchFn,
        });
        return { jsonrpc: "2.0", id, result: res };
      }
      if (tool === "get_bridge_tx_paid") {
        const v = validateTxParams(args);
        if (v) return { jsonrpc: "2.0", id, result: errText(v) };
        const res = await runPaidMcpTool({
          headers,
          amountAtomic: PRICING.txAtomic,
          resourceUrl: `${baseUrl}/api/bridge/tx`,
          description: "Executable unsigned bridge calldata ($0.004 Base USDC)",
          bazaarMeta: { method: "POST", bodyParams: args, outputExample: getSampleQuote() },
          runner: () => fetchBridgeTx(args, fetchFn),
          fetchFn,
        });
        return { jsonrpc: "2.0", id, result: res };
      }
      if (tool === "get_stablecoin_peg_paid") {
        const v = validatePegParams(args);
        if (v) return { jsonrpc: "2.0", id, result: errText(v) };
        const res = await runPaidMcpTool({
          headers,
          amountAtomic: PRICING.pegAtomic,
          resourceUrl: `${baseUrl}/api/stablecoin/peg`,
          description: "Live stablecoin depeg stress radar ($0.002 Base USDC)",
          bazaarMeta: { method: "GET", queryParams: args, outputExample: getSamplePeg() },
          runner: () => fetchStablecoinPeg(args, fetchFn),
          fetchFn,
        });
        return { jsonrpc: "2.0", id, result: res };
      }
      if (tool === "get_bridge_breakeven_paid") {
        const v = validateBreakevenParams(args);
        if (v) return { jsonrpc: "2.0", id, result: errText(v) };
        const res = await runPaidMcpTool({
          headers,
          amountAtomic: PRICING.breakevenAtomic,
          resourceUrl: `${baseUrl}/api/bridge/breakeven`,
          description: "Cross-chain yield move break-even verdict ($0.002 Base USDC)",
          bazaarMeta: { method: "GET", queryParams: args, outputExample: getSampleBreakEven() },
          runner: () => fetchBridgeBreakEven(args, fetchFn),
          fetchFn,
        });
        return { jsonrpc: "2.0", id, result: res };
      }
      return { jsonrpc: "2.0", id, error: { code: -32601, message: `Unknown tool: ${tool}` } };
    } catch (err) {
      return { jsonrpc: "2.0", id, result: errText(err.message) };
    }
  }

  return { jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${method}` } };
}
