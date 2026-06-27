/**
 * Standalone test untuk sinkronisasi kanji.
 */
const fs = require('fs');
const path = require('path');
const DIR = '/home/user/ai-kaisar/src/data/kanji';

const KANA_TO_ROMAJI = {
    あ:'a',い:'i',う:'u',え:'e',お:'o',
    か:'ka',き:'ki',く:'ku',け:'ke',こ:'ko',
    さ:'sa',し:'shi',す:'su',せ:'se',そ:'so',
    た:'ta',ち:'chi',つ:'tsu',て:'te',と:'to',
    な:'na',に:'ni',ぬ:'nu',ね:'ne',の:'no',
    は:'ha',ひ:'hi',ふ:'fu',へ:'he',ほ:'ho',
    ま:'ma',み:'mi',む:'mu',め:'me',も:'mo',
    や:'ya',ゆ:'yu',よ:'yo',
    ら:'ra',り:'ri',る:'ru',れ:'re',ろ:'ro',
    わ:'wa',を:'wo',ん:'n',
    が:'ga',ぎ:'gi',ぐ:'gu',げ:'ge',ご:'go',
    ざ:'za',じ:'ji',ず:'zu',ぜ:'ze',ぞ:'zo',
    だ:'da',ぢ:'ji',づ:'zu',で:'de',ど:'do',
    ば:'ba',び:'bi',ぶ:'bu',べ:'be',ぼ:'bo',
    ぱ:'pa',ぴ:'pi',ぷ:'pu',ぺ:'pe',ぽ:'po',
    きゃ:'kya',きゅ:'kyu',きょ:'kyo',
    しゃ:'sha',しゅ:'shu',しょ:'sho',
    ちゃ:'cha',ちゅ:'chu',ちょ:'cho',
    にゃ:'nya',にゅ:'nyu',にょ:'nyo',
    ひゃ:'hya',ひゅ:'hyu',ひょ:'hyo',
    みゃ:'mya',みゅ:'myu',みょ:'myo',
    りゃ:'rya',りゅ:'ryu',りょ:'ryo',
    ぎゃ:'gya',ぎゅ:'gyu',ぎょ:'gyo',
    じゃ:'ja',じゅ:'ju',じょ:'jo',
    びゃ:'bya',びゅ:'byu',びょ:'byo',
    ぴゃ:'pya',ぴゅ:'pyu',ぴょ:'pyo',
};
function kanaToRomaji(kana) {
    if (!kana) return '';
    let result = ''; let i = 0;
    while (i < kana.length) {
        const ch = kana[i];
        if (ch === '\u30fc' || ch === '\u30fb') { i++; continue; }
        if (ch === '\u3063' || ch === '\u30c3') {
            let nextRomaji = null; let consumed = 1;
            if (i + 2 < kana.length && KANA_TO_ROMAJI[kana.substring(i+1, i+3)]) {
                nextRomaji = KANA_TO_ROMAJI[kana.substring(i+1, i+3)]; consumed = 2;
            } else if (KANA_TO_ROMAJI[kana[i+1]]) {
                nextRomaji = KANA_TO_ROMAJI[kana[i+1]];
            }
            if (nextRomaji && /^[bcdfghjklmnpqrstvwxyz]/.test(nextRomaji)) {
                result += nextRomaji[0] + nextRomaji; i += 1 + consumed; continue;
            }
            result += 'tsu'; i++; continue;
        }
        if (i + 1 < kana.length) {
            const two = kana.substring(i, i + 2);
            if (KANA_TO_ROMAJI[two]) { result += KANA_TO_ROMAJI[two]; i += 2; continue; }
        }
        if (KANA_TO_ROMAJI[ch]) result += KANA_TO_ROMAJI[ch];
        else result += ch;
        i++;
    }
    return result;
}
function hiraganaToKatakana(s) {
    return String(s).replace(/[\u3041-\u3096]/g, ch => String.fromCharCode(ch.charCodeAt(0) + 0x60));
}
// Punctuation yang di-strip dari jawaban user
const PUNCT_RE = /[\s\u3000.,\u3002!?:\u00b7;'"`~()\[\]{}<>\\\/|\-]/g;
function normalizeAnswer(text) {
    return String(text).trim().toLowerCase().replace(PUNCT_RE, '');
}
function normalizeKanjiEntry(entry) {
    const kana = String(entry.kana || '').trim();
    return {
        ...entry,
        kanji: entry.kanji,
        readings: [kana, hiraganaToKatakana(kana), kanaToRomaji(kana).toLowerCase()].filter(Boolean),
        onyomi: kana,
        kunyomi: kana,
        meaning: entry.waller_definition || '(tidak ada arti)',
        example: entry.kanji + '\uff08' + kana + '\uff09',
    };
}

let pass = 0, fail = 0;
function check(label, cond) {
    if (cond) { console.log('  PASS ' + label); pass++; }
    else      { console.log('  FAIL ' + label); fail++; }
}

console.log('\n=== TEST 1: Struktur database ===');
const LEVELS = ['n5','n4','n3','n2','n1'];
const expected = { n5: 500, n4: 500, n3: 1500, n2: 1500, n1: 3000 };
for (const lvl of LEVELS) {
    const fp = path.join(DIR, lvl + '.json');
    check(lvl + '.json exists', fs.existsSync(fp));
    if (!fs.existsSync(fp)) continue;
    const arr = JSON.parse(fs.readFileSync(fp, 'utf-8'));
    check(lvl + '.json is array', Array.isArray(arr));
    check(lvl + '.json >= ' + expected[lvl] + ' (got ' + arr.length + ')', arr.length >= expected[lvl]);
    const e = arr[0];
    check(lvl + '[0] has kanji', !!e.kanji);
    check(lvl + '[0] has kana', !!e.kana);
    check(lvl + '[0] has waller_definition', !!e.waller_definition);
    const emptyKana = arr.filter(x => !x.kana).length;
    const emptyKanji = arr.filter(x => !x.kanji).length;
    check(lvl + ': no empty kana (' + emptyKana + ')', emptyKana === 0);
    check(lvl + ': no empty kanji (' + emptyKanji + ')', emptyKanji === 0);
}

console.log('\n=== TEST 2: normalizeKanjiEntry() ===');
const sample = JSON.parse(fs.readFileSync(path.join(DIR, 'n5.json'), 'utf-8'))[0];
const norm = normalizeKanjiEntry(sample);
console.log('  Sample:', JSON.stringify(norm));
check('has kanji', norm.kanji === sample.kanji);
check('readings has 3 variants', norm.readings.length === 3);
check('readings[0] hiragana', norm.readings[0] === sample.kana);
check('readings[1] katakana', norm.readings[1] === hiraganaToKatakana(sample.kana));
check('readings[2] romaji lowercase', norm.readings[2] === kanaToRomaji(sample.kana).toLowerCase());
check('has onyomi', !!norm.onyomi);
check('has kunyomi', !!norm.kunyomi);
check('has meaning', !!norm.meaning);
check('has example', !!norm.example && norm.example.includes(sample.kanji));

console.log('\n=== TEST 3: kanaToRomaji() ===');
const conv = [
    ['\u3044\u306c', 'inu'], ['\u307f\u3058\u304b\u3044', 'mijikai'],
    ['\u3058\u3087\u3046', 'jou'], ['\u304b\u3044\u304e', 'kaigi'],
    ['\u3080\u3060\u3093', 'mudan'], ['\u305f\u304f\u3055\u3093', 'takusan'],
    ['\u304d\u3087\u3046', 'kyou'], ['\u3057\u3087\u3046', 'shou'],
    ['\u3068\u3046\u304d\u3087\u3046', 'toukyou'],
    // geminate tests
    ['\u308c\u3063\u3057\u3083', 'ressha'],     // 列車
    ['\u3072\u3063\u304b\u304f', 'hikkaku'],     // 引っ掻く
    ['\u307e\u3063\u305f\u304f', 'mattaku'],     // 丸っきり
    ['\u3053\u3057\u3089\u3048', 'koshirae'],    // 拵える
];
for (const [kana, romaji] of conv) {
    check(kana + ' -> ' + romaji, kanaToRomaji(kana) === romaji);
}

console.log('\n=== TEST 4: Answer matching (game=犬) ===');
const game = normalizeKanjiEntry(JSON.parse(fs.readFileSync(path.join(DIR, 'n5.json'), 'utf-8'))[5]);
console.log('  Game:', game.kanji, 'kana=' + game.kana, 'readings=' + JSON.stringify(game.readings));
const cases = [
    ['\u3044\u306c', true], ['\u30a4\u30cc', true], ['inu', true], ['INU', true],
    [' \u3044\u306c ', true], ['\u3044\u306c\u3002', true], ['inu!', true],
    ['\u306d\u3053', false], ['\u732b', false], ['', false],
];
for (const [input, expected] of cases) {
    const a = normalizeAnswer(input);
    const match = game.readings.some(r => normalizeAnswer(r) === a);
    check('"' + input + '" -> ' + expected + ' (got ' + match + ')', match === expected);
}

console.log('\n=== TEST 5: Random picks per level ===');
for (const lvl of LEVELS) {
    const arr = JSON.parse(fs.readFileSync(path.join(DIR, lvl + '.json'), 'utf-8'));
    const picks = [];
    for (let i = 0; i < 3; i++) {
        const e = normalizeKanjiEntry(arr[Math.floor(Math.random() * arr.length)]);
        picks.push(e.kanji + '(' + e.readings.join('/') + ') = ' + e.meaning.slice(0, 30));
    }
    console.log('  ' + lvl.toUpperCase() + ':');
    for (const p of picks) console.log('    - ' + p);
}

console.log('\n=== SUMMARY ===');
console.log('Pass: ' + pass + ' | Fail: ' + fail);
process.exit(fail > 0 ? 1 : 0);
