#!/usr/bin/env bash
# Free run of long-conversation.ts under the ISR guard in simulated mode. <database> <exchanges to reach> <absolute out.json>
set -e; cd "$(dirname "$0")/../.."
tmp="${3%.json}.spend.json"; rm -f "$tmp"
exec env -i PATH="$PATH" SYSTEMROOT="$SYSTEMROOT" TEMP="$TEMP" TMP="$TMP" USERPROFILE="$USERPROFILE" NODE_ENV=development TS_NODE_TRANSPILE_ONLY=true MODEL_PROVIDER=openai OPENAI_QUALIFICATION_MODE=SYNTHETIC_ONLY READING_EMBEDDINGS=openai READING_MEANING_DOOR=open \
  OPENAI_API_KEY=sk-simulated CTKL_SIMULATED=1 CTKL_SIMULATED_LATENCY=none CTKL_SPEND_STATE="$tmp" CTKL_RUN_LABEL=r3-wp4b-free CTKL_DISPOSABLE_DB="127.0.0.1:${R3_PORT:-55840}" R3_DB="$1" R3_TO="$2" R3_OUT="$3" \
  node $R3_NODE --require ./scripts/intel-semantic-review-01/isr-guard.cjs --require ./scripts/ctkl-01/simulated-openai.cjs node_modules/ts-node/dist/bin.js --project apps/api/tsconfig.json scripts/r3/long-conversation.ts
