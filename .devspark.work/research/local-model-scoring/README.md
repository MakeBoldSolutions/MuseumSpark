# Can a local model score museums?

What we learned on 2026-12-31. The next step is [ps-012](../../roadmap/specs/ps-012-local-model-scores.md).

**So far: no.** A model of 4 billion parameters is fast enough and not good enough. A larger one has not been tested.

## Why look at this

212 of the 270 art museums without a priority score have a description that a model can read. A model on our own server costs nothing for
each museum and sends nothing to another company. The site is static, so there is no web server work to move: this is only about scores.

## How good is the AI that we have?

These scores were compared for museums that both the owner and the current AI scored.

| Score | Museums | Same | Within 1 step |
|---|---|---|---|
| Impressionist | 84 | 29% | 87% |
| Modern and contemporary | 87 | 36% | 82% |
| Historical context | 128 | 39% | 87% |
| Exhibitions | 58 | 28% | 64% |

There are only 8 museums to compare for historical art, reputation and collection.

## The test

120 random art museums that the owner scored (seed 7). The model gets the name, the place, the type and our description, with the same
definitions as a user. It never sees the owner's scores. These pass marks were set before the first result:

- **A. Suggest scores.** On at least 5 of the 7 scores, the model is closer to the owner than always giving the most usual value, and within
  1 step at least as often as the current AI.
- **B. Flag problems.** A score of the owner is made wrong by 3 steps, and the model flags a score that is 3 or more steps from its own.
  It catches at least 70%, with a false alarm in at most 10% of museums.

## Result: Qwen3.5-4B, Q4_K_M, without thinking

| | Needed | Result |
|---|---|---|
| A. Scores that pass | 5 of 7 | 4 of 7: failed |
| B. Wrong scores caught | 70% | 51%: failed |
| B. False alarms | At most 10% | 9% |

| Score | Average distance from the owner | Always the usual value | Pass |
|---|---|---|---|
| Impressionist | 0.46 | 0.55 | No: within 1 step less often than the current AI |
| Modern and contemporary | 1.04 | 1.23 | No: the same reason |
| Historical art | 0.72 | 1.15 | Yes |
| Historical context | 0.67 | 0.91 | Yes |
| Exhibitions | 0.68 | 0.59 | No: the usual value is closer |
| Reputation | 0.78 | 1.01 | Yes |
| Collection | 0.85 | 0.93 | Yes |

- It plays safe: 80 of 120 museums got a 2 for modern art. So it misses what makes a museum special.
- A flag at 2 steps catches 86%, with a false alarm in 75% of museums. That is no use.
- Three of the four passes are weak: only 4 of these museums have the current AI's score for historical art, reputation and collection.
- For B, every score of a museum was made wrong in turn, not one for each museum. That gave 743 cases.
- One model and one set of instructions. Known paintings and Wikipedia were not used, and could help.
- Speed: 4 seconds for each museum with 10 threads of a recent desktop processor.

## What the home server can run

- About 30 GB of memory is available. The processor is about 14 years old, with 4 cores and without AVX2. llama.cpp supports it.
- Slow is fine: the work can run at night. No speed was measured there. The guess for 212 museums is a few hours.
- Next candidate: Gemma 4 26B A4B (`google/gemma-4-26B-A4B-it-qat-q4_0-gguf`, 14.4 GB, Apache 2.0). It knows more than a small model and uses
  about 4 billion parameters at a time, so it should not be much slower.
- The refresh container cannot do this. It has 1 GB of memory and a limit of 30 minutes, and it can publish to `main`.

## Running the test on the server

In Portainer: Stacks, Add stack, `llm-test`, Web editor. Put the server's address on the home network in place of `SERVER_ADDRESS`. This
stack has not been tried yet.

```yaml
services:
  llm:
    image: ghcr.io/ggml-org/llama.cpp:server
    command: >
      --hf-repo google/gemma-4-26B-A4B-it-qat-q4_0-gguf
      --hf-file gemma-4-26B_q4_0-it.gguf
      --no-mmproj --no-webui -c 8192 -np 1 -t 4
    environment:
      LLAMA_CACHE: /models
    volumes:
      - models:/models
    ports:
      - "SERVER_ADDRESS:8099:8080"
    mem_limit: 20g
    cpus: 4.0
    security_opt:
      - no-new-privileges:true
volumes:
  models:
```

When its log says that it is listening, run this from the root of the repository. Start with 4 museums to see the speed.

```bash
python .devspark.work/research/local-model-scoring/exam.py 4 try.json http://SERVER_ADDRESS:8099
python .devspark.work/research/local-model-scoring/exam.py 120 gemma.json http://SERVER_ADDRESS:8099
python .devspark.work/research/local-model-scoring/mark.py gemma.json
```

The model has no password, so never open the port to the internet. Afterwards, delete the stack and its `models` volume.
