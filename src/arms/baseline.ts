import { appendFileSync } from 'node:fs';
import { query } from '@anthropic-ai/claude-agent-sdk';
import { buildEvidenceBundle, parseDiagnosis, ACTION_DOCS, OUTPUT_CONTRACT } from './shared.js';
import { applyAction, type Action } from '../eval/actions.js';
import type { ArmContext, ArmResult } from '../eval/run.js';

/**
 * BASELINE: one direct prompt with all the evidence pasted in, no tools, no
 * iteration — the "paste it all into an AI chat" workflow a capable admin uses
 * today. Same model, same evidence, same action vocabulary, same scorer as the
 * agent arm.
 */
export const baselineArm = async (ctx: ArmContext): Promise<ArmResult> => {
  const prompt = [
    'You are an expert email-deliverability consultant. A customer has sent you their complaint and every piece of evidence they could export. Diagnose the root cause(s) and propose fixes in one shot.',
    buildEvidenceBundle(ctx.evidenceDir),
    ACTION_DOCS,
    OUTPUT_CONTRACT,
    'Respond with the JSON object only.',
  ].join('\n\n');

  let finalText = '';
  let costUsd: number | undefined;
  let inputTokens: number | undefined;
  let outputTokens: number | undefined;

  for await (const message of query({
    prompt,
    options: {
      model: ctx.model,
      maxTurns: 1,
      cwd: ctx.workDir,
      allowedTools: [],
      disallowedTools: ['*'],
      systemPrompt: 'You are an expert email-deliverability consultant.',
      settingSources: [],
      permissionMode: 'bypassPermissions',
    },
  })) {
    appendFileSync(ctx.trajectoryPath, JSON.stringify(message) + '\n');
    if (message.type === 'assistant') {
      for (const block of message.message.content ?? []) {
        if (block.type === 'text') finalText += block.text;
      }
    }
    if (message.type === 'result') {
      costUsd = (message as { total_cost_usd?: number }).total_cost_usd;
      const usage = (message as { usage?: { input_tokens?: number; output_tokens?: number } }).usage;
      inputTokens = usage?.input_tokens;
      outputTokens = usage?.output_tokens;
    }
  }

  const diagnosis = parseDiagnosis(finalText);
  let mutations = 0;
  const actionLog: { detail: string; ok: boolean }[] = [];
  for (const act of diagnosis.actions) {
    try {
      const res = applyAction(ctx.stateDir, act as Action);
      if (res.mutating) mutations++;
      actionLog.push({ ok: res.ok, detail: res.detail });
    } catch (err) {
      actionLog.push({ ok: false, detail: `${JSON.stringify(act)}: ${(err as Error).message}` });
    }
  }
  appendFileSync(ctx.trajectoryPath, JSON.stringify({ type: 'applied_actions', actionLog }) + '\n');

  return {
    codes: diagnosis.defects,
    mutations,
    summary: diagnosis.summary,
    actionLog,
    costUsd,
    inputTokens,
    outputTokens,
    turns: 1,
  };
};
