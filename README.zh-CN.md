# n8n-nodes-manina

[English](README.md) | 简体中文

[Manina AI](https://manina.ai) 手机操作 API 的 [n8n](https://n8n.io) 社区节点。给它一张 iPhone 或 Android 截图，它告诉你该点哪里，或者下一步该做什么。

| 操作 | 接口 | 返回 |
| --- | --- | --- |
| **Locate** | `POST https://llm.manina.ai/v1/locate` | 一个控件的点击坐标 `point`、框 `box` 和 `on_screen` |
| **Locate Many** | `POST https://llm.manina.ai/v1/locate`（`targets`） | 同一张截图上最多 64 个控件 |
| **Act** | `POST https://llm.manina.ai/v1/act` | 下一步动作（`op`：`TAP`、`TYPE`、`SWIPE_UP`、`OPEN`、`DONE` 等）和像素坐标 |

每次成功调用 $0.0003（每 1,000 次 $0.30；Locate Many 按目标个数计次），出错不收费，服务端 100–300 ms 返回。符合条件的新账号送 $0.10 额度。详见 [Models & pricing](https://manina.ai/docs/models)。

节点开启了「可作为工具」，n8n 的 AI Agent 可以直接调用。

## 安装

按 n8n 官方文档[安装社区节点](https://docs.n8n.io/integrations/community-nodes/installation/)：

1. 在 n8n 里打开 **Settings › Community Nodes**。
2. 点 **Install**，填 `n8n-nodes-manina`，勾选风险提示后安装。

自托管且不用图形界面安装时：

```sh
cd ~/.n8n/nodes   # 没有就先建
npm install n8n-nodes-manina
# 然后重启 n8n
```

## 凭据

1. 在 [manina.ai](https://manina.ai/docs/quickstart) 创建 API key，以 `hsk_live_` 开头（沙盒是 `hsk_test_`），就是其他 Manina 工具从 `MANINA_API_KEY` 读取的那个值。
2. 在 n8n 里 **Credentials › New › Manina AI API**，粘贴 key 保存。n8n 会用免费的 `GET /v1/balance` 校验。

节点以 `Authorization: Bearer <key>` 发送。

## 用法

截图来自输入项的二进制字段（默认 `data`，比如 **Read/Write Files from Disk** 或 **HTTP Request** 的输出），也可以直接填 base64 字符串。支持 PNG、JPEG、WebP。

- **Locate**：`Description` 用一句话描述一个控件（`Settings app icon`、`蓝色的继续按钮`）。只有 `on_screen` 为 `true` 时才点 `point`。选项 `Min Present`（默认 `0.5`）是出现阈值。
- **Locate Many**：`Targets` 每行一个控件。
- **Act**：`Goal` 是任务。单步调用不用填选项；多步循环就传编号的 `Plan`、最近的 `History` 和 `Memo`。`Want Plan` 让服务端起草计划。
- **Region**（所有操作）：`Nearest`（`llm.manina.ai`）、`United States` 或 `Singapore`。

输出项就是 API 返回的 JSON，原样不改。字段说明见 [Locate API](https://manina.ai/docs/api-locate) 和 [Next Action API](https://manina.ai/docs/api-act)。

出错时（`401 key_invalid`、`402 insufficient_balance`、`503 busy` 等）节点带着 API 的错误信息停下；打开 **Continue On Fail** 则每项输出一个 `error` 字段。节点自己不重试；需要对 `503 busy` 重试就用 n8n 的 **Retry On Fail** 设置。见 [Error codes](https://manina.ai/docs/api-errors)。

## 最小工作流

[`examples/locate-workflow.json`](examples/locate-workflow.json) 读取 `/files/screenshot.png`，分别跑 Locate（`Settings app icon`）和 Act（`Open Wi-Fi settings`）。用 **Workflows › Import from File** 导入，在两个 Manina 节点里选上你的凭据，改掉文件路径即可。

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

Locate 的返回长这样：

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

## 开发

```sh
npm install
npm run lint
npm test      # 先构建，再跑离线测试（HTTP 调用是 mock）
npm run dev   # 启动加载了本节点的本地 n8n
```

发版走 GitHub Actions + npm Trusted Publishing（带 provenance）：推一个与 `package.json` 版本一致的 `vX.Y.Z` tag。

## 链接

- [Manina AI 文档](https://manina.ai/docs/quickstart) · [llms-full.txt](https://manina.ai/llms-full.txt)
- [ESP32 iPhone Agent](https://github.com/onehumanbeing/esp32-iphone-agent)

## 许可证

[MIT](LICENSE)
