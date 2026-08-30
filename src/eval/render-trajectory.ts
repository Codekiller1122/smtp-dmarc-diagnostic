/**
 * Renders a trajectory.jsonl into a single self-contained HTML file a judge can
 * click through: every assistant thought, tool call, tool result, and the final
 * cost line. No external assets.
 *
 *   pnpm render-trajectory runs/agent-v1/c01-selector-typo/t1/trajectory.jsonl
 */
import { readFileSync, writeFileSync } from 'node:fs';

const path = process.argv[2];
if (!path) {
  console.error('usage: pnpm render-trajectory <trajectory.jsonl> [out.html]');
  process.exit(1);
}
const outPath = process.argv[3] ?? path.replace(/\.jsonl$/, '.html');

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const pretty = (v: unknown) => {
  if (typeof v === 'string') {
    try {
      return JSON.stringify(JSON.parse(v), null, 2);
    } catch {
      return v;
    }
  }
  return JSON.stringify(v, null, 2);
};

const sections: string[] = [];
let title = 'Agent trajectory';

for (const line of readFileSync(path, 'utf8').split('\n')) {
  if (!line.trim()) continue;
  let msg: any;
  try {
    msg = JSON.parse(line);
  } catch {
    continue;
  }

  if (msg.type === 'system' && msg.subtype === 'init') {
    title = `Trajectory — ${msg.model}`;
    sections.push(
      `<div class="card sys"><h3>session start</h3><p>model <code>${esc(msg.model ?? '')}</code> · permissionMode <code>${esc(msg.permissionMode ?? '')}</code> · tools: ${(msg.tools ?? [])
        .map((t: string) => `<code>${esc(t)}</code>`)
        .join(' ')}</p></div>`
    );
  } else if (msg.type === 'assistant') {
    for (const block of msg.message?.content ?? []) {
      if (block.type === 'text' && block.text?.trim()) {
        sections.push(`<div class="card think"><h3>assistant</h3><pre>${esc(block.text)}</pre></div>`);
      } else if (block.type === 'tool_use') {
        sections.push(
          `<div class="card call"><h3>→ ${esc(block.name)}</h3><pre>${esc(pretty(block.input))}</pre></div>`
        );
      }
    }
  } else if (msg.type === 'user') {
    const content = msg.message?.content;
    if (Array.isArray(content)) {
      for (const block of content) {
        if (block.type === 'tool_result') {
          const text = Array.isArray(block.content)
            ? block.content.map((c: any) => (c.type === 'text' ? c.text : '')).join('\n')
            : String(block.content ?? '');
          sections.push(
            `<div class="card result"><details${text.length < 600 ? ' open' : ''}><summary>← tool result${
              block.is_error ? ' (ERROR)' : ''
            }</summary><pre>${esc(pretty(text))}</pre></details></div>`
          );
        }
      }
    }
  } else if (msg.type === 'result') {
    sections.push(
      `<div class="card sys"><h3>session end</h3><p>turns: ${msg.num_turns ?? '?'} · cost: $${(
        msg.total_cost_usd ?? 0
      ).toFixed(4)} · input tokens: ${msg.usage?.input_tokens ?? '?'} · output tokens: ${
        msg.usage?.output_tokens ?? '?'
      } · duration: ${((msg.duration_ms ?? 0) / 1000).toFixed(0)}s</p></div>`
    );
  } else if (msg.type === 'applied_actions') {
    sections.push(
      `<div class="card call"><h3>applied actions (baseline)</h3><pre>${esc(pretty(msg.actionLog))}</pre></div>`
    );
  }
}

const html = `<!doctype html><meta charset="utf-8"><title>${esc(title)}</title>
<style>
body{font:14px/1.5 ui-monospace,Consolas,monospace;background:#111;color:#ddd;max-width:960px;margin:2rem auto;padding:0 1rem}
.card{border:1px solid #333;border-radius:8px;margin:.6rem 0;padding:.6rem .9rem;overflow-x:auto}
.card h3{margin:.1rem 0 .4rem;font-size:13px;letter-spacing:.04em;text-transform:uppercase;color:#888}
.think{border-left:4px solid #7aa2f7}.call{border-left:4px solid #e0af68}.result{border-left:4px solid #9ece6a}.sys{border-left:4px solid #555;color:#aaa}
pre{white-space:pre-wrap;word-break:break-word;margin:0;font-size:13px}
summary{cursor:pointer;color:#9ece6a;font-size:13px;text-transform:uppercase;letter-spacing:.04em}
code{background:#222;padding:0 4px;border-radius:4px}
h1{font-size:18px}
</style>
<h1>${esc(title)}</h1>
<p style="color:#888">${esc(path)}</p>
${sections.join('\n')}`;

writeFileSync(outPath, html);
console.log(`rendered ${sections.length} events -> ${outPath}`);
