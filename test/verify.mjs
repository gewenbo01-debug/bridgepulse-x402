import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import http from "node:http";
import path from "node:path";
import {
  fetchBridgeBreakEven,
  fetchBridgeQuotes,
  fetchBridgeTx,
  fetchStablecoinPeg,
  validateQuoteParams,
  validateTxParams,
} from "../src/bridgeEngine.js";
import { PAY_TO_ADDRESS } from "../src/config.js";
import { routeRequest } from "../src/router.js";
import {
  buildZipBuffer,
  evaluateStablecoinReceipt,
  getKitManifest,
  verifyKitToken,
  verifyOnChainStablecoinOrder,
} from "../src/txVerifier.js";

function mockFetchFactory({ failLifi = false } = {}) {
  return async (url, opts = {}) => {
    const u = String(url);
    if (u.includes("api.relay.link/quote")) {
      const reqBody = JSON.parse(opts.body || "{}");
      const inAmt = BigInt(reqBody.amount || "100000000");
      const outAmt = (inAmt * 999675n) / 1000000n;
      const outUsd = (Number(outAmt) / 1e6).toFixed(6);
      return new Response(
        JSON.stringify({
          details: {
            timeEstimate: 1,
            currencyOut: { amount: outAmt.toString(), amountUsd: outUsd },
          },
          fees: {
            gas: { amountUsd: "0.000761" },
            relayer: { amountUsd: (Number(inAmt - outAmt) / 1e6).toFixed(6) },
          },
          protocol: { v2: { orderId: "0xrelay" } },
          steps: [
            {
              id: "approve",
              items: [{ data: { to: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", data: "0x095ea7b3", value: "0", chainId: 8453, gas: "55000" } }],
            },
            {
              id: "deposit",
              items: [{ data: { to: "0x4cD00E387622C35bDDB9b4c962C136462338BC31", data: "0xdeadbeef", value: "0", chainId: 8453, gas: "210000" } }],
            },
          ],
        }),
        { status: 200 }
      );
    }
    if (u.includes("dln.debridge.finance")) {
      const inAmt = BigInt(new URL(u).searchParams.get("srcChainTokenInAmount") || "100000000");
      const outAmt = (inAmt * 999200n) / 1000000n;
      return new Response(
        JSON.stringify({
          estimation: {
            dstChainTokenOut: { recommendedAmount: outAmt.toString(), recommendedApproximateUsdValue: Number(outAmt) / 1e6 },
          },
          order: { approximateFulfillmentDelay: 2 },
          protocolFeeApproximateUsdValue: Number(inAmt - outAmt) / 1e6,
          tx: { to: "0xeF4fB24aD0916217251F553c0596F8Edc630eb66", data: "0xcafe", value: "0", allowanceTarget: "0xeF4fB24aD0916217251F553c0596F8Edc630eb66" },
        }),
        { status: 200 }
      );
    }
    if (u.includes("li.quest/v1/quote")) {
      if (failLifi) return new Response("err", { status: 503 });
      const inAmt = BigInt(new URL(u).searchParams.get("fromAmount") || "100000000");
      const outAmt = (inAmt * 997500n) / 1000000n;
      return new Response(
        JSON.stringify({
          tool: "polymerStandard",
          estimate: {
            toAmount: outAmt.toString(),
            executionDuration: 1080,
            approvalAddress: "0x1231DEB6f5749EF6cE6943a275A1D3E7486F4EaE",
            gasCosts: [{ amountUSD: "0.0022" }],
            feeCosts: [{ amountUSD: (Number(inAmt - outAmt) / 1e6).toFixed(4) }],
          },
          transactionRequest: { to: "0x1231DEB6f5749EF6cE6943a275A1D3E7486F4EaE", data: "0xbeef", value: "0", chainId: 8453, gasLimit: "320000" },
        }),
        { status: 200 }
      );
    }
    if (u.includes("stablecoins.llama.fi")) {
      return new Response(
        JSON.stringify({
          peggedAssets: [
            {
              symbol: "USDT",
              name: "Tether",
              pegMechanism: "fiat-backed",
              price: 0.99946,
              circulating: { peggedUSD: 185200000000 },
              circulatingPrevDay: { peggedUSD: 185000000000 },
              circulatingPrevWeek: { peggedUSD: 184400000000 },
              chainCirculating: { Ethereum: { current: { peggedUSD: 80000000000 } }, Tron: { current: { peggedUSD: 75000000000 } } },
            },
            {
              symbol: "USDC",
              name: "USD Coin",
              pegMechanism: "fiat-backed",
              price: 0.99984,
              circulating: { peggedUSD: 75800000000 },
              circulatingPrevDay: { peggedUSD: 75700000000 },
              circulatingPrevWeek: { peggedUSD: 75100000000 },
              chainCirculating: { Ethereum: { current: { peggedUSD: 40000000000 } }, Base: { current: { peggedUSD: 4500000000 } } },
            },
            {
              symbol: "USDe",
              name: "Ethena USDe",
              pegMechanism: "crypto-backed",
              price: 0.9978,
              circulating: { peggedUSD: 6100000000 },
              circulatingPrevDay: { peggedUSD: 6150000000 },
              circulatingPrevWeek: { peggedUSD: 6200000000 },
              chainCirculating: { Ethereum: { current: { peggedUSD: 5800000000 } } },
            },
          ],
        }),
        { status: 200 }
      );
    }
    if (opts.method === "POST") {
      const rpc = JSON.parse(opts.body);
      if (rpc.method === "eth_getTransactionReceipt") {
        const paddedTarget = "0x" + PAY_TO_ADDRESS.slice(2).toLowerCase().padStart(64, "0");
        const paddedPayer = "0x" + "1".repeat(64);
        return new Response(
          JSON.stringify({
            jsonrpc: "2.0",
            id: 1,
            result: {
              status: "0x1",
              from: "0x1111111111111111111111111111111111111111",
              logs: [
                {
                  address: "0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9", // Arbitrum USDT
                  topics: [
                    "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef",
                    paddedPayer,
                    paddedTarget,
                  ],
                  data: "0x" + (19_000_000n).toString(16).padStart(64, "0"),
                },
              ],
            },
          }),
          { status: 200 }
        );
      }
    }
    return new Response("not found", { status: 404 });
  };
}

async function runTests() {
  const mockFetch = mockFetchFactory();

  // 1. Validation & bridge quote aggregation
  assert.ok(validateQuoteParams({ fromChain: "base", toChain: "base", token: "USDC", amount: "100" }));
  assert.equal(validateQuoteParams({ fromChain: "base", toChain: "arbitrum", token: "USDC", amount: "100" }), null);
  assert.ok(validateTxParams({ fromChain: "base", toChain: "arbitrum", token: "USDC", amount: "100", sender: "bad" }));

  const q = await fetchBridgeQuotes({ fromChain: "base", toChain: "arbitrum", token: "USDC", amount: "100" }, mockFetch);
  assert.equal(q.summary.aggregatorsResponded, 3);
  assert.equal(q.summary.bestAggregator, "relay");
  assert.equal(q.summary.worstAggregator, "lifi");
  assert.ok(q.summary.spreadBps > 20);
  assert.equal(q.auditReceipt.length, 64);

  // Partial aggregator failure resilience
  const q2 = await fetchBridgeQuotes({ fromChain: "base", toChain: "arbitrum", token: "USDC", amount: "100" }, mockFetchFactory({ failLifi: true }));
  assert.equal(q2.summary.aggregatorsResponded, 2);
  assert.equal(q2.errors.length, 1);

  // 2. Executable calldata builder
  const txRes = await fetchBridgeTx(
    { fromChain: "base", toChain: "arbitrum", token: "USDC", amount: "100", sender: PAY_TO_ADDRESS },
    mockFetch
  );
  assert.equal(txRes.selectedAggregator, "relay");
  assert.ok(txRes.approveTx.data.startsWith("0x"));
  assert.ok(txRes.bridgeTx.data.startsWith("0x"));

  // 3. Stablecoin peg radar
  const peg = await fetchStablecoinPeg({ symbols: "USDT,USDC,USDe" }, mockFetch);
  assert.equal(peg.indexedStablecoinsTotal, 3);
  assert.equal(peg.coins.find((c) => c.symbol === "USDE").stressStatus, "WATCH");
  assert.equal(peg.coins.find((c) => c.symbol === "USDT").stressStatus, "NORMAL");

  // 4. Break-even calculator
  const be = await fetchBridgeBreakEven(
    { fromChain: "base", toChain: "arbitrum", token: "USDC", amount: "5000", apyDiffPct: "8.0" },
    mockFetch
  );
  assert.equal(be.shouldBridge, true);
  assert.ok(be.breakEvenDays < 14);

  // 5. 5-chain tx verifier & pure-Node ZIP
  const manifest = getKitManifest();
  assert.equal(manifest.totalFiles, 8);
  const zip = buildZipBuffer();
  assert.equal(zip.readUInt32LE(0), 0x04034b50);
  const verifyRes = await verifyOnChainStablecoinOrder({
    chain: "arbitrum",
    txHash: "0x" + "a".repeat(64),
    fetchFn: mockFetch,
  });
  assert.equal(verifyRes.verified, true);
  assert.equal(verifyRes.tokenSymbol, "USDT");
  assert.equal(verifyKitToken(verifyRes.orderToken).valid, true);
  assert.equal(evaluateStablecoinReceipt({ receipt: { status: "0x0", logs: [] }, chainKey: "base" }).verified, false);

  // 6. HTTP Router + 402-first + HEAD + MCP integration
  const srv = http.createServer((req, res) => routeRequest(req, res, { fetchFn: mockFetch }));
  await new Promise((resolve) => srv.listen(0, "127.0.0.1", resolve));
  const port = srv.address().port;
  const base = `http://127.0.0.1:${port}`;
  try {
    for (const p of [
      "/",
      "/icon.svg",
      "/robots.txt",
      "/sitemap.xml",
      "/llms.txt",
      "/.well-known/x402.json",
      "/.well-known/mcp.json",
      "/openapi.json",
      "/api/health",
      "/api/kit-manifest",
      "/api/sample-kit",
      "/api/sample/quote",
      "/api/sample/peg",
      "/api/sample/breakeven",
      "/badge.svg",
      "/report",
      "/guides/base-to-arbitrum-usdc-bridge-fee-comparison",
    ]) {
      const r = await fetch(`${base}${p}`);
      assert.equal(r.status, 200, `GET ${p} failed`);
      const rh = await fetch(`${base}${p}`, { method: "HEAD" });
      assert.equal(rh.status, 200, `HEAD ${p} failed`);
    }

    for (const [ep, method] of [
      ["/api/bridge/quote", "GET"],
      ["/api/bridge/tx", "POST"],
      ["/api/stablecoin/peg", "GET"],
      ["/api/bridge/breakeven", "GET"],
    ]) {
      const r402 = await fetch(`${base}${ep}`, { method });
      assert.equal(r402.status, 402, `${method} ${ep} must return 402`);
      assert.ok(r402.headers.get("payment-required"));
      assert.ok(r402.headers.get("access-control-expose-headers").includes("PAYMENT-REQUIRED"));
    }

    const mcpList = await fetch(`${base}/mcp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }),
    }).then((r) => r.json());
    assert.equal(mcpList.result.tools.length, 8);
    assert.ok(mcpList.result.tools.every((t) => t.annotations?.readOnlyHint === true));

    const mcpCall = await fetch(`${base}/mcp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 2,
        method: "tools/call",
        params: { name: "get_bridge_quote", arguments: { fromChain: "base", toChain: "arbitrum", token: "USDC", amount: "100" } },
      }),
    }).then((r) => r.json());
    const parsed = JSON.parse(mcpCall.result.content[0].text);
    assert.equal(parsed.summary.bestAggregator, "relay");
  } finally {
    srv.close();
  }

  // 7. CLI stdio & sample smoke test
  const cliPath = path.resolve("bin/cli.mjs");
  const cliStdio = spawnSync("node", [cliPath, "--stdio"], {
    input: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }) + "\n",
    encoding: "utf8",
  });
  assert.equal(cliStdio.status, 0);
  assert.equal(JSON.parse(cliStdio.stdout.trim()).result.tools.length, 8);

  const cliSample = spawnSync("node", [cliPath, "--sample"], { encoding: "utf8" });
  assert.equal(cliSample.status, 0);
  assert.equal(JSON.parse(cliSample.stdout).quote.summary.bestAggregator, "relay");

  console.log("ALL BRIDGEPULSE TESTS PASSED (7/7 suites)");
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
