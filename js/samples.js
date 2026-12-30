// 例題（全形式ひとつずつ）。問題タブの「例題を追加」で入る。中身は一般常識なのでネタバレにならない
export const SAMPLE_QS = [
  { type: 'choice', text: '【例】日本で一番高い山は？', choices: ['富士山', '北岳', '奥穂高岳', '槍ヶ岳'], answer: 0, limit: 20, points: 100 },
  { type: 'buzzer', text: '【例】「吾輩は猫である」を書いたのは誰？', accept: ['夏目漱石', 'なつめそうせき', '漱石'], limit: 20, points: 100, penalty: 0 },
  { type: 'free', text: '【例】日本の首都は？（ひらがなでもOK）', accept: ['東京', 'とうきょう', '東京都'], limit: 30, points: 100 },
  { type: 'majority', text: '【例】目玉焼きにかけるのは？（一番多い答えが正解）', choices: ['しょうゆ', 'ソース', '塩こしょう', 'ケチャップ'], limit: 20, points: 100 },
  { type: 'minhaya', text: '【例】日本の都道府県のうち、面積が一番大きいのはどこ？', accept: ['北海道', 'ほっかいどう'], limit: 20, points: 100, penalty: 0, cps: 6 },
  { type: 'relay', text: '【例】干支（えと）を全部言え！', accept: ['ね', 'うし', 'とら', 'う', 'たつ', 'み', 'うま', 'ひつじ', 'さる', 'とり', 'いぬ', 'い', '子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'], runners: 5, back: true, limit: 80, points: 100 },
  { type: 'hint', text: '【例】お題を当てろ！（答えを言うのは禁止）', accept: ['修学旅行'], limit: 60, points: 100 },
  { type: 'moji', text: '【例】乗り物の名前は？', accept: ['しんかんせん', '新幹線'], limit: 60, points: 100 },
  { type: 'uniq', text: '【例】信号機の色は？', accept: ['赤／あか', '青／あお／緑／みどり', '黄色／黄／きいろ／き'], limit: 40, points: 100 },
  { type: 'same', text: '【例】おにぎりの具といえば？', accept: ['鮭／さけ／しゃけ'], limit: 30, points: 100 },
  { type: 'points', text: '【例】ジャンケン大会！ 最後まで勝ち残った人に点', limit: 20, points: 100 },
];
