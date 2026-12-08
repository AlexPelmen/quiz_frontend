export type QuizStatus = 'new' | 'pending' | 'ready';

export interface QuizPackSummary {
  id: string;
  name: string;
  description: string;
  tags: string[] | null;
  created_at: string;
  status: QuizStatus;
  clips_total: number;
  clips_ready: number;
  questions_total?: number;
  clip_error?: string;
  difficulty?: string;
  cover_download_id?: string | null;
}

export interface QuizPack extends QuizPackSummary {
  rounds?: QuizRound[];
}

export interface QuizRound {
  id: string;
  number: number;
  type: string;
  name?: string;
  description?: string;
  questions: QuizQuestion[];
}

export interface MaterialPlay {
  kind: 'artist' | 'album' | 'track';
  name: string;
  yt_plays: number | null;
}

export interface QuizQuestion {
  id: string;
  number: number;
  kind?: string;
  answer_type?: AnswerType;
  hint_type?: 'none' | 'first_letter' | 'answer_vowels';
  hint_text?: string;
  guess_seconds?: number;
  last_seconds?: number;
  status: QuizStatus;
  deleted: boolean;
  artist_id?: string;
  track_id: string | null;
  primary_text: string;
  secondary_text: string;
  answer: string;
  answer_info: (Record<string, unknown> & { material_plays?: MaterialPlay[] }) | null;
  image_download_id: string | null;
  sound_download_id: string | null;
  trackStartSec: number | null;
  trackFinishSec: number | null;
}

export type AnswerType = 'artist' | 'album' | 'track';

export interface AnswerOption {
  id: string;
  type: AnswerType;
  name: string;
  artist?: string;
}

export interface SubmittedAnswer {
  text: string;
  correct: boolean;
  timed_out: boolean;
  question: QuizQuestion;
}

export const difficultyLabels: Record<string, string> = { easy: 'Лёгкий', medium: 'Средний', hard: 'Сложный' };

const ranks = ['Днище', 'Говнарь', 'Лох', 'Чушпан', 'Вася', 'Кренделёк', 'Башка', 'Бывалый', 'Суровый', 'Божество'];

export function quizScore(correct: number, total: number) {
  const points = total ? Math.round(correct * 100 / total) : 0;
  return { points, rank: ranks[Math.min(9, Math.floor(points / 10))] };
}

export const questionAudioURL = (packId: string, number: number) =>
  `/api/v1/quiz-packs/${encodeURIComponent(packId)}/questions/${number}/audio`;

export const questionCoverURL = (packId: string, number: number) =>
  `/api/v1/quiz-packs/${encodeURIComponent(packId)}/questions/${number}/cover`;

export function questionName(value: string) {
  let result = value;
  let previous: string;
  do {
    previous = result;
    result = result.replace(/\([^()]*\)/gu, '');
  } while (result !== previous);
  return result.replace(/[^\S\r\n]+/gu, ' ').replace(/^ +| +$/gmu, '').trim();
}

export function questionHint(text: string, roundType: string) {
  if (roundType === 'artist_cities' || roundType === 'artist_alphabet' || roundType === 'artist_growth') return '';
  // В сохранённых пакетах согласные могли быть записаны как подчёркивания.
  text = questionName(text);
  return roundType === 'track_vowels' ? text.replaceAll('_', '').replace(/\s+/g, ' ').trim().toLowerCase() : text;
}

export function clueForQuestion(question: Pick<QuizQuestion, 'secondary_text' | 'kind' | 'hint_type' | 'hint_text'>, roundType: string) {
  if (!question.kind) return questionHint(question.secondary_text, roundType);
  return [questionName(question.secondary_text), question.hint_text].filter(Boolean).join('\n');
}

export function questionAnswerType(question: QuizQuestion, roundType: string): AnswerType {
  return question.answer_type || (roundType === 'track_vowels' ? 'track' : 'artist');
}

export function questionTiming(question?: QuizQuestion | null) {
  const guess = question?.guess_seconds ?? 30;
  const last = question?.last_seconds ?? 5;
  return { guess, last, total: guess + last };
}

const roundRules: Record<string, { name: string; instructions: string; label: string; symbol: string }> = {
  artist_by_track: {
    name: 'Кто звучит?',
    instructions: 'Прослушайте отрывок трека и назовите исполнителя.',
    label: 'На слух',
    symbol: '♫',
  },
  artist_by_cover: {
    name: 'Лицо альбома',
    instructions: 'Рассмотрите обложку альбома и назовите исполнителя, который его выпустил.',
    label: 'По обложке',
    symbol: '◉',
  },
  track_vowels: {
    name: 'Только гласные',
    instructions: 'Прослушайте отрывок и назовите трек. В подсказке пропущены согласные, а гласные показаны строчными буквами.',
    label: 'По гласным',
    symbol: 'А',
  },
  artist_by_logo: {
    name: 'Узнайте по изображению',
    instructions: 'Рассмотрите логотип или фотографию и назовите исполнителя.',
    label: 'По изображению',
    symbol: '✦',
  },
  artist_initial: {
    name: 'Первая буква',
    instructions: 'Послушайте трек и назовите исполнителя. Подсказка показывает первую букву на латинице и кириллице. В начале названия пропускается только артикль The.',
    label: 'По первой букве',
    symbol: 'Б',
  },
  artist_by_albums: {
    name: 'По списку альбомов',
    instructions: 'Назовите исполнителя, выпустившего эти альбомы.',
    label: 'По альбомам',
    symbol: '▤',
  },
  artist_cities: {
    name: 'Игра в города',
    instructions: 'Угадайте исполнителей по трекам. В латинской записи каждый следующий начинается с последней буквы предыдущего. Артикли The, A и An пропускаются.',
    label: 'Цепочка',
    symbol: '↪',
  },
  artist_growth: {
    name: 'На вырост',
    instructions: 'Угадайте исполнителей по трекам. В каждом следующем названии больше букв. Начальный артикль The, пробелы, цифры и знаки не считаются.',
    label: 'На вырост',
    symbol: '↗',
  },
  artist_alphabet: {
    name: 'Алфавит',
    instructions: 'Угадайте исполнителей по трекам. Первая буква каждого следующего названия идёт дальше по латинскому алфавиту.',
    label: 'Алфавит',
    symbol: 'A',
  },
};

export const roundOptions = Object.entries(roundRules).map(([value, rule]) => ({ value, label: rule.name }));

export const ruleFor = (type: string) => roundRules[type] ?? {
  name: 'Музыкальный раунд',
  instructions: 'Читайте задание и используйте подсказки, изображение и звук, если они есть.',
  label: 'Музыкальный раунд',
  symbol: '♪',
};
