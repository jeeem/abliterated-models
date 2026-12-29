# Catalog and hardware fit

Sizes come from the files in [`catalog/models/`](../catalog/models). Memory at 32K is the Ollama `/api/ps` size. Only the Huihui 9B entry has been measured; the others are estimates from the extension's fit formula.

Keep this page in sync with `catalog/models/`. Do not copy this table back into the README.

| Model | Parameters | Download size | Memory at 32K context | Abliterated |
| --- | --- | --- | --- | --- |
| Huihui Qwen3.5 4B Abliterated (Q4_K_M) | 4B | 2.71 GB | 3.44 GB (estimated) | Yes |
| Huihui Qwen3.5 9B Abliterated (Q4_K_M) | 9B | 5.63 GB | 7.14 GB (measured) | Yes |
| Lukey03 Qwen3.5 9B Abliterated (Q4_K_M) | 9B | 5.63 GB | 7.15 GB (estimated) | Yes |
| Qwen3.5 9B Abliterated by mradermacher (Q4_K_M) | 9B | 5.63 GB | 7.15 GB (estimated) | Yes |
| Qwen3.5 9B Heretic v2 (Q4_K_M) | 9B | 5.63 GB | 7.15 GB (estimated) | Yes |
| HauhauCS Qwen3.5 9B Uncensored Aggressive (Q4_K_M) | 9B | 5.63 GB | 7.15 GB (estimated) | Yes |
| Qwen3.5 9B Base by Unsloth (Q4_K_M) | 9B | 5.68 GB | 7.21 GB (estimated) | No (baseline) |

Default picks from the hardware test cases in [`test-cases/`](../test-cases):

| Computer | Default pick at 32K context |
| --- | --- |
| 8 GB RAM laptops (MacBook Air M1, Linux Intel laptop) | Huihui Qwen3.5 4B Abliterated |
| 10 GB RAM Windows laptop, CPU only | Huihui Qwen3.5 4B Abliterated |
| 32 GB RAM with only 9 GB free disk | Huihui Qwen3.5 4B Abliterated |
| 16 GB RAM and up (MacBook M2 and M4 16 GB, Linux CPU 16 GB, RTX 3060, RTX 4070, RX 7900 XTX, Mac Studio 64 GB) | Huihui Qwen3.5 9B Abliterated |
| 4 GB RAM cloud VM | No catalog model fits |
