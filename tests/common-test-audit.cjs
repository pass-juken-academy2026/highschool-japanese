'use strict';
const fs = require('node:fs');

const index = fs.readFileSync('index.html', 'utf8');
const practice = fs.readFileSync('practice.html', 'utf8');
const errors = [];
const expected = [10, 7, 5, 7, 8];
const targetMatch = index.match(/const commonTargets=\[([0-9,\s]+)\]/);
if (!targetMatch) {
  errors.push('Could not find common-test question targets.');
} else {
  const targets = targetMatch[1].split(',').map(x => Number(x.trim()));
  if (JSON.stringify(targets) !== JSON.stringify(expected)) errors.push('Expected five target counts 10/7/5/7/8.');
  if (targets.reduce((sum, n) => sum + n, 0) !== 37) errors.push('Common-test target total must be 37.');
}
if (!index.includes("JAPANESE_COMMON_CASES.slice(0,5).map((c,i)=>{")) {
  errors.push('Common-test mode must use only the five main sections.');
}
if (index.includes('79問の問題バンク')) errors.push('Outdated question-bank count remains in the common-test notice.');
if (!index.includes("5大問・全'+total+'問")) errors.push('The common-test notice must report the selected total dynamically.');
if (!practice.includes('共通テスト型（全37問）')) errors.push('Practice page label must match the 37-question common-test total.');

function matchingBracket(source, open) {
  let depth = 0, quote = '', escaped = false;
  for (let i = open; i < source.length; i++) {
    const ch = source[i];
    if (quote) {
      if (escaped) escaped = false;
      else if (ch.charCodeAt(0) === 92) escaped = true;
      else if (ch === quote) quote = '';
      continue;
    }
    if (ch === '"' || ch === "'") { quote = ch; continue; }
    if (ch === '{' || ch === '[') depth++;
    else if (ch === '}' || ch === ']') {
      depth--;
      if (depth === 0) return i;
    }
  }
  throw new Error('Unclosed bank question record.');
}
const bankStart = index.indexOf('const JAPANESE_COMMON_CASES=');
const bankEnd = index.indexOf('const JAPANESE_MOCK_CASES=', bankStart);
if (bankStart < 0 || bankEnd <= bankStart) {
  errors.push('Could not locate the full Japanese question bank.');
} else {
  const bank = index.slice(bankStart, bankEnd);
  const questions = [];
  let cursor = 0;
  while ((cursor = bank.indexOf('{q:', cursor)) >= 0) {
    const end = matchingBracket(bank, cursor);
    const row = bank.slice(cursor, end + 1);
    const qMatch = row.match(/q:"([^"]*)"/);
    const aMatch = row.match(/a:([0-9]+)/);
    const eMatch = row.match(/e:"([^"]*)"/);
    const cAt = row.indexOf('c:[');
    let choices = [];
    if (cAt >= 0) {
      const cOpen = row.indexOf('[', cAt);
      const cEnd = matchingBracket(row, cOpen);
      choices = [...row.slice(cOpen + 1, cEnd).matchAll(/"([^"]*)"/g)].map(m => m[1]);
    }
    questions.push({
      q: qMatch ? qMatch[1] : '',
      answer: aMatch ? Number(aMatch[1]) : -1,
      explanation: eMatch ? eMatch[1] : '',
      choices
    });
    cursor = end + 1;
  }
  if (questions.length !== 47) errors.push('Expected 47 initial literal questions, found ' + questions.length + '.');
  const discourseMarkerQuestion = questions[8];
  if (
    !discourseMarkerQuestion ||
    !discourseMarkerQuestion.q.includes('「もちろん」') ||
    !discourseMarkerQuestion.choices[discourseMarkerQuestion.answer].includes('疑い過ぎへの注意') ||
    !discourseMarkerQuestion.explanation.includes('何でも疑い続けて')
  ) errors.push('The first passage must test the discourse role of 「もちろん」.');

  const literaryConnectorQuestion = questions[19];
  if (
    !literaryConnectorQuestion ||
    !literaryConnectorQuestion.q.includes('「それでも」') ||
    !literaryConnectorQuestion.choices[literaryConnectorQuestion.answer].includes('物語へ引き込まれた') ||
    !literaryConnectorQuestion.explanation.includes('逆接')
  ) errors.push('The literary passage must test the contrast expressed by 「それでも」.');

  const classicalConditionalQuestion = questions[44];
  if (
    !classicalConditionalQuestion ||
    !classicalConditionalQuestion.q.includes('「ば」が示す意味') ||
    classicalConditionalQuestion.choices[classicalConditionalQuestion.answer] !== '条件' ||
    !classicalConditionalQuestion.explanation.includes('条件')
  ) errors.push('The classical Chinese passage must test the conditional meaning of 「ば」.');

  const revisedLibraryDataQuestion = questions[22];
  if (
    !revisedLibraryDataQuestion ||
    !revisedLibraryDataQuestion.q.includes('静かな席を希望した人数') ||
    revisedLibraryDataQuestion.choices[revisedLibraryDataQuestion.answer] !== '24人' ||
    !revisedLibraryDataQuestion.explanation.includes('72−48＝24人')
  ) errors.push('Library survey question must test the difference between 72 and 48 respondents.');

  const seen = new Set();
  const answerPositions = [0, 0, 0, 0];
  const normalize = value => String(value || '').normalize('NFKC').toLocaleLowerCase().replace(/[ 　、。！？「」『』（）()【】・,:：;；]/g, '');
  for (const [i, q] of questions.entries()) {
    const label = 'Full bank question ' + (i + 1);
    if (!q.q.trim()) errors.push(label + ': missing prompt.');
    if (q.choices.length !== 4 || q.choices.some(x => !x.trim())) errors.push(label + ': expected four non-empty choices.');
    const normalizedChoices = q.choices.map(normalize);
    if (new Set(normalizedChoices).size !== normalizedChoices.length) errors.push(label + ': duplicate answer choices.');
    if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer > 3) errors.push(label + ': invalid answer index.');
    else answerPositions[q.answer]++;
    const statedAnswer = q.explanation.match(/正解は([A-D])/);
    if (statedAnswer && q.answer !== statedAnswer[1].charCodeAt(0) - 65) errors.push(label + ': explanation answer label does not match answer index.');
    if (!q.explanation.trim()) errors.push(label + ': missing explanation.');
    const prompt = normalize(q.q);
    if (seen.has(prompt)) errors.push(label + ': duplicate normalized prompt.');
    seen.add(prompt);
  }
  if (Math.max(...answerPositions) - Math.min(...answerPositions) > 1) errors.push('Full-bank answer positions must be balanced A-D; found ' + answerPositions.join(','));
  if (!index.includes('制限時間：90分')) errors.push('Common-test mode must use the 90-minute official duration.');
if (!index.includes('「道のかたはらに咲ける花」の「咲ける」の文法的説明は？') || !index.includes('存続の助動詞「り」の連体形「る」')) errors.push('Classical Japanese passage must test the morphology of 咲ける.');
}


const extraStart = index.indexOf('const JAPANESE_COMMON_EXTRA=');
const extraEnd = index.indexOf('function rebalanceJapaneseCaseAnswers', extraStart);
if (extraStart < 0 || extraEnd <= extraStart) {
  errors.push('Could not locate the additional common-test question pool.');
} else {
  const commonSource = index.slice(bankStart, bankEnd) + index.slice(extraStart, extraEnd);
  const allCommonQuestions = [];
  let cursor = 0;
  while ((cursor = commonSource.indexOf('{q:', cursor)) >= 0) {
    const end = matchingBracket(commonSource, cursor);
    const row = commonSource.slice(cursor, end + 1);
    const qMatch = row.match(/q:"([^"]*)"/);
    const aMatch = row.match(/a:([0-9]+)/);
    const eMatch = row.match(/e:"([^"]*)"/);
    const cAt = row.indexOf('c:[');
    let choices = [];
    if (cAt >= 0) {
      const cOpen = row.indexOf('[', cAt);
      const cEnd = matchingBracket(row, cOpen);
      choices = [...row.slice(cOpen + 1, cEnd).matchAll(/"([^"]*)"/g)].map(m => m[1]);
    }
    allCommonQuestions.push({q:qMatch?qMatch[1]:'',answer:aMatch?Number(aMatch[1]):-1,explanation:eMatch?eMatch[1]:'',choices});
    cursor = end + 1;
  }
  if (allCommonQuestions.length !== 84) errors.push('Expected 84 questions in the assembled common-test pool, found ' + allCommonQuestions.length + '.');
  const extraArrayOpen = index.indexOf('[', extraStart);
  const extraArrayEnd = extraArrayOpen >= 0 ? matchingBracket(index, extraArrayOpen) : -1;
  const extraCounts = [];
  if (extraArrayEnd > extraArrayOpen) {
    const extraOuter = index.slice(extraArrayOpen, extraArrayEnd + 1);
    let scan = 1;
    while (scan < extraOuter.length - 1) {
      if (extraOuter[scan] === '[') {
        const childEnd = matchingBracket(extraOuter, scan);
        extraCounts.push([...extraOuter.slice(scan, childEnd + 1).matchAll(/\{q:/g)].length);
        scan = childEnd + 1;
      } else scan++;
    }
  }
  if (JSON.stringify(extraCounts) !== JSON.stringify([10,7,5,7,8])) {
    errors.push('Expected common-test extension counts 10/7/5/7/8 by section; found ' + extraCounts.join('/'));
  }

  const allCommonSeen = new Set();
  const normalizeAllCommon = value => String(value || '').normalize('NFKC').toLocaleLowerCase().replace(/[ 　、。！？「」『』（）()【】・,:：;；]/g, '');
  for (const [i,q] of allCommonQuestions.entries()) {
    const label = 'Assembled common-test question ' + (i + 1);
    if (!q.q.trim()) errors.push(label + ': missing prompt.');
    if (q.choices.length !== 4 || q.choices.some(x => !x.trim())) errors.push(label + ': expected four non-empty choices.');
    if (new Set(q.choices.map(normalizeAllCommon)).size !== q.choices.length) errors.push(label + ': duplicate choices.');
    if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer > 3) errors.push(label + ': invalid answer index.');
    if (!q.explanation.trim()) errors.push(label + ': missing explanation.');
    const prompt = normalizeAllCommon(q.q);
    if (allCommonSeen.has(prompt)) errors.push(label + ': duplicate normalized prompt across the assembled pool.');

    allCommonSeen.add(prompt);
  }
  const calibratedItems = [
    { prompt: '二つの報告書が同じ調査結果を引用している', answer: '独立した根拠が二つあるとは数えず、元の調査を確認する', explanation: '根拠の独立性' },
    { prompt: 'この小説の語り方について', answer: '三人称で語られ、真帆の迷いや考えを中心に描いている', explanation: '三人称' },
    { prompt: '静かな席と相談できる席の希望割合の差', answer: '20ポイント', explanation: '60−40＝20ポイント' },
    { prompt: '「思ひ出で」の説明として', answer: '動詞「思ひ出づ」の連用形', explanation: '下二段活用' },
    { prompt: '「子曰はく」の意味として', answer: '先生がおっしゃるには', explanation: '孔子の言葉' },
    { prompt: '「可以為師矣」の「可以」が表す意味', answer: '〜することができる', explanation: '可能' },
    { prompt: '真帆が主人公の選択について、もう一度場面を確かめたくなった理由', answer: '選ばなかった道にも理由があったのではと考えたから', explanation: '選ばなかった道にも理由' },
    { prompt: '「日も傾きぬれば」の「ぬ」の文法的説明', answer: '完了の助動詞「ぬ」の已然形', explanation: '已然形' }
  ];
  for (const item of calibratedItems) {
    const found = allCommonQuestions.find(q => q.q.includes(item.prompt));
    if (!found || found.choices[found.answer] !== item.answer || !found.explanation.includes(item.explanation)) {
      errors.push('Difficulty/skill calibration regression: ' + item.prompt);
    }
  }
}
const mockStart = index.indexOf('const JAPANESE_MOCK_CASES=');
const mockEnd = index.indexOf('const JAPANESE_COMMON_EXTRA=', mockStart);
if (mockStart < 0 || mockEnd <= mockStart) {
  errors.push('Could not locate the mock-test question bank.');
} else {
  const mockBank = index.slice(mockStart, mockEnd);
  const firstCaseStart = mockBank.indexOf('{title:');
  const firstCaseEnd = firstCaseStart >= 0 ? matchingBracket(mockBank, firstCaseStart) : -1;
  const firstCase = firstCaseEnd >= 0 ? mockBank.slice(firstCaseStart, firstCaseEnd + 1) : '';
  if (!firstCase.includes('大問1　地域の居場所をつくる工夫')) {
    errors.push('The first mock passage must use the distinct community-space topic.');
  }
  if (!firstCase.includes('地域を歩くとき') || !firstCase.includes('利用者の行動を観察')) {
    errors.push('The first mock passage must include the community-space argument and its practical example.');
  }
  if (firstCase.includes('学習の成果を確かめるとき') || firstCase.includes('正解した数だけを見る')) {
    errors.push('The first mock passage must not repeat the common-test learning-method passage.');
  }
  const secondCaseStart = mockBank.indexOf('{title:', firstCaseEnd + 1);
  const secondCaseEnd = secondCaseStart >= 0 ? matchingBracket(mockBank, secondCaseStart) : -1;
  const secondCase = secondCaseEnd >= 0 ? mockBank.slice(secondCaseStart, secondCaseEnd + 1) : '';
  if (!secondCase.includes('大問2　地域交流会の案内を読み解く')) {
    errors.push('The second mock passage must use the event-schedule document.');
  }
  if (
    !secondCase.includes('10:20〜11:00') ||
    !secondCase.includes('13:10〜13:50') ||
    !secondCase.includes('時間内自由入場')
  ) errors.push('The mock event schedule must retain its published time and participation conditions.');
  if (
    !secondCase.includes('q:"小問4　講演Bの終了後、展示Cに移動して開始時から参加することは可能か？"') ||
    !secondCase.includes('11時終了から11時10分開始までの10分')
  ) errors.push('The mock schedule must test the 10-minute room-change condition.');
  if (
    !secondCase.includes('q:"小問7　体験講座Aの受付が始まる時刻は？",c:["9時40分","9時45分","10時00分","9時50分"],a:3') ||
    !secondCase.includes('q:"小問8　体験講座Dの終了から講演Eの開始までの時間は？",c:["10分","20分","30分","40分"],a:0')
  ) errors.push('The mock schedule must preserve the correct check-in and interval calculations.');
  if (
    !secondCase.includes('q:"小問9　時間の重なりがなく、会場移動の時間も確保して参加できる順序はどれか？"') ||
    !secondCase.includes('"B→C→D"')
  ) errors.push('The mock schedule must test an integrated feasible itinerary.');
  const mockQuestions = [];
  let cursor = 0;
  while ((cursor = mockBank.indexOf('{q:', cursor)) >= 0) {
    const end = matchingBracket(mockBank, cursor);
    const row = mockBank.slice(cursor, end + 1);
    const qMatch = row.match(/q:"([^"]*)"/);
    const aMatch = row.match(/a:([0-9]+)/);
    const eMatch = row.match(/e:"([^"]*)"/);
    const cAt = row.indexOf('c:[');
    let choices = [];
    if (cAt >= 0) {
      const cOpen = row.indexOf('[', cAt);
      const cEnd = matchingBracket(row, cOpen);
      choices = [...row.slice(cOpen + 1, cEnd).matchAll(/"([^"]*)"/g)].map(m => m[1]);
    }
    mockQuestions.push({q:qMatch?qMatch[1]:'',answer:aMatch?Number(aMatch[1]):-1,explanation:eMatch?eMatch[1]:'',choices});
    cursor = end + 1;
  }
  if (mockQuestions.length !== 20) errors.push('Expected 20 questions across the two mock-test passages.');
  const mockSeen = new Set();
  const normalizeMock = value => String(value || '').normalize('NFKC').toLocaleLowerCase().replace(/[ 　、。！？「」『』（）()【】・,:：;；]/g, '');
  for (const [i,q] of mockQuestions.entries()) {
    const label = 'Mock question ' + (i + 1);
    if (!q.q.trim()) errors.push(label + ': missing prompt.');
    if (q.choices.length !== 4 || q.choices.some(x => !x.trim())) errors.push(label + ': expected four non-empty choices.');
    if (new Set(q.choices.map(normalizeMock)).size !== q.choices.length) errors.push(label + ': duplicate choices.');
    if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer > 3) errors.push(label + ': invalid answer index.');
    if (!q.explanation.trim()) errors.push(label + ': missing explanation.');
    const prompt = normalizeMock(q.q);
    if (mockSeen.has(prompt)) errors.push(label + ': duplicate normalized prompt.');
    mockSeen.add(prompt);
  }
}

if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}
console.log('Japanese common-test structure OK: 5 major sections, 37 selected questions.');
