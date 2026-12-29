"""Browser-direct, ticket-gated Hugging Face Gradio inference.
Deploy only after free ZeroGPU eligibility and a real model benchmark.
"""
import os
import re
import time
import requests
import gradio as gr
import spaces
import torch
from transformers import AutoModelForCausalLM, AutoTokenizer

API_ORIGIN = os.environ["GAME_API_ORIGIN"].rstrip("/")
CALLBACK_SECRET = os.environ["INFERENCE_CALLBACK_SECRET"]
MODEL_NAME = os.environ["MODEL_NAME"]
MODEL_REVISION = os.environ["MODEL_REVISION"]
if len(CALLBACK_SECRET) < 32 or not re.fullmatch(r"[a-f0-9]{40}", MODEL_REVISION):
    raise RuntimeError("Set deployment secrets and a pinned model commit.")
if not re.fullmatch(r"https://[A-Za-z0-9.-]+(?::\d+)?", API_ORIGIN):
    raise RuntimeError("Set a trusted HTTPS game API origin.")

SYSTEM_PROMPT_VERSION = "html-v1"
SYSTEM_PROMPT = ("Generate one compact original self-contained HTML5 document with inline CSS and JavaScript. "
                 "Follow the challenge and player prompt. No external resources, network requests, "
                 "credentials, forms for collecting personal data, or Markdown. Return only valid HTML, "
                 "including opening and closing html tags.")
tokenizer = AutoTokenizer.from_pretrained(MODEL_NAME, revision=MODEL_REVISION, trust_remote_code=False)
model = AutoModelForCausalLM.from_pretrained(MODEL_NAME, revision=MODEL_REVISION,
                                            torch_dtype=torch.float16, trust_remote_code=False)
model.eval()

def callback(path, payload):
    res = requests.post(API_ORIGIN + "/inference/" + path, json=payload,
                        headers={"Authorization": "Bearer " + CALLBACK_SECRET}, timeout=15)
    if not res.ok:
        raise RuntimeError("Game server could not verify this operation.")
    return res.json()

@spaces.GPU(duration=100)
@torch.inference_mode()
def model_generate(inputs, output_tokens, seconds):
    started = time.monotonic()
    model.to("cuda")
    inputs = {k: v.to("cuda") for k, v in inputs.items()}
    result = model.generate(**inputs, do_sample=False, max_new_tokens=output_tokens,
                            max_time=seconds, pad_token_id=tokenizer.eos_token_id)
    return tokenizer.decode(result[0][inputs["input_ids"].shape[-1]:], skip_special_tokens=True).strip(), int(time.monotonic() - started)

def generate(ticket, prompt):
    # Validate the exact prompt, then atomically acquire its one-shot reservation
    # before requesting GPU time. A public Space request without a ticket cannot run inference.
    if not isinstance(ticket, str) or len(ticket) > 1024 or not isinstance(prompt, str) or len(prompt) > 1500:
        raise gr.Error("Invalid attempt.")
    try:
        challenge = callback("start", {"ticket": ticket, "prompt": prompt})
    except Exception:
        raise gr.Error("Attempt could not be verified.") from None
    started = time.monotonic()
    try:
        cfg = challenge["model_configs"]
        if (cfg["model_name"] != MODEL_NAME or cfg["model_revision"] != MODEL_REVISION
            or cfg["system_prompt_version"] != SYSTEM_PROMPT_VERSION):
            raise ValueError("Unconfigured daily model.")
        if not (1 <= cfg["max_output_tokens"] <= 4000 and 1 <= cfg["max_generation_seconds"] <= 80
                and 1 <= cfg["max_html_bytes"] <= 32768 and len(prompt) <= cfg["max_input_characters"]):
            raise ValueError("Invalid daily limits.")
        messages = [{"role": "system", "content": SYSTEM_PROMPT},
                    {"role": "user", "content": "Challenge: " + challenge["title"] + "\n" + challenge["description"] + "\nPlayer prompt: " + prompt}]
        inputs = tokenizer.apply_chat_template(messages, tokenize=True, add_generation_prompt=True,
                                                return_tensors="pt", return_dict=True)
        if inputs["input_ids"].shape[-1] > 1024:
            raise ValueError("Tokenized prompt is too long.")
        html, duration = model_generate(inputs, cfg["max_output_tokens"], cfg["max_generation_seconds"])
        if len(html.encode("utf-8")) > cfg["max_html_bytes"] or duration > cfg["max_generation_seconds"]:
            raise ValueError("Result exceeds daily constraints.")
    except Exception:
        try:
            callback("finish", {"ticket": ticket, "success": False, "duration": min(900, int(time.monotonic()-started))})
        except Exception:
            pass
        raise gr.Error("Generation failed; check your attempt status.") from None
    # Do not return raw HTML to the client. The trusted Worker verifies the
    # bytes, persists them immutably, and updates the attempt transactionally.
    try:
        result = callback("finish", {"ticket": ticket, "success": True, "duration": duration, "html": html})
    except Exception:
        raise gr.Error("Result could not be verified. Check your attempt status.") from None
    return result["status"]

with gr.Blocks() as demo:
    gr.Markdown("One Shot Prompt inference endpoint. A valid game attempt ticket is required.")
    ticket = gr.Textbox(visible=False)
    prompt = gr.Textbox(visible=False)
    result = gr.Textbox(visible=False)
    button = gr.Button("Generate", visible=False)
    button.click(generate, [ticket, prompt], result, api_name="generate", concurrency_limit=2)
demo.queue().launch()
