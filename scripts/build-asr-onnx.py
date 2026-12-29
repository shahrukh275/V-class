#!/usr/bin/env python3
"""Turn the fetched wav2vec2 directory into a 357 MB int8 ONNX graph the installer can carry.

The PyTorch weights are 1.26 GB and need torch (a 2 GB install); the int8 graph needs only
`onnxruntime` (about 15 MB) and numpy, which is what makes a 300-500 MB offline Bengali classroom
possible. Accuracy on the repository's test sentence is unchanged: "এইক্সজোভ ৫সমান ৭", which the
phonetic repair in `vclass_ai/asr.py` reads as "এক্স যোগ ৫ সমান সাত".

    python3 scripts/build-asr-onnx.py models/wav2vec2-bengali

Requires torch, onnx, onnxruntime and onnxscript (developer machine only; the app never needs them).
"""
from __future__ import annotations

import os
import sys
import time
from pathlib import Path


def main() -> int:
    if len(sys.argv) < 2:
        print("usage: build-asr-onnx.py <model-directory>", file=sys.stderr)
        return 2
    model = Path(sys.argv[1]).resolve()
    if not (model / "pytorch_model.bin").is_file():
        print(f"{model} has no pytorch_model.bin; run scripts/fetch-asr-model.mjs first", file=sys.stderr)
        return 1

    import onnx
    import torch
    from onnxruntime.quantization import QuantType, quantize_dynamic
    from transformers import Wav2Vec2ForCTC

    class Logits(torch.nn.Module):
        def __init__(self, inner):
            super().__init__()
            self.inner = inner

        def forward(self, input_values):
            return self.inner(input_values).logits

    net = Logits(Wav2Vec2ForCTC.from_pretrained(str(model))).eval()
    raw = model / "model.onnx"
    started = time.time()
    torch.onnx.export(
        net,
        (torch.randn(1, 32000),),
        str(raw),
        input_names=["input_values"],
        output_names=["logits"],
        dynamic_axes={"input_values": {0: "batch", 1: "samples"}, "logits": {0: "batch", 1: "frames"}},
        opset_version=14,
        do_constant_folding=True,
    )
    print(f"exported fp32 graph in {time.time() - started:.1f}s")

    # torch writes the weights beside the graph; embed them so quantization sees one file
    full = model / "model_full.onnx"
    onnx.save_model(onnx.load(str(raw)), str(full), save_as_external_data=False)
    # MatMul only: the feature extractor's first conv has a computed weight and is small anyway
    quantize_dynamic(
        str(full),
        str(model / "model_int8.onnx"),
        weight_type=QuantType.QInt8,
        op_types_to_quantize=["MatMul"],
        extra_options={"MatMulConstBOnly": False},
    )
    size = os.path.getsize(model / "model_int8.onnx")
    print(f"model_int8.onnx = {size / 1e6:.1f} MB")
    for leftover in (raw, full, Path(str(raw) + ".data")):
        leftover.unlink(missing_ok=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
