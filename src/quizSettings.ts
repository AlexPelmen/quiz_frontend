export type Order = 'one-by-one' | 'shuffle-even' | 'blocks' | 'shuffle' | 'random';
export type TagScope = 'artist' | 'material';
export type Tags = { in?: string[]; ex?: string[] };
type Timing = { guess?: number; last?: number };
type ReleaseYear = { s?: number; t?: number };

export type QuestionSettings = {
  prompt?: string;
  desc?: string;
  timing?: Timing;
  year?: ReleaseYear;
  tags?: Tags;
  tag_scope?: TagScope;
  ask?: string;
  answer?: string;
  tip?: string;
  difficulty?: string;
  snake_rule?: boolean;
  stairs_rule?: boolean;
  alphabet_rule?: boolean;
};

export type Variant = QuestionSettings & { count?: number; probability?: number; posibility?: number };
export type Selection = { id: string; name: string; shuffling: Order; tag_scope: TagScope; maps: Variant[] };
export type Round = {
  id: string; name: string; desc?: string; question_num: number; defaults: QuestionSettings; selection_id: string;
};
type SavedRound = Omit<Partial<Round>, 'id'> & QuestionSettings & { maps?: Variant[] | null; shuffling?: Order };
export type QuizSettings = {
  name?: string; description?: string; desc?: string; artist_tag?: string; difficulty?: string;
  defaults?: QuestionSettings; maps?: Variant[] | null; shuffling?: Order;
  choose_tags_on_launch?: boolean; rounds: SavedRound[]; selections?: Selection[];
};
export type QuizTemplate = { id: string; name: string; settings: QuizSettings };
export type QuizDraft = {
  name: string; description: string; difficulty: string; artist_tag?: string; rounds: Round[]; selections: Selection[];
};
export type TagOptions = { value: string; label: string }[];

export function newRound(selectionId: string): Round {
  return { id: crypto.randomUUID(), name: 'Угадай исполнителя', question_num: 10, defaults: {}, selection_id: selectionId };
}

export function newSelection(name = 'Новая подборка'): Selection {
  return { id: crypto.randomUUID(), name, tag_scope: 'artist', shuffling: 'one-by-one', maps: [{ tags: {} }] };
}

function mergeSettings(base: QuestionSettings, update?: QuestionSettings): QuestionSettings {
  if (!update) return base;
  const { desc, ...fields } = update;
  return {
    ...base, ...fields,
    prompt: fields.prompt ?? desc ?? base.prompt,
    timing: base.timing || fields.timing ? { ...base.timing, ...fields.timing } : undefined,
  };
}

export function editQuiz(settings?: QuizSettings, fallbackName = ''): QuizDraft {
  if (!settings) {
    const selection = newSelection('Вся музыка');
    return { name: '', description: '', difficulty: 'medium', rounds: [newRound(selection.id)], selections: [selection] };
  }
  const selections = (settings.selections ?? []).map(selection => ({
    ...selection,
    shuffling: selection.shuffling || 'one-by-one',
    tag_scope: selection.tag_scope || 'material',
  }));
  const imported = new Map<string, Selection>();
  const rounds = settings.rounds.map((entry, index): Round => {
    const { name, desc, question_num, defaults, maps, shuffling, selection_id, ...direct } = entry;
    const { tags, tag_scope, ...questions } = mergeSettings(mergeSettings(mergeSettings({}, settings.defaults), direct), defaults);
    let selection = selections.find(item => item.id === selection_id);
    const shared = selection !== undefined;
    if (!selection) {
      const source = maps ?? settings.maps;
      const mapsWithTags = (source?.length ? source : [{}]).map(variant => ({ ...variant, tags: variant.tags ?? tags ?? {} }));
      const order = shuffling || settings.shuffling || 'one-by-one';
      const scope = tag_scope || 'material';
      const signature = JSON.stringify([order, scope, mapsWithTags]);
      selection = imported.get(signature);
      if (!selection) {
        const unfiltered = mapsWithTags.length === 1 && !mapsWithTags[0].tags.in?.length && !mapsWithTags[0].tags.ex?.length;
        selection = { ...newSelection(unfiltered ? 'Вся музыка' : `Подборка ${selections.length + 1}`),
          shuffling: order, tag_scope: scope, maps: mapsWithTags };
        imported.set(signature, selection);
        selections.push(selection);
      }
    }
    return {
      id: crypto.randomUUID(), name: name || `Раунд ${index + 1}`, desc,
      question_num: question_num ?? 10, defaults: shared ? { ...questions, tags, tag_scope } : questions, selection_id: selection.id,
    };
  });
  return {
    name: settings.name?.trim() || fallbackName, description: settings.description ?? settings.desc ?? '',
    difficulty: settings.difficulty || 'medium', artist_tag: settings.artist_tag, rounds, selections,
  };
}

export function packSettings(draft: QuizDraft, chooseTags = false): QuizSettings {
  return {
    name: draft.name.trim(), description: draft.description, difficulty: draft.difficulty,
    artist_tag: draft.artist_tag, choose_tags_on_launch: chooseTags || undefined,
    selections: draft.selections, rounds: draft.rounds.map(({ name, desc, question_num, defaults, selection_id }) => ({
      name, desc, question_num, defaults, selection_id,
    })),
  };
}

export function packBody(settings: object, cover?: File) {
  if (!cover) return settings;
  const data = new FormData();
  data.append('pack', JSON.stringify(settings));
  data.append('cover', cover);
  return data;
}

export function getCover(files: { originFileObj?: File }[]) {
  return files[0]?.originFileObj;
}

export function variantCount(round: Round, selection: Selection, index: number) {
  if (selection.shuffling === 'random') return undefined;
  if (selection.shuffling === 'shuffle') return selection.maps[index].count ?? 0;
  return Math.floor(round.question_num / selection.maps.length) + Number(index < round.question_num % selection.maps.length);
}
