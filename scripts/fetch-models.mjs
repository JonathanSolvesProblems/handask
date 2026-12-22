// Downloads the small open matching model (Xenova/gte-small, MIT, 34 MB) into models/ so the server never fetches it at run time.
import fs from 'node:fs'; import path from 'node:path';
const id = 'Xenova/gte-small', rev = 'main', dir = path.join('models', id);
for (const f of ['config.json', 'tokenizer.json', 'tokenizer_config.json', 'onnx/model_quantized.onnx']) {
  const out = path.join(dir, f); if (fs.existsSync(out) && fs.statSync(out).size > 0) continue;
  const r = await fetch(`https://huggingface.co/${id}/resolve/${rev}/${f}`); if (!r.ok) throw new Error(`${f}: ${r.status}`);
  fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out + '.part', Buffer.from(await r.arrayBuffer())); fs.renameSync(out + '.part', out); console.log(f, fs.statSync(out).size);
}
