# BridgePulse x402 · 跨链桥实时比价与稳定币脱锚雷达

[![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-gewenbo01-debug-bridgepulse-x402-f565a555/badge.svg)](https://www.tensorblock.co/mcp/servers/github-gewenbo01-debug-bridgepulse-x402-f565a555)

Zero-API-key cross-chain bridge quote & unsigned calldata aggregator (**Relay**, **deBridge DLN**, **LI.FI**), DefiLlama 477-asset stablecoin depeg stress radar, and gas-adjusted cross-chain yield break-even oracle over Base USDC x402 and Streamable HTTP / stdio MCP.

## Links

- **Live:** [bridgepulse.psyverse.fun](https://bridgepulse.psyverse.fun)
- **GitHub:** [github.com/gewenbo01-debug/bridgepulse-x402](https://github.com/gewenbo01-debug/bridgepulse-x402)
- **MCP Endpoint:** `https://bridgepulse.psyverse.fun/mcp`
- **Glama Connector:** [glama.ai/mcp/connectors/io.github.gewenbo01-debug/bridgepulse-x402](https://glama.ai/mcp/connectors/io.github.gewenbo01-debug/bridgepulse-x402)
- **All-51-Kit Bundle:** [sovereign-ai.psyverse.fun](https://sovereign-ai.psyverse.fun)

## Paid x402 Endpoints (Base USDC)

- `GET/POST /api/bridge/quote` (`$0.002`) — Compare Relay, deBridge DLN, and LI.FI cross-chain quotes, spread bps, fees, and ETA
- `POST /api/bridge/tx` (`$0.004`) — Executable unsigned `approveTx` + `bridgeTx` calldata from the winning aggregator
- `GET/POST /api/stablecoin/peg` (`$0.002`) — Live DefiLlama stablecoin peg deviation bps & 24h/7d supply flows
- `GET/POST /api/bridge/breakeven` (`$0.002`) — Round-trip bridge drag vs incremental APY break-even verdict

## Quick CLI

```bash
npx -y github:gewenbo01-debug/bridgepulse-x402 --quote base arbitrum USDC 100
npx -y github:gewenbo01-debug/bridgepulse-x402 --peg USDT,USDC,USDe
npx -y github:gewenbo01-debug/bridgepulse-x402 --stdio
```

## About

Part of the [Psyverse](https://psyverse.fun) portfolio by [Gewenbo](https://psyverse.fun).
