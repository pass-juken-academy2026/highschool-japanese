'use strict';
const fs = require('node:fs');
const practice = fs.readFileSync('practice.html', 'utf8');
const index = fs.readFileSync('index.html', 'utf8');
const errors = [];

function extractArray(source, marker) {
  const at = source.indexOf(marker);
  if (at < 0) throw new Error('Missing marker: ' + marker);
  const open = source.indexOf('[', at);
  let depth = 0, quote = '', escaped = false;
  for (let i = open; i < source.length; i++) {
    const ch = source[i];
    if (quote) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === quote) quote = '';
      continue;
    }
    if (ch === '"' || ch === "'") { quote = ch; continue; }
    if (ch === '[') depth++;
    else if (ch === ']') {
      depth--;
      if (depth === 0) return JSON.parse(source.slice(open, i + 1));
    }
  }
  throw new Error('Unclosed array after marker: ' + marker);
}

const base = extractArray(practice, 'const BANK=');
const basicIndices = extractArray(practice, 'JAPANESE_BASIC_QUESTION_INDICES=');
const standard = extractArray(practice, 'const STANDARD_JAPANESE_QUESTIONS=');
const advancedBase = extractArray(practice, 'const ADVANCED_JAPANESE_QUESTIONS=');
const advancedPush = practice.match(/ADVANCED_JAPANESE_QUESTIONS\.push\(([\s\S]*?)\);/);
const advancedExtra = advancedPush ? [...advancedPush[1].matchAll(/\["([^"]*)",\[([^\]]*)\],(-?\d+),"([^"]*)",3\]/g)].map(q=>[q[1],[...q[2].matchAll(/"([^"]*)"/g)].map(m=>m[1]),Number(q[3]),q[4],3]) : [];
const advanced = [...advancedBase,...advancedExtra];
if (base.length !== 32) errors.push('Expected 32 base practice questions.');
if (basicIndices.length !== 24) errors.push('Expected 24 foundation-level question indices.');
if (standard.length !== 4) errors.push('Expected four standard additions.');
if (advanced.length !== 10) errors.push('Expected ten advanced questions including additions.');
const levelCounts = { foundation: basicIndices.length, standard: base.length - basicIndices.length + standard.length, advanced: advanced.length };
if (JSON.stringify(levelCounts) !== JSON.stringify({foundation:24,standard:12,advanced:10})) errors.push('Expected level pools 24/12/10.');
const expectedBasicIndices = [0,1,2,4,7,8,9,10,11,12,13,14,15,16,21,22,23,24,25,26,27,28,29,30];
if (JSON.stringify(basicIndices) !== JSON.stringify(expectedBasicIndices)) {
  errors.push('Difficulty classification should keep direct kanbun phrase knowledge in foundation and promote proposal/data reasoning to standard.');
}
if (basicIndices.includes(3) || basicIndices.includes(5) || !basicIndices.includes(24) || !basicIndices.includes(28)) {
  errors.push('Foundation/standard boundary calibration is missing.');
}


function validateQuestions(rows, name, answerIndex=2) {
  const positions = [0,0,0,0], seen = new Set();
  for (const [i,q] of rows.entries()) {
    const label = name + ' ' + (i+1);
    if (!Array.isArray(q) || q.length < 4) { errors.push(label + ': malformed question record'); continue; }
    if (typeof q[0] !== 'string' || !q[0].trim()) errors.push(label + ': missing prompt');
    if (!Array.isArray(q[1]) || q[1].length !== 4 || q[1].some(x => typeof x !== 'string' || !x.trim())) errors.push(label + ': expected four choices');
    if (!Number.isInteger(q[answerIndex]) || q[answerIndex] < 0 || q[answerIndex] > 3) errors.push(label + ': invalid answer index');
    if (!q[3] || !String(q[3]).trim()) errors.push(label + ': missing explanation');
    if (Array.isArray(q[1]) && q[1][q[answerIndex]] !== undefined) positions[q[answerIndex]]++;
    const prompt = String(q[0]||'').normalize('NFKC').toLocaleLowerCase().replace(/[\s　、。！？「」『』（）()【】・,:：;；]/g,'');
    if (prompt && seen.has(prompt)) errors.push(label + ': duplicate prompt in its pool');
    seen.add(prompt);
  }
  return positions;
}
const basePositions = validateQuestions(base,'Base');
const baseStandard = base.filter((q,i)=>!basicIndices.includes(i));
const standardPool = [...baseStandard,...standard];
const standardPositions = validateQuestions(standardPool,'Standard pool');
const advancedPositions = validateQuestions(advanced,'Advanced');
const allQuestionPools = [...base,...standard,...advanced];
if (allQuestionPools.length !== 46) errors.push('Expected 46 unique questions across all difficulty pools.');
const allPrompts = new Set();
for (const [i,q] of allQuestionPools.entries()) {
  const prompt = String(q[0]||'').normalize('NFKC').toLocaleLowerCase().replace(/[\\s　、。！？「」『』（）()【】・,:：;；]/g,'');
  if (allPrompts.has(prompt)) errors.push('Question ' + (i+1) + ': duplicate prompt across difficulty pools.');
  allPrompts.add(prompt);
}
const revisedFoundationQuestions = [
  ["【現代文・提案の把握】", "利用状況と利用者の声を踏まえ、設備を継続的に調整する", "ベンチの設置後も利用者の声を聞き"],
  ["【現代文・反例】", "電子書籍を使いながら、紙の本も読んでいる人がいる", "併用する人が一人でも確認できれば"],
  ["【現代文・資料読解】", "5月の貸出冊数が3か月の中で最も多い", "5月の150冊が最大である"]
];
for (const [i, [prompt, answer, explanation]] of revisedFoundationQuestions.entries()) {
  const q = base[[3,4,6][i]];
  if (!q[0].includes(prompt) || q[1][q[2]] !== answer || !q[3].includes(explanation)) {
    errors.push('Revised foundation question ' + ([4,5,7][i]) + ': prompt, answer, or explanation mismatch.');
  }
}
const revisedStandardQuestion = standard[1];
if (
  !revisedStandardQuestion[0].includes("【標準・現代文／論理展開】") ||
  revisedStandardQuestion[1][revisedStandardQuestion[2]] !== "前の文で示した成果に対し、別の問題点を示す" ||
  !revisedStandardQuestion[3].includes("利用者は増えた")
) errors.push('Revised standard question: prompt, answer, or explanation mismatch.');
const revisedStandardExampleQuestion = standard[0];
if (
  !revisedStandardExampleQuestion[0].includes("【標準・現代文／具体例の役割】") ||
  !revisedStandardExampleQuestion[0].includes("地域の河川清掃") ||
  revisedStandardExampleQuestion[0].includes("読書時間") ||
  revisedStandardExampleQuestion[1][revisedStandardExampleQuestion[2]] !== "参加時間や経験に応じて役割を分け、負担を調整する方法を具体的に示す" ||
  !revisedStandardExampleQuestion[3].includes("主張を具体化している")
) errors.push('Revised standard example-function question: prompt, answer, or explanation mismatch.');
const revisedStandardClassicalQuestion = standard[2];
if (
  !revisedStandardClassicalQuestion[0].includes("【標準・古文／読解】") ||
  !revisedStandardClassicalQuestion[0].includes("道ぬかるべし") ||
  revisedStandardClassicalQuestion[0].includes("主語として") ||
  revisedStandardClassicalQuestion[1][revisedStandardClassicalQuestion[2]] !== "主人が雨で道がぬかるむと伝え、しばらく待つよう勧めたため" ||
  !revisedStandardClassicalQuestion[3].includes("その言葉を受けて旅人は門の内にとどまった")
) errors.push('Revised standard classical reading question: prompt, answer, or explanation mismatch.');


const standardCausativeQuestion = base[18];
if (
  !standardCausativeQuestion[0].includes("【標準・古文／主語と使役】") ||
  standardCausativeQuestion[1][standardCausativeQuestion[2]] !== "女房が読み、帝が読ませた" ||
  !standardCausativeQuestion[3].includes("使役表現")
) errors.push('Standard classical causative/subject question: prompt, answer, or explanation mismatch.');
const standardAuxiliaryQuestion = base[19];
if (
  !standardAuxiliaryQuestion[0].includes("【標準・古文／助動詞の組合せ】") ||
  standardAuxiliaryQuestion[1][standardAuxiliaryQuestion[2]] !== "完了と推量" ||
  !standardAuxiliaryQuestion[3].includes("完了の助動詞")
) errors.push('Standard classical auxiliary-combination question: prompt, answer, or explanation mismatch.');
const standardKeigoQuestion = base[20];
if (
  !standardKeigoQuestion[0].includes("【標準・古文／敬語の方向】") ||
  standardKeigoQuestion[1][standardKeigoQuestion[2]] !== "「奉る」は帝を動作の向かう先として高める謙譲語、「御覧ず」は動作主の帝を高める尊敬語である" ||
  !standardKeigoQuestion[3].includes("動作の向かう先")
) errors.push('Standard classical honorific-direction question: prompt, answer, or explanation mismatch.');
const advancedConditionQuestion = advanced[5];
if (
  !advancedConditionQuestion[0].includes("【応用・現代文／条件の論理】") ||
  advancedConditionQuestion[1][advancedConditionQuestion[2]] !== "抽選の実施だけでは、申込者が定員を超えていたとは断定できない" ||
  !advancedConditionQuestion[3].includes("条件の向きを逆にして")
) errors.push('Advanced conditional-logic question: prompt, answer, or explanation mismatch.');
const advancedMetricQuestion = advanced[8];
if (
  !advancedMetricQuestion[0].includes("【応用・現代文／指標の解釈】") ||
  advancedMetricQuestion[1][advancedMetricQuestion[2]] !== "延べ参加回数の増加だけでは、利用者の実人数が1.5倍になったとはいえない" ||
  !advancedMetricQuestion[3].includes("実人数を数えていない")
) errors.push('Advanced metric-interpretation question: prompt, answer, or explanation mismatch.');
const advancedAuxiliaryQuestion = advanced[9];
if (
  !advancedAuxiliaryQuestion[0].includes("【応用・古文／助動詞の識別】") ||
  advancedAuxiliaryQuestion[1][advancedAuxiliaryQuestion[2]] !== "前の文は自発、後の文は受身" ||
  !advancedAuxiliaryQuestion[3].includes("自発") ||
  !advancedAuxiliaryQuestion[3].includes("受身")
) errors.push('Advanced classical auxiliary-identification question: prompt, answer, or explanation mismatch.');
if (basePositions.some(n=>n!==8)) errors.push('Base answer positions must be balanced 8 per option.');
if (standardPositions.some(n=>n!==3)) errors.push('Standard pool answer positions must be balanced 3 per option.');
if (JSON.stringify(advancedPositions)!==JSON.stringify([3,3,2,2])) errors.push('Advanced answer positions must be balanced 3/3/2/2.');

if (!practice.includes('本サイト内の学習段階の目安') || !practice.includes('複数の文章・資料を関連付ける') || !practice.includes('共通テスト型演習')) errors.push('Difficulty labels must be distinguished from official entrance-exam difficulty and format.');
if (!practice.includes('selected.length<count') || !practice.includes('refill')) errors.push('No-repeat rotation should refill to maintain fixed quiz length.');
if (!index.includes('function rebalanceJapaneseDbAnswers') || !index.includes('rebalanceJapaneseDbAnswers();')) errors.push('Main Japanese bank answer balancing is missing.');
if (!index.includes('function rebalanceJapaneseCaseAnswers') || !index.includes('rebalanceJapaneseCaseAnswers(JAPANESE_COMMON_CASES)') || !index.includes('rebalanceJapaneseCaseAnswers(JAPANESE_MOCK_CASES)')) errors.push('Common/mock case answer balancing is missing.');
if (!index.includes('if(selected.length<target)') || !index.includes('nextUsed=refill')) errors.push('Common-test no-repeat rotation should refill after consuming unseen questions.');

if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}
console.log('Japanese difficulty pools OK: 24 foundation / 12 standard / 10 advanced; answer keys balanced; fixed-length no-repeat rotation.');
