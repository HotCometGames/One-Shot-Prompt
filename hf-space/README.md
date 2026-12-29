---
title: One Shot Prompt inference
sdk: gradio
app_file: app.py
---
Development adapter only — no Space created or deployed. Copy these files to
an eligible free ZeroGPU Space after approval. Confirm anonymous browser Gradio
API access and benchmark GPU/queue duration. Never include callback secret in
this repo or the browser. Configure Space secrets GAME_API_ORIGIN,
INFERENCE_CALLBACK_SECRET, MODEL_NAME, MODEL_REVISION (exact model commit).
Worker must use that Space’s exact HTTPS origin and matching callback secret.
Do not enable usage-based paid compute; keep GENERATION_ENABLED unset until
the real model succeeds, storage is configured, and the user approves launch.
