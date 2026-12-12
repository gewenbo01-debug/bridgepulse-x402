/**
 * Shared HTTP router for Vercel Serverless (api/index.js) and local Node server (server.js).
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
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
import {
  BRIDGEPULSE_GUIDES,
  CANONICAL_URL,
  PAY_TO_ADDRESS,
  PRICING,
  SERVICE_ID,
  SERVICE_NAME,
  SERVICE_VERSION,
} from "./config.js";
import { buildLlmsTxt, buildMcpManifest, buildOpenApiSpec, buildX402Catalog } from "./discovery.js";
import { handleMcpRequest } from "./mcp.js";
import { renderBadgeSvg, renderGuidePage, renderHomePage, renderReportPage } from "./pages.js";
import {
  buildSampleZipBuffer,
  buildZipBuffer,
  getKitManifest,
  verifyKitToken,
  verifyOnChainStablecoinOrder,
} from "./txVerifier.js";
import {
  buildCompactPaymentHeader,
  buildPaymentRequiredBody,
  encodeBase64Json,
  extractPaymentHeader,
  verifyAndSettleX402,
} from "./x402.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(__dirname, "..", "public");

function corsHeaders(extra = {}) {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, HEAD, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, PAYMENT-SIGNATURE, X-PAYMENT, Authorization",
    "Access-Control-Expose-Headers": "PAYMENT-REQUIRED, PAYMENT-RESPONSE, X-PAYMENT-RESPONSE",
    ...extra,
  };
}

function sendRaw(req, res, statusCode, body, headers = {}) {
  res.writeHead(statusCode, corsHeaders(headers));
  if (req.method === "HEAD") {
    res.end();
    return;
  }
  res.end(body);
}

function sendJson(req, res, statusCode, data, extraHeaders = {}) {
  sendRaw(req, res, statusCode, JSON.stringify(data, null, 2), {
    "Content-Type": "application/json; charset=utf-8",
    ...extraHeaders,
  });
}

function sendHtml(req, res, statusCode, html) {
  sendRaw(req, res, statusCode, html, {
    "Content-Type": "text/html; charset=utf-8",
  });
}

async function readJsonBody(req) {
  if (req.body && typeof req.body === "object") return req.body;
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString("utf8").trim();
  if (!raw) return {};
  return JSON.parse(raw);
}

function getBaseUrl(req) {
  const host = req.headers["x-forwarded-host"] || req.headers.host || "";
  if (host.includes("bridgepulse.psyverse.fun")) return CANONICAL_URL;
  if (!host) return CANONICAL_URL;
  const proto =
    req.headers["x-forwarded-proto"] ||
    (host.startsWith("127.0.0.1") || host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

async function handlePaidX402Route({
  req,
  res,
  baseUrl,
  amountAtomic,
  description,
  bazaarMeta,
  validateInput,
  runner,
  fetchFn = fetch,
}) {
  const resourceUrl = `${baseUrl}${new URL(req.url, baseUrl).pathname}`;
  const paymentPayload = extractPaymentHeader(req.headers);

  if (!paymentPayload) {
    const body = buildPaymentRequiredBody({ amountAtomic, resourceUrl, description, bazaarMeta });
    const encoded = encodeBase64Json(body);
    return sendJson(req, res, 402, body, {
      "PAYMENT-REQUIRED":
        encoded.length <= 8192 ? encoded : buildCompactPaymentHeader({ amountAtomic, resourceUrl, description }),
    });
  }

  const inputError = validateInput ? validateInput() : null;
  if (inputError) {
    return sendJson(req, res, 400, { error: inputError });
  }

  let settled;
  try {
    settled = await verifyAndSettleX402({ paymentPayload, amountAtomic, resourceUrl, description, fetchFn });
  } catch (err) {
    return sendJson(req, res, 400, { error: err?.message || "Invalid request parameters" });
  }

  if (!settled.ok) {
    const body = {
      ...buildPaymentRequiredBody({ amountAtomic, resourceUrl, description, bazaarMeta }),
      verificationFailedReason: settled.reason,
    };
    const encoded = encodeBase64Json(body);
    return sendJson(req, res, 402, body, {
      "PAYMENT-REQUIRED":
        encoded.length <= 8192 ? encoded : buildCompactPaymentHeader({ amountAtomic, resourceUrl, description }),
    });
  }

  const result = await runner();
  const receiptHeader = encodeBase64Json({ success: true, payer: settled.payer, settlement: settled.settlement });
  return sendJson(
    req,
    res,
    200,
    { ...result, x402_settlement: settled.settlement },
    { "PAYMENT-RESPONSE": receiptHeader, "X-PAYMENT-RESPONSE": receiptHeader }
  );
}

export async function routeRequest(req, res, { fetchFn = fetch } = {}) {
  if (req.method === "OPTIONS") {
    res.writeHead(204, corsHeaders());
    res.end();
    return;
  }

  const baseUrl = getBaseUrl(req);
  const urlObj = new URL(req.url || "/", baseUrl);
  const pathname = urlObj.pathname;
  const sp = urlObj.searchParams;

  if (pathname === "/icon.svg") {
    const svg = fs.readFileSync(path.join(PUBLIC_DIR, "icon.svg"));
    return sendRaw(req, res, 200, svg, { "Content-Type": "image/svg+xml; charset=utf-8" });
  }

  if (pathname === "/og.png") {
    const ogPath = path.join(PUBLIC_DIR, "og.png");
    if (fs.existsSync(ogPath)) {
      return sendRaw(req, res, 200, fs.readFileSync(ogPath), { "Content-Type": "image/png" });
    }
    return sendJson(req, res, 404, { error: "og.png not generated yet" });
  }

  if (pathname === "/robots.txt") {
    return sendRaw(req, res, 200, `User-agent: *\nAllow: /\nSitemap: ${CANONICAL_URL}/sitemap.xml\n`, {
      "Content-Type": "text/plain; charset=utf-8",
    });
  }

  if (pathname === "/sitemap.xml") {
    const urls = ["/", "/report", ...BRIDGEPULSE_GUIDES.map((g) => `/guides/${g.slug}`)];
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
      .map((u) => `  <url><loc>${CANONICAL_URL}${u}</loc></url>`)
      .join("\n")}\n</urlset>\n`;
    return sendRaw(req, res, 200, xml, { "Content-Type": "application/xml; charset=utf-8" });
  }

  if (pathname === "/llms.txt") {
    return sendRaw(req, res, 200, buildLlmsTxt(baseUrl), { "Content-Type": "text/plain; charset=utf-8" });
  }

  if (pathname === "/.well-known/x402.json" || pathname === "/.well-known/x402") {
    return sendJson(req, res, 200, buildX402Catalog(baseUrl));
  }

  if (pathname === "/.well-known/mcp.json") {
    return sendJson(req, res, 200, buildMcpManifest(baseUrl));
  }

  if (pathname === "/.well-known/agent-tools-verify.txt") {
    return sendRaw(req, res, 200, "atc_RV519xnKNbeQWUCkFky807oihV-72Xl1", {
      "Content-Type": "text/plain; charset=utf-8",
    });
  }

  if (pathname === "/openapi.json") {
    return sendJson(req, res, 200, buildOpenApiSpec(baseUrl));
  }

  if (pathname === "/api/health") {
    return sendJson(req, res, 200, {
      ok: true,
      service: SERVICE_ID,
      name: SERVICE_NAME,
      version: SERVICE_VERSION,
      payTo: PAY_TO_ADDRESS,
      network: "eip155:8453",
      kitPriceUsd: PRICING.kitUsd,
    });
  }

  if (pathname === "/api/kit-manifest") {
    return sendJson(req, res, 200, getKitManifest());
  }

  if (pathname === "/api/sample-kit") {
    return sendRaw(req, res, 200, buildSampleZipBuffer(), {
      "Content-Type": "application/zip",
      "Content-Disposition": 'attachment; filename="bridgepulse-sample-kit.zip"',
    });
  }

  if (pathname === "/api/verify-tx") {
    const body = req.method === "POST" ? await readJsonBody(req).catch(() => ({})) : {};
    const chain = sp.get("chain") || body.chain || "base";
    const txHash = sp.get("txHash") || body.txHash || "";
    const out = await verifyOnChainStablecoinOrder({ chain, txHash, fetchFn });
    return sendJson(req, res, out.status, out);
  }

  if (pathname === "/api/download-kit") {
    const token = sp.get("token") || "";
    const check = verifyKitToken(token);
    if (!check.valid) return sendJson(req, res, 403, { error: check.reason });
    return sendRaw(req, res, 200, buildZipBuffer(), {
      "Content-Type": "application/zip",
      "Content-Disposition": 'attachment; filename="bridgepulse-router-kit-v1.0.zip"',
    });
  }

  if (pathname === "/api/sample/quote") {
    return sendJson(req, res, 200, getSampleQuote());
  }
  if (pathname === "/api/sample/peg") {
    return sendJson(req, res, 200, getSamplePeg());
  }
  if (pathname === "/api/sample/breakeven") {
    return sendJson(req, res, 200, getSampleBreakEven());
  }

  if (pathname === "/api/bridge/quote" && (req.method === "GET" || req.method === "POST" || req.method === "HEAD")) {
    const body = req.method === "POST" ? await readJsonBody(req).catch(() => ({})) : {};
    const params = {
      fromChain: sp.get("fromChain") || body.fromChain || "base",
      toChain: sp.get("toChain") || body.toChain || "arbitrum",
      token: sp.get("token") || body.token || "USDC",
      amount: String(sp.get("amount") || body.amount || "100"),
    };
    return handlePaidX402Route({
      req,
      res,
      baseUrl,
      amountAtomic: PRICING.quoteAtomic,
      description: "Live 3-aggregator cross-chain bridge quote comparison across Relay, deBridge DLN & LI.FI ($0.002 Base USDC)",
      bazaarMeta: {
        method: req.method === "POST" ? "POST" : "GET",
        ...(req.method === "POST" ? { bodyParams: params } : { queryParams: params }),
        outputExample: getSampleQuote(),
      },
      validateInput: () => validateQuoteParams(params),
      runner: async () => {
        const out = await fetchBridgeQuotes(params, fetchFn);
        const { _txBundles, ...clean } = out;
        return clean;
      },
      fetchFn,
    });
  }

  if (pathname === "/api/bridge/tx" && (req.method === "GET" || req.method === "POST" || req.method === "HEAD")) {
    const body = req.method === "POST" ? await readJsonBody(req).catch(() => ({})) : {};
    const params = {
      fromChain: sp.get("fromChain") || body.fromChain || "base",
      toChain: sp.get("toChain") || body.toChain || "arbitrum",
      token: sp.get("token") || body.token || "USDC",
      amount: String(sp.get("amount") || body.amount || "100"),
      sender: sp.get("sender") || body.sender || PAY_TO_ADDRESS,
      ...(sp.get("aggregator") || body.aggregator ? { aggregator: sp.get("aggregator") || body.aggregator } : {}),
    };
    return handlePaidX402Route({
      req,
      res,
      baseUrl,
      amountAtomic: PRICING.txAtomic,
      description: "Executable unsigned approveTx + bridgeTx cross-chain calldata from winning aggregator ($0.004 Base USDC)",
      bazaarMeta: {
        method: req.method === "POST" ? "POST" : "GET",
        ...(req.method === "POST" ? { bodyParams: params } : { queryParams: params }),
        outputExample: getSampleQuote(),
      },
      validateInput: () => validateTxParams(params),
      runner: () => fetchBridgeTx(params, fetchFn),
      fetchFn,
    });
  }

  if (pathname === "/api/stablecoin/peg" && (req.method === "GET" || req.method === "POST" || req.method === "HEAD")) {
    const body = req.method === "POST" ? await readJsonBody(req).catch(() => ({})) : {};
    const params = { symbols: sp.get("symbols") || body.symbols || "USDT,USDC,USDe,USDS,DAI,PYUSD" };
    return handlePaidX402Route({
      req,
      res,
      baseUrl,
      amountAtomic: PRICING.pegAtomic,
      description: "Live DefiLlama 477-asset stablecoin depeg deviation bps & supply stress radar ($0.002 Base USDC)",
      bazaarMeta: {
        method: req.method === "POST" ? "POST" : "GET",
        ...(req.method === "POST" ? { bodyParams: params } : { queryParams: params }),
        outputExample: getSamplePeg(),
      },
      validateInput: () => validatePegParams(params),
      runner: () => fetchStablecoinPeg(params, fetchFn),
      fetchFn,
    });
  }

  if (pathname === "/api/bridge/breakeven" && (req.method === "GET" || req.method === "POST" || req.method === "HEAD")) {
    const body = req.method === "POST" ? await readJsonBody(req).catch(() => ({})) : {};
    const params = {
      fromChain: sp.get("fromChain") || body.fromChain || "base",
      toChain: sp.get("toChain") || body.toChain || "arbitrum",
      token: sp.get("token") || body.token || "USDC",
      amount: String(sp.get("amount") || body.amount || "5000"),
      apyDiffPct: String(sp.get("apyDiffPct") || body.apyDiffPct || "4.5"),
    };
    return handlePaidX402Route({
      req,
      res,
      baseUrl,
      amountAtomic: PRICING.breakevenAtomic,
      description: "Gas-adjusted cross-chain yield move break-even days & 30d net profit verdict ($0.002 Base USDC)",
      bazaarMeta: {
        method: req.method === "POST" ? "POST" : "GET",
        ...(req.method === "POST" ? { bodyParams: params } : { queryParams: params }),
        outputExample: getSampleBreakEven(),
      },
      validateInput: () => validateBreakevenParams(params),
      runner: () => fetchBridgeBreakEven(params, fetchFn),
      fetchFn,
    });
  }

  if (pathname === "/mcp" && req.method === "POST") {
    try {
      const rpc = await readJsonBody(req);
      const out = await handleMcpRequest(rpc, { baseUrl, headers: req.headers, fetchFn });
      if (out === null) return sendRaw(req, res, 202, "");
      return sendJson(req, res, 200, out);
    } catch (err) {
      return sendJson(req, res, 400, { jsonrpc: "2.0", id: null, error: { code: -32700, message: err.message } });
    }
  }

  if (pathname === "/" && (req.method === "GET" || req.method === "HEAD")) {
    return sendHtml(req, res, 200, renderHomePage());
  }

  if (pathname === "/badge.svg" && (req.method === "GET" || req.method === "HEAD")) {
    const fromChain = (sp.get("fromChain") || "BASE").toUpperCase().slice(0, 6);
    const toChain = (sp.get("toChain") || "ARB").toUpperCase().slice(0, 6);
    return sendRaw(req, res, 200, renderBadgeSvg({ status: `${fromChain}→${toChain} | $0.002` }), {
      "Content-Type": "image/svg+xml; charset=utf-8",
    });
  }

  if (pathname === "/report" && (req.method === "GET" || req.method === "HEAD")) {
    const fromChain = sp.get("fromChain") || "base";
    const toChain = sp.get("toChain") || "arbitrum";
    const token = (sp.get("token") || "USDC").toUpperCase();
    const amount = sp.get("amount") || "100";
    let quoteData = null;
    if (!validateQuoteParams({ fromChain, toChain, token, amount })) {
      try {
        const resQ = await fetchBridgeQuotes({ fromChain, toChain, token, amount }, fetchFn);
        const { _txBundles, ...clean } = resQ;
        quoteData = clean;
      } catch {
        quoteData = null;
      }
    }
    return sendHtml(req, res, 200, renderReportPage({ fromChain, toChain, token, amount, quoteData }));
  }

  if (pathname.startsWith("/guides/") && (req.method === "GET" || req.method === "HEAD")) {
    const slug = pathname.slice("/guides/".length).replace(/\/+$/, "");
    const guide = BRIDGEPULSE_GUIDES.find((g) => g.slug === slug);
    if (!guide) return sendJson(req, res, 404, { error: "Guide not found" });
    return sendHtml(req, res, 200, renderGuidePage(guide));
  }

  return sendJson(req, res, 404, { error: "Not found", service: SERVICE_ID });
}
