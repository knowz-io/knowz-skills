# Local AI

Run chat, embeddings, vision and speech on the person's own hardware. No text leaves their network when every endpoint is local.

## Let setup do it

The setup page has a **Local AI Assistant** (**On this computer** in a CLI newer than 0.5.36). It finds servers running on the computer, suggests models for the memory it has, can download a short list of Ollama models, and fills in the endpoint:

```sh
knowz setup                  # or: knowz runtime configure, for an existing install
```

Check its choice. It can suggest a coding or audio model for chat when one is loaded. Test chat and embeddings on the page before saving. The first test may time out while a large model loads, so wait and test once more.

## Servers it looks for

| Server | Port | Endpoint to use in Knowz |
|--------|------|--------------------------|
| Ollama | 11434 | `http://host.docker.internal:11434/v1` |
| LM Studio | 1234 | `http://host.docker.internal:1234/v1` |
| oMLX or vLLM | 8000 | `http://host.docker.internal:8000/v1` |
| llama.cpp | 8080 | `http://host.docker.internal:8080/v1` |
| Sushi (MLX) | 12345 | `http://host.docker.internal:12345/v1` |
| Reranker | 8081 | `http://host.docker.internal:8081/v1/rerank` |

Any other server works if it offers `/v1/chat/completions` and `/v1/embeddings`.

## Models by memory

These are the setup page's own suggestions in CLI 0.5.35. Newer models may do better, and any OpenAI-compatible model can be used.

| Machine | Chat | Embedding | Size |
|---------|------|-----------|------|
| Apple silicon, 96 GB or more | `qwen3.8-27b-mlx-8bit` in LM Studio, also handles images | `Qwen/Qwen3-Embedding-4B` | 1536 |
| Apple silicon, 48 to 95 GB | `qwen3:32b` | `qwen3-embedding:4b` | 1536 |
| Apple silicon, 32 to 47 GB | `qwen3:14b` | `qwen3-embedding:4b` | 1536 |
| Apple silicon, 24 to 31 GB | `qwen3:14b` | `qwen3-embedding:0.6b` | 1024 |
| Apple silicon, 16 to 23 GB | `qwen3:8b` | `qwen3-embedding:0.6b` | 1024 |
| Other, 48 GB or more | `qwen3:14b` | `qwen3-embedding:4b` | 1536 |
| Other, 32 to 47 GB | `qwen3:8b` | `qwen3-embedding:4b` | 1536 |
| Other, 16 to 31 GB | `qwen3:8b` | `qwen3-embedding:0.6b` | 1024 |
| Under 16 GB | `qwen3:4b`, or a hosted provider | `qwen3-embedding:0.6b` | 1024 |

- Docker needs its own memory as well: 8 GB for Portable. On a Mac keep loaded model weights below about 75 to 80 percent of memory after that.
- On a PC the graphics card's memory decides speed. A model that does not fit runs partly on the processor and is slow.
- Unload idle models after a few minutes so chat, embedding and speech models do not compete.

## Connect

From inside a container `127.0.0.1` is the container, not the computer. Use `host.docker.internal`. The model server may also need to accept connections from Docker: some listen only on `127.0.0.1` until told otherwise. Do not open that port to the internet, because these servers usually have no sign-in.

Example with Ollama:

```sh
ollama pull qwen3:8b
ollama pull qwen3-embedding:0.6b
curl -s http://127.0.0.1:11434/v1/models

knowz up --ai openai-compatible \
  --openai-endpoint http://host.docker.internal:11434/v1 \
  --openai-chat-model qwen3:8b \
  --openai-embedding-model qwen3-embedding:0.6b \
  --embedding-dimensions 1024
```

This works for both editions: add `--edition portable` for Portable. The shortcuts `--ai ollama`, `--ai lmstudio` and `--ai vllm` fill in the address. For Self-Hosted they need a CLI newer than 0.5.36. With an older one use `openai-compatible`.

## Embedding size is fixed

The size (dimensions) is set when the database is created. Choose it before adding content.

| Model | Size |
|-------|------|
| `nomic-embed-text` | 768 |
| `mxbai-embed-large`, `bge-large`, `bge-m3`, `qwen3-embedding:0.6b` | 1024 |
| `all-minilm`, `bge-small` | 384 |
| `qwen3-embedding:4b`, `qwen3-embedding:8b` | 1536, with "send dimensions" turned on in setup |

Changing the model later, even to one of the same size, means processing all content again. Old and new vectors do not mix. A new endpoint counts as a new model.

- **Portable, same provider type:** `knowz runtime configure --reembed`. It takes a backup first, so `KNOWZ_BACKUP_PASSPHRASE` must be set for that command. Search is weaker until it finishes, and a hosted provider charges for the whole library.
- **Portable, another provider type, and Self-Hosted:** not possible on an install that holds content. Install under a new name with the new model, move the content with `knowz export` and `knowz import`, check it, and only then retire the old one.

## Images, scanned files and speech

Portable sends these to separate models:

| Task | Setting | Needs |
|------|---------|-------|
| Images | `OPENAICOMPAT__VISION__MODEL` | A vision model, for example `qwen2.5vl:7b` |
| Scanned pages | `OPENAICOMPAT__DOCINTEL__MODEL` | A vision model |
| Speech | `OPENAICOMPAT__TRANSCRIPTION__MODEL`, `OPENAICOMPAT__TRANSCRIPTION__ENDPOINT` | A server with `/v1/audio/transcriptions`. Many chat servers do not have it |

Check that the speech model is really set after setup. With a provider and no model, audio fails. Office files and text PDFs are converted on the machine without any model.

## Test it for real

A model test proves only that the endpoint answered once. Then:

1. Add a note with an unusual fact and ask about it. The answer should cite the note.
2. Upload a photo, a scanned PDF and a voice memo, one at a time (Portable).
3. If one fails, read `knowz runtime logs --tail 100` and the model server's own log. "Not enough memory" there often shows up in Knowz as an empty result.

To run without internet, set up and link while online. A linked Portable install must reach the Knowz licensing service from time to time to keep its plan. Self-Hosted never needs to.
