# Third-party notices

CreateSpace bundles the following open-source components.

## U²-Net-p model (Background Remover)

- File: `src/tools/background-remover/models/u2netp.onnx` (SHA-256 `309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8`)
- Model: U²-Net (small version "u2netp") by Xuebin Qin et al., "U²-Net: Going Deeper with Nested U-Structure for Salient Object Detection", Pattern Recognition 2020. <https://github.com/xuebinqin/U-2-Net>
- License: Apache License 2.0
- ONNX export as distributed by the rembg project (MIT) <https://github.com/danielgatis/rembg>

## ISNet general-use model (Background Remover, "Best" quality)

- File: `src/tools/background-remover/models/isnet-general-use.q8.onnx` (SHA-256 `1f513a69287e05c689834d7a04d10de21bd9dca43565fd5a0e962383a2d58b21`)
- Model: IS-Net from "Highly Accurate Dichotomous Image Segmentation" (DIS), Xuebin Qin et al., ECCV 2022. <https://github.com/xuebinqin/DIS>
- License: Apache License 2.0
- Source file: `isnet-general-use.onnx` as distributed by the rembg project (MIT), SHA-256 `60920e99c45464f2ba57bee2ad08c919a52bbf852739e96947fbb4358c0d964a`.
- Modification: weights quantized to 8-bit with ONNX Runtime's `quantize_dynamic` (QUInt8) to reduce size from 178 MB to 46 MB.

## ONNX Runtime Web

- Package: `onnxruntime-web` (runs the model in the browser with WebAssembly)
- Copyright (c) Microsoft Corporation. License: MIT. <https://github.com/microsoft/onnxruntime>

## Fonts and icons

- Nunito (via `@fontsource-variable/nunito`): SIL Open Font License 1.1
- Lucide icons (`lucide-react`): ISC License
