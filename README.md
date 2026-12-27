# n8n-nodes-manina

English | [简体中文](README.zh-CN.md)

An [n8n](https://n8n.io) community node for the [Manina AI](https://manina.ai) phone-use API. Give it an iPhone or Android screenshot and it tells you where to tap, or what to do next.

| Operation | Endpoint | What you get |
| --- | --- | --- |
| **Locate** | `POST https://llm.manina.ai/v1/locate` | Tap `point`, `box` and `on_screen` for one described control |
| **Locate Many** | `POST https://llm.manina.ai/v1/locate` (`targets`) | The same for up to 64 controls on one screenshot |
| **Act** | `POST https://llm.manina.ai/v1/act` | The next action (`op`: `TAP`, `TYPE`, `SWIPE_UP`, `OPEN`, `DONE`, …) with pixel coordinates |

Each answered call costs $0.0003 ($0.30 per 1,000 calls; Locate Many counts one call per target), errors are free, and the server answers in 100–300 ms. Eligible new accounts get $0.10 of credit. See [Models & pricing](https://manina.ai/docs/models).

The node is also marked usable as a tool, so an n8n AI Agent can call it.

## Installation

Follow the n8n guide to [install community nodes](https://docs.n8n.io/integrations/community-nodes/installation/):

1. In n8n, open **Settings › Community Nodes**.
2. Choose **Install**, enter `n8n-nodes-manina`, accept the risk note and install.

On a self-hosted n8n without the GUI installer:

```sh
cd ~/.n8n/nodes   # create it if it does not exist
npm install n8n-nodes-manina
# then restart n8n
```

## Credentials

1. Create an API key at [manina.ai](https://manina.ai/docs/quickstart). It starts with `hsk_live_` (or `hsk_test_` in the Sandbox); it is the same value other Manina tools read from `MANINA_API_KEY`.
2. In n8n, **Credentials › New › Manina AI API**, paste the key and save. n8n checks it against the free `GET /v1/balance` endpoint.

The node sends it as `Authorization: Bearer <key>`.

## Usage

The screenshot comes from a binary field of the input item (default `data`, for example from **Read/Write Files from Disk** or **HTTP Request**), or from a base64 string. PNG, JPEG and WebP all work.

- **Locate**: `Description` is one control in plain language (`Settings app icon`, `the blue Continue button`). Tap `point` only when `on_screen` is `true`. Option `Min Present` (default `0.5`) sets the presence threshold.
- **Locate Many**: `Targets` holds one control per line.
- **Act**: `Goal` is the task. Leave the options empty for a one-shot step, or pass a numbered `Plan`, the recent `History` and a `Memo` for a multi-step loop. `Want Plan` asks the server to draft the plan.
- **Region** (all operations): `Nearest` (`llm.manina.ai`), `United States` or `Singapore`.

The output item is the API's JSON answer, unchanged. The fields are documented in the [Locate API](https://manina.ai/docs/api-locate) and [Next Action API](https://manina.ai/docs/api-act) references.

Errors (`401 key_invalid`, `402 insufficient_balance`, `503 busy`, …) stop the node with the API's message, or become an `error` field per item when **Continue On Fail** is on. The node does not retry by itself; use n8n's **Retry On Fail** setting if you want retries on `503 busy`. See [Error codes](https://manina.ai/docs/api-errors).

## Minimal workflow

[`examples/locate-workflow.json`](examples/locate-workflow.json) reads `/files/screenshot.png`, then runs Locate (`Settings app icon`) and Act (`Open Wi-Fi settings`) on it. Import it with **Workflows › Import from File**, select your Manina credential in both Manina nodes and change the file path.

```json
{
  "parameters": {
    "operation": "locate",
    "imageSource": "binary",
    "binaryPropertyName": "data",
    "text": "Settings app icon",
    "options": {}
  },
  "name": "Locate Settings",
  "type": "n8n-nodes-manina.manina",
  "typeVersion": 1,
  "credentials": { "maninaApi": { "id": "", "name": "Manina AI API" } }
}
```

A Locate answer looks like:

```json
{
  "id": "loc_2f7c9a1e0b6d4f3a",
  "point": { "x": 1203, "y": 330 },
  "box": [1112, 266, 1294, 394],
  "on_screen": true,
  "present_prob": 0.998,
  "confidence": 0.93,
  "guard": null,
  "image": { "width": 1320, "height": 2868 },
  "latency_ms": 280,
  "model": "manina-locate-1"
}
```

## Development

```sh
npm install
npm run lint
npm test      # builds, then runs offline tests with a mocked HTTP call
npm run dev   # starts a local n8n with this node loaded
```

Releases are published from GitHub Actions with npm Trusted Publishing and provenance: push a tag `vX.Y.Z` that matches `package.json`.

## Links

- [Manina AI docs](https://manina.ai/docs/quickstart) · [llms-full.txt](https://manina.ai/llms-full.txt)
- [ESP32 iPhone Agent](https://github.com/onehumanbeing/esp32-iphone-agent)

## License

[MIT](LICENSE)
