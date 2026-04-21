# stt-mcp

Local MCP server for speech-to-text based on `faster-whisper`.

## Tools

- `transcribe_audio`
  - input: local audio/video file path
  - output: text, language, confidence-ish metadata, optional segments

## Setup

```bash
git clone git@github.com:shatilov/stt-mcp.git
cd stt-mcp
npm install
python3 -m venv .venv
. .venv/bin/activate
pip install --upgrade pip
pip install faster-whisper
npm run build
```

## Codex config

```toml
[mcp_servers.stt]
command = "node"
args = ["/absolute/path/to/stt-mcp/build/index.js"]

[mcp_servers.stt.env]
STT_PYTHON_BIN = "/absolute/path/to/stt-mcp/.venv/bin/python"
STT_MODEL = "tiny"
STT_DEVICE = "cpu"
STT_COMPUTE_TYPE = "int8"
```

Optional environment variables:

- `STT_PYTHON_BIN`
- `STT_SCRIPT_PATH`
- `STT_MODEL`
- `STT_DEVICE`
- `STT_COMPUTE_TYPE`
- `STT_BEAM_SIZE`
- `STT_TIMEOUT_MS`
