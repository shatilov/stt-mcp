#!/usr/bin/env node

import { access } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

const execFileAsync = promisify(execFile);
const currentFilePath = fileURLToPath(import.meta.url);
const currentDirectory = path.dirname(currentFilePath);
const repositoryRoot = path.resolve(currentDirectory, "..");
const defaultPythonBin = path.join(repositoryRoot, ".venv", "bin", "python");
const defaultScriptPath = path.join(repositoryRoot, "scripts", "transcribe.py");

const defaultModel = process.env.STT_MODEL ?? "tiny";
const defaultDevice = process.env.STT_DEVICE ?? "cpu";
const defaultComputeType = process.env.STT_COMPUTE_TYPE ?? "int8";
const defaultBeamSize = Number(process.env.STT_BEAM_SIZE ?? "5");
const defaultTimeoutMs = Number(process.env.STT_TIMEOUT_MS ?? "600000");

const server = new McpServer({
  name: "stt",
  version: "1.0.0",
});

server.registerTool(
  "transcribe_audio",
  {
    description:
      "Transcribe a local audio or video file into text using faster-whisper. Returns structured JSON with text, language, and optional segments.",
    inputSchema: {
      file_path: z.string().describe("Absolute local path to an audio or video file."),
      language: z.string().optional().describe("Optional language hint such as 'ru' or 'en'."),
      task: z
        .enum(["transcribe", "translate"])
        .optional()
        .describe("Transcribe in the source language or translate to English."),
      initial_prompt: z
        .string()
        .optional()
        .describe("Optional initial prompt to bias transcription."),
      model: z
        .string()
        .optional()
        .describe(`Optional faster-whisper model size. Defaults to ${defaultModel}.`),
      beam_size: z
        .number()
        .int()
        .positive()
        .optional()
        .describe(`Optional beam size. Defaults to ${defaultBeamSize}.`),
      include_segments: z
        .boolean()
        .optional()
        .describe("When false, omit per-segment timing details from the response."),
    },
  },
  async ({ file_path, language, task, initial_prompt, model, beam_size, include_segments }) => {
    const pythonBin = process.env.STT_PYTHON_BIN ?? defaultPythonBin;
    const scriptPath = process.env.STT_SCRIPT_PATH ?? defaultScriptPath;

    try {
      await access(file_path);
    } catch {
      return textResponse(`Error: file not found: ${file_path}`);
    }

    try {
      await access(pythonBin);
    } catch {
      return textResponse(
        `Error: Python runtime not found at ${pythonBin}. Create .venv and install faster-whisper first.`
      );
    }

    try {
      await access(scriptPath);
    } catch {
      return textResponse(`Error: transcription script not found at ${scriptPath}.`);
    }

    const args = [
      scriptPath,
      "--file-path",
      file_path,
      "--model",
      model ?? defaultModel,
      "--device",
      defaultDevice,
      "--compute-type",
      defaultComputeType,
      "--beam-size",
      String(beam_size ?? defaultBeamSize),
    ];

    if (language) {
      args.push("--language", language);
    }
    if (task) {
      args.push("--task", task);
    }
    if (initial_prompt) {
      args.push("--initial-prompt", initial_prompt);
    }

    try {
      const { stdout } = await execFileAsync(pythonBin, args, {
        cwd: repositoryRoot,
        timeout: defaultTimeoutMs,
        maxBuffer: 10 * 1024 * 1024,
      });

      const parsed = JSON.parse(stdout) as Record<string, unknown>;
      if (include_segments === false) {
        delete parsed.segments;
      }

      return textResponse(JSON.stringify(parsed, null, 2));
    } catch (error) {
      const normalizedError = error as {
        stdout?: string;
        stderr?: string;
        message?: string;
      };
      const stderr = normalizedError.stderr?.trim();
      if (stderr) {
        return textResponse(`Error transcribing audio: ${stderr}`);
      }
      return textResponse(
        `Error transcribing audio: ${normalizedError.message ?? String(error)}`
      );
    }
  }
);

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("[mcp] stt server running on stdio");
}

function textResponse(text: string) {
  return {
    content: [{ type: "text" as const, text }],
  };
}

main().catch((error) => {
  console.error("Fatal error:", error);
  process.exit(1);
});
