// The models TorinAI can suggest for running on this PC, and the little that is needed to judge a graphics card. Like providers.js, this is a place
// where models and companies may be named: the screen shows them only in the key section of Settings. Sizes are those of the official Ollama library,
// parameter counts and licences those of the publishers' own pages, all read on CHECKED. The web addresses are built here and nowhere else.
// q (how capable, 1 to 9) is TorinAI's own ordering, not a measurement. kv is the working memory in GiB for a context of CONTEXT tokens (worked
// out, rounded up). active is the share of the model read for each word (mixture models read only a part).
const CHECKED = '2026-12-23';
const CONTEXT = 16384;
const RUNTIME = Object.freeze({ name: 'Ollama', page: 'https://ollama.com/download/windows' });
const FORMAT = 'GGUF, as packaged by the Ollama library';
const MODELS = Object.freeze([
  { id: 'granite4.1:3b-q4_K_M', name: 'Granite 4.1 3B', by: 'IBM', repo: 'ibm-granite/granite-4.1-3b', params: '3.4 billion', quant: 'Q4_K_M', bytes: 2099519864, kv: 1.3, q: 2, pictures: false,
    strengths: 'Small and quick, follows instructions closely.', good: 'Short questions, rewording, simple summaries.', weak: 'Little general knowledge, weak at hard reasoning. Cannot read pictures.' },
  { id: 'qwen3.5:2b-q4_K_M', name: 'Qwen 3.5 2B', by: 'Qwen (Alibaba)', repo: 'Qwen/Qwen3.5-2B', params: '2.3 billion', quant: 'Q4_K_M', bytes: 1945781181, kv: 0.8, q: 2, pictures: true,
    strengths: 'The lightest choice here, many languages.', good: 'Quick everyday questions on a modest PC.', weak: 'Makes mistakes often. Check anything that matters.' },
  { id: 'qwen3.5:4b-q4_K_M', name: 'Qwen 3.5 4B', by: 'Qwen (Alibaba)', repo: 'Qwen/Qwen3.5-4B', params: '4.7 billion', quant: 'Q4_K_M', bytes: 3324173757, kv: 2.1, q: 4, pictures: true,
    strengths: 'Very quick for how much it can do.', good: 'Everyday chat, drafting, summaries, simple code.', weak: 'Can get facts and long reasoning wrong.' },
  { id: 'qwen3.5:9b-q4_K_M', name: 'Qwen 3.5 9B', by: 'Qwen (Alibaba)', repo: 'Qwen/Qwen3.5-9B', params: '9.7 billion', quant: 'Q4_K_M', bytes: 6550825373, kv: 2.1, q: 5, pictures: true,
    strengths: 'A good all-rounder for a mid-range graphics card.', good: 'Daily help, writing, code, reading pictures.', weak: 'Below the large online services on hard problems.' },
  { id: 'gemma4:e4b-it-q4_K_M', name: 'Gemma 4 E4B', by: 'Google', repo: 'google/gemma-4-E4B-it', params: '8.0 billion', quant: 'Q4_K_M', bytes: 6583656264, kv: 0.6, q: 4, pictures: true,
    strengths: 'Needs little working memory, natural writing.', good: 'Chat, writing, reading pictures.', weak: 'Weaker than bigger models at code and long reasoning.' },
  { id: 'gemma4:12b-it-q4_K_M', name: 'Gemma 4 12B', by: 'Google', repo: 'google/gemma-4-12B-it', params: '12 billion', quant: 'Q4_K_M', bytes: 8021618699, kv: 1.0, q: 6, pictures: true,
    strengths: 'Strong for its size.', good: 'Daily help, writing, explaining, reading pictures.', weak: 'Needs about 10 GB of graphics memory to run at full speed.' },
  { id: 'gpt-oss:20b', name: 'gpt-oss 20B', by: 'OpenAI', repo: 'openai/gpt-oss-20b', params: '21 billion', quant: 'MXFP4', bytes: 13793441427, kv: 0.6, q: 7, pictures: false, active: 0.35,
    strengths: 'Good reasoning and tool use.', good: 'Problem solving, code, planning.', weak: 'Cannot read pictures. Thinks briefly before every answer.' },
  { id: 'gemma4:26b-a4b-it-q4_K_M', name: 'Gemma 4 26B A4B', by: 'Google', repo: 'google/gemma-4-26B-A4B-it', params: '26 billion (about 4 billion used per word)', quant: 'Q4_K_M', bytes: 17987580741, kv: 1.2, q: 8, pictures: true, active: 0.22,
    strengths: 'A large model that reads only part of itself for each word, so it stays usable when it does not all fit on the graphics card.', good: 'Harder questions, longer writing, code.', weak: 'Large download and much memory.' },
  { id: 'qwen3.8:27b-q4_K_M', name: 'Qwen 3.8 27B', by: 'Qwen (Alibaba)', repo: 'Qwen/Qwen3.8-27B', params: '28 billion', quant: 'Q4_K_M', bytes: 17741871917, kv: 4.3, q: 9, pictures: true,
    strengths: 'The most capable model in this list.', good: 'Code, research, long multi-step work.', weak: 'Slow unless the graphics card holds all of it (about 24 GB).' },
]);
const byModel = (id) => MODELS.find((m) => m.id === id) || null;
const pageOf = (m) => 'https://huggingface.co/' + m.repo;
const getOf = (m) => 'https://ollama.com/library/' + m.id;
const pullOf = (m) => 'ollama pull ' + m.id;
// the only addresses the screen can ask to open: it names one of these words, never an address
function linkOf(word) {
  const [kind, id, which] = String(word || '').split('|');
  if (kind !== 'local') return '';
  if (id === 'runtime') return RUNTIME.page;
  if (id === 'windows') return 'https://aka.ms/vs/17/release/vc_redist.x64.exe'; // Microsoft's own fixed address for the Visual C++ runtime
  const m = byModel(id);
  return !m ? '' : which === 'page' ? pageOf(m) : which === 'get' ? getOf(m) : '';
}
// what a graphics card is, from its name: who made it, its family, and how fast its memory is (GB a second, from the makers' figures, roughly)
const SPEEDS = [[/5090/, 1790], [/5080/, 960], [/5070 ?Ti/i, 896], [/5070/, 670], [/5060/, 448], [/4090/, 1010], [/4080/, 720], [/4070 ?Ti/i, 500], [/4070/, 500], [/4060/, 280], [/3090/, 940], [/3080/, 760], [/3070/, 450], [/3060/, 360], [/2080|2070/, 450], [/2060|1660/, 300], [/9070/, 640], [/9060/, 320], [/7900/, 900], [/7800/, 620], [/7700/, 430], [/6[89]\d0/, 512], [/6700/, 384], [/66\d0/, 224], [/Arc.*[AB]7\d0/i, 500], [/Arc.*[AB]5\d0/i, 450]];
const FAMILIES = [[/RTX 50/i, 'Blackwell'], [/RTX 40/i, 'Ada Lovelace'], [/RTX 30/i, 'Ampere'], [/RTX 20|GTX 16/i, 'Turing'], [/GTX 10/i, 'Pascal'], [/RX 9\d{3}/i, 'RDNA 4'], [/RX 7\d{3}/i, 'RDNA 3'], [/RX 6\d{3}/i, 'RDNA 2'], [/Arc/i, 'Intel Xe']];
function cardOf(name) {
  const n = String(name || '');
  const vendor = /nvidia|geforce|quadro|tesla/i.test(n) ? 'NVIDIA' : /radeon|\bamd\b/i.test(n) ? 'AMD' : /intel/i.test(n) ? 'Intel' : 'other';
  const own = vendor === 'NVIDIA' || /\bRX ?\d{3,4}|Radeon Pro|Arc.*[AB]\d{3}/i.test(n);
  const api = !own ? '' : vendor === 'NVIDIA' ? 'CUDA' : vendor === 'AMD' ? 'ROCm or Vulkan' : 'Vulkan';
  return { vendor, own, api, family: (FAMILIES.find(([re]) => re.test(n)) || [0, ''])[1], speed: (SPEEDS.find(([re]) => re.test(n)) || [0, 0])[1] };
}
// what turns speech into words on this PC (speech.js): the free program from its authors' release b5907, and its small English model.
// Fingerprints were compared with the published ones on 2026-12-23.
const SPEECH = Object.freeze({ folder: ['whisper', 'Release'], exe: 'whisper-cli.exe', model: 'ggml-base.en-q5_1.bin', modelSum: '4baf70dd0d7c4247ba2b81fafd9c01005ac77c2f9ef064e00dcf195d0e2fdd2f',
  files: Object.freeze({ 'whisper-cli.exe': '5d6dfed3346283b7deda6059540903c9fcffb438bdb9691dbbef8703215e74ab', 'whisper.dll': '9b97c86cc0980bf630c673916b2ab7a3f8f591bc8ed59361210d21d111b61e79', 'ggml.dll': '854b3c776bf7b5dfe12dc64206a81fece241582d49adff87346b934e1f006361', 'ggml-base.dll': '8d39c07aa87336605b9f635a620dca54717a05ee469a0a8360a98548c13f79f0',
    'ggml-cpu-alderlake.dll': 'ad8f82b0844638d32ae3430164253c2959c6ced3df91dfe537bf4a4659a78192', 'ggml-cpu-cannonlake.dll': 'ee77279108cabd969f343d59e1b276cd4865e253fd9a95ff2964a3ffc8deb1e1', 'ggml-cpu-cascadelake.dll': '5fc36128c3fd4bdd9695a15a6fb107f0ddae8dfdfff5ebeb2c164cb86fab6c44', 'ggml-cpu-haswell.dll': '4f73242546d21ac9d969d7f0b65b59425b6735f200a282217e4bcdb1241b7412',
    'ggml-cpu-icelake.dll': '0c81fb0c1eb667d16704db6769746452204765948e0acccf5a4ac0c24d48de87', 'ggml-cpu-sandybridge.dll': '7359322839c10611644a5f4905ae2bf94727f0d75199f7952c0156bbc07428a4', 'ggml-cpu-skylakex.dll': '1677c24c9dfc47e78af1a23151c39d7275198bc6195c6d3c6b303ab845527d48', 'ggml-cpu-sse42.dll': '12750ca1f363f89aac65897eec07e263f529fd4935d0ee12922663c7904b95e2', 'ggml-cpu-x64.dll': 'c693e520294a5c4c664676d32a5adbd4dd4afc737abd7f722299833d46807ad1', }) });

// the natural voice of a call (say.js): the free engine sherpa-onnx v2.0.4 and the Kokoro v1.0 voices, with two speakers the owner picked: Heart and Puck.
// The archives matched their published fingerprints on 2026-12-23.
const VOICE = Object.freeze({ folder: ['voice'], exe: 'bin/sherpa-onnx-offline-tts.exe', list: 'model/lexicon-us-en.txt',
  files: Object.freeze({ 'bin/sherpa-onnx-offline-tts.exe': '770e67723b4e3c9fa60eeb93966db47d53f81adeef52d2e307925f00148a1b4c', 'bin/onnxruntime.dll': '7f66f939a881baf4f46a2216496798edf4a1429878b646d12674aa62f27d8a25', 'bin/onnxruntime_providers_shared.dll': '551d0e1fe4c227d8542314ba718d52f4379e0c7bfe729a37c59833a884e27b4d',
    'model/model.onnx': 'b40f62b166ac8164b0627ef48a0b358eda0985e272fb03ef5252e7206305da11', 'model/voices.bin': '1c5a5b983d3d50d8586d437a51f3faa2da7919ce76a013c081e65671a3447c29', 'model/tokens.txt': '6ebb6bb288f20f3ae8d004d3c2ca27697da27c037d75e81a60e2a6a663f95425', 'model/lexicon-us-en.txt': '7daaab53a181be9885b853a8582bf1838186317e5dadacbcef9c426d6fa0da14' }),
  // the same engine as a package (sherpa-onnx-win-x64 2.0.4), which comes with TorinAI and stays loaded
  loaded: Object.freeze({ 'sherpa-onnx.node': '8501a425761496a0938d9cb53ee4f012dc69b1dfc4ea26c8fabac1dbf5d785fd', 'sherpa-onnx-c-api.dll': 'a04ecaa783110bb823e712e0b15f9c38382d793e40410ba9350929b6716c07ec', 'onnxruntime.dll': '7f66f939a881baf4f46a2216496798edf4a1429878b646d12674aa62f27d8a25' }),
  open: () => ({ model: { kokoro: { model: 'model/model.onnx', voices: 'model/voices.bin', tokens: 'model/tokens.txt' }, numThreads: 6, provider: 'cpu', debug: false }, maxNumSentences: 1 }),
  speakers: Object.freeze({ heart: 3, puck: 18 }),
  args: (at, speaker) => ['--num-threads=6', '--kokoro-model=' + at('model/model.onnx'), '--kokoro-voices=' + at('model/voices.bin'), '--kokoro-tokens=' + at('model/tokens.txt'), '--kokoro-data-dir=' + at('model/espeak-ng-data'), '--kokoro-lexicon=' + at('model/lexicon-us-en.txt'), '--sid=' + speaker] });

// what "Set up TorinAI" may fetch (setup.js), and nothing else. Sizes and fingerprints are those the publishers list, read on CHECKED.
const SETUP = Object.freeze([
  { for: 'speech', file: 'whisper-bin-x64.zip', bytes: 9168428, sum: 'ecca07b277d943e9b9f4712856a144b857271a6b333104e511e1988e80db582b', url: 'https://github.com/ggml-org/whisper.cpp/releases/download/b5907/whisper-bin-x64.zip', to: 'whisper', unpack: true },
  { for: 'speech', file: 'ggml-base.en-q5_1.bin', bytes: 59721011, sum: SPEECH.modelSum, url: 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.en-q5_1.bin', to: '' },
  { for: 'voice', file: 'engine.tar.bz2', bytes: 33731595, sum: '111d4a471e049b65137bef589837f4fdcab4d4732cc4e4a7f2412f16063d41bc', url: 'https://github.com/k2-fsa/sherpa-onnx/releases/download/v2.0.4/sherpa-onnx-v2.0.4-win-x64-shared-MT-Release.tar.bz2', to: 'voice', unpack: true, strip: true, only: '*/bin/*' },
  { for: 'voice', file: 'voices.tar.bz2', bytes: 349886476, sum: '60703707bc05ccd48d60e1eb723f38b07d6e474795a0b6a588d7220400e0f7a4', url: 'https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/kokoro-multi-lang-v1_0.tar.bz2', to: 'voice/model', unpack: true, strip: true },
]);

// faster writing (fast.js): the same model with the part that guesses the next words, as published by Unsloth. steps says how the file is put together:
// [from, to] is copied from the person's own model, words are fixed bytes, and the download comes last. Read and tried on 2026-12-24.
const FAST = Object.freeze({ id: 'qwen3.5:4b-q4_K_M', from: 'http://127.0.0.1:11434/v1/chat/completions', file: 'fast-model.gguf', exe: 'llama-server.exe', keyName: 'LLAMA_API_KEY', bytes: 2729789088, sum: '35d98f3c1d68ba857a8c1867718b74c5ad04f9a1bb25cb34533976b68108d552',
  places: (env) => ({ program: (env.LOCALAPPDATA || '') + '\\Programs\\Ollama\\lib\\ollama', models: env.OLLAMA_MODELS || (env.USERPROFILE || '') + '\\.ollama\\models' }),
  model: Object.freeze({ sum: 'a9d0a3e1d8c91732a3812becd31f8d4a8ff57414903f226306069f0437e2ac50', bytes: 2648593216 }), eyes: Object.freeze({ sum: 'e56a899b1540860385465756dd308c84417410b94dbc1c380adffd20a921ca60', bytes: 675569120 }),
  extra: Object.freeze({ url: 'https://huggingface.co/unsloth/Qwen3.5-4B-MTP-GGUF/resolve/86835bf9949e4d14d6860f7910b1340ad4f271a9/Qwen3.5-4B-Q4_K_M.gguf', at: 2753780032, bytes: 81195008, sum: 'e2fe19553cd1620dad236f794b11cbeb251b2c41dd2e2bfd34ec394cc2f03bb7' }),
  args: Object.freeze(['--spec-type', 'draft-mtp', '--spec-draft-n-max', '2', '--temp', '1', '--top-k', '20', '--top-p', '0.95', '--presence-penalty', '1.5']),
  steps: Object.freeze(['4747554603000000b9010000000000002900000000000000', [24, 669], '21000000', [673, 1321], [1410, 10942739], '1b000000000000007177656e33352e6e6578746e5f707265646963745f6c61796572730400000001000000', [10942739, 10967864], '1400000000000000626c6b2e33322e6174746e5f6b2e77656967687402000000000a00000000000000040000000000000c00000000f8369d000000001900000000000000626c6b2e33322e6174746e5f6b5f6e6f726d2e7765696768740100000000010000000000000000000000784d9d000000001700000000000000626c6b2e33322e6174746e5f6e6f726d2e77656967687401000000000a00000000000000000000007c4d9d000000001900000000000000626c6b2e33322e6174746e5f6f75747075742e776569676874020000000010000000000000000a0000000000000c00000000a44d9d000000001400000000000000626c6b2e33322e6174746e5f712e77656967687402000000000a00000000000000200000000000000c00000000a4a79d000000001900000000000000626c6b2e33322e6174746e5f715f6e6f726d2e7765696768740100000000010000000000000000000000a45b9e000000001400000000000000626c6b2e33322e6174746e5f762e77656967687402000000000a00000000000000040000000000000e00000000a85b9e000000001600000000000000626c6b2e33322e66666e5f646f776e2e776569676874020000000024000000000000000a0000000000000e00000000787c9e000000001600000000000000626c6b2e33322e66666e5f676174652e77656967687402000000000a00000000000000240000000000000c00000000c8a39f000000001400000000000000626c6b2e33322e66666e5f75702e77656967687402000000000a00000000000000240000000000000c00000000486ea0000000001b00000000000000626c6b2e33322e6e6578746e2e65685f70726f6a2e776569676874020000000014000000000000000a0000000000000800000000c838a1000000001900000000000000626c6b2e33322e6e6578746e2e656e6f726d2e77656967687401000000000a0000000000000000000000480da2000000001900000000000000626c6b2e33322e6e6578746e2e686e6f726d2e77656967687401000000000a0000000000000000000000700da2000000002400000000000000626c6b2e33322e6e6578746e2e7368617265645f686561645f6e6f726d2e77656967687401000000000a0000000000000000000000980da2000000002100000000000000626c6b2e33322e706f73745f617474656e74696f6e5f6e6f726d2e77656967687401000000000a0000000000000000000000c00da200000000000000000000', [10967872, 2648593216]]) });

module.exports = { FAST, SETUP, VOICE, SPEECH, CHECKED, CONTEXT, RUNTIME, FORMAT, MODELS, byModel, pageOf, getOf, pullOf, linkOf, cardOf };
