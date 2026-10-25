import type { Course, LearningExercise } from './domain'

const l1 = [
  { id: 'l1-intro-hello', type: 'INTRO', prompt: '先认识一句问候。', knowledgeItemIds: ['greeting_hello'], knowledgeItemId: 'greeting_hello' },
  { id: 'l1-intro-morning', type: 'INTRO', prompt: '早上见面，可以这样打招呼。', knowledgeItemIds: ['greeting_morning'], knowledgeItemId: 'greeting_morning' },
  { id: 'l1-choice-morning', type: 'CHOICE', prompt: '「早晨」是什么意思？', knowledgeItemIds: ['greeting_morning'], choices: [{ id: 'night', text: '晚安' }, { id: 'morning', text: '早上好' }, { id: 'thanks', text: '谢谢' }, { id: 'bye', text: '再见' }], correctChoiceId: 'morning', explanation: '「早晨」是粤语里常见的早上问候。' },
  { id: 'l1-match-greetings', type: 'MATCH', prompt: '把问候语和粤拼配起来。', knowledgeItemIds: ['greeting_hello', 'greeting_morning', 'greeting_bye'], pairs: [{ id: 'hello', left: '你好', right: 'nei5 hou2' }, { id: 'morning', left: '早晨', right: 'zou2 san4' }, { id: 'bye', left: '拜拜', right: 'baai1 baai3' }] },
  { id: 'l1-order-hello', type: 'ORDER', prompt: '把字排成「你好」。', knowledgeItemIds: ['greeting_hello'], tokens: [{ id: 'good', text: '好' }, { id: 'you', text: '你' }], answerTokenIds: ['you', 'good'] },
  { id: 'l1-intro-bye', type: 'INTRO', prompt: '分别的时候，也可以说这句。', knowledgeItemIds: ['greeting_bye'], knowledgeItemId: 'greeting_bye' },
  { id: 'l1-choice-greeting', type: 'CHOICE', prompt: '早上见到朋友，哪句最合适？', knowledgeItemIds: ['greeting_morning'], choices: [{ id: 'morning', text: '早晨' }, { id: 'bye', text: '拜拜' }, { id: 'night', text: '晚安' }, { id: 'name', text: '你叫咩名呀？' }], correctChoiceId: 'morning' },
] satisfies LearningExercise[]

const l2 = [
  { id: 'l2-intro-i', type: 'INTRO', prompt: '「我」指说话的人自己。', knowledgeItemIds: ['pronoun_i'], knowledgeItemId: 'pronoun_i' },
  { id: 'l2-intro-you', type: 'INTRO', prompt: '面对对方时，用「你」。', knowledgeItemIds: ['pronoun_you'], knowledgeItemId: 'pronoun_you' },
  { id: 'l2-intro-he', type: 'INTRO', prompt: '说到另一位人，可以用「佢」。', knowledgeItemIds: ['pronoun_he'], knowledgeItemId: 'pronoun_he' },
  { id: 'l2-choice-he', type: 'CHOICE', prompt: '「佢」通常指谁？', knowledgeItemIds: ['pronoun_he'], choices: [{ id: 'speaker', text: '我自己' }, { id: 'listener', text: '正在听的人' }, { id: 'other', text: '他 / 她' }, { id: 'group', text: '我们' }], correctChoiceId: 'other', explanation: '粤语「佢」不区分中文书写里的“他”和“她”。' },
  { id: 'l2-match-pronouns', type: 'MATCH', prompt: '把人称和粤拼配起来。', knowledgeItemIds: ['pronoun_i', 'pronoun_you', 'pronoun_he'], pairs: [{ id: 'i', left: '我', right: 'ngo5' }, { id: 'you', left: '你', right: 'nei5' }, { id: 'he', left: '佢', right: 'keoi5' }] },
  { id: 'l2-intro-you-plural', type: 'INTRO', prompt: '在「你」后加「哋」，可以表示你们。', knowledgeItemIds: ['pronoun_you_plural'], knowledgeItemId: 'pronoun_you_plural' },
  { id: 'l2-choice-you-plural', type: 'CHOICE', prompt: '「你哋」是什么意思？', knowledgeItemIds: ['pronoun_you_plural'], choices: [{ id: 'you', text: '你' }, { id: 'you-plural', text: '你们' }, { id: 'they', text: '他们' }, { id: 'me', text: '我' }], correctChoiceId: 'you-plural' },
] satisfies LearningExercise[]

const l3 = [
  { id: 'l3-intro-name', type: 'INTRO', prompt: '介绍自己的名字，可以这样说。', knowledgeItemIds: ['phrase_my_name'], knowledgeItemId: 'phrase_my_name' },
  { id: 'l3-intro-ask-name', type: 'INTRO', prompt: '想问对方叫什么，可以这样问。', knowledgeItemIds: ['phrase_ask_name'], knowledgeItemId: 'phrase_ask_name' },
  { id: 'l3-choice-ask-name', type: 'CHOICE', prompt: '「你叫咩名呀？」是什么意思？', knowledgeItemIds: ['phrase_ask_name'], choices: [{ id: 'where', text: '你在哪里？' }, { id: 'name', text: '你叫什么名字？' }, { id: 'eat', text: '吃饭了吗？' }, { id: 'hello', text: '早上好。' }], correctChoiceId: 'name', explanation: '「咩」是口语里的“什么”，“名”是名字。' },
  { id: 'l3-match-words', type: 'MATCH', prompt: '把粤语词和普通话意思配起来。', knowledgeItemIds: ['word_what', 'word_name'], pairs: [{ id: 'what', left: '咩', right: '什么' }, { id: 'name', left: '名', right: '名字' }] },
  { id: 'l3-order-name', type: 'ORDER', prompt: '把词语排成「我叫小明。」', knowledgeItemIds: ['phrase_my_name'], tokens: [{ id: 'ming', text: '小明。' }, { id: 'call', text: '叫' }, { id: 'i', text: '我' }], answerTokenIds: ['i', 'call', 'ming'] },
  { id: 'l3-choice-response', type: 'CHOICE', prompt: '有人问「你叫咩名呀？」，哪句可以回答自己的名字？', knowledgeItemIds: ['phrase_my_name', 'phrase_ask_name'], choices: [{ id: 'answer', text: '我叫小明。' }, { id: 'greeting', text: '早晨。' }, { id: 'bye', text: '拜拜。' }, { id: 'question', text: '你叫咩名呀？' }], correctChoiceId: 'answer' },
  { id: 'l3-intro-you-then', type: 'INTRO', prompt: '回答之后，可以再把问题交给对方。', knowledgeItemIds: ['phrase_you-then'], knowledgeItemId: 'phrase_you-then' },
] satisfies LearningExercise[]

const l4 = [
  { id: 'l4-intro-is', type: 'INTRO', prompt: '「係」可以表示“是 / 对”。', knowledgeItemIds: ['grammar_is'], knowledgeItemId: 'grammar_is' },
  { id: 'l4-intro-not', type: 'INTRO', prompt: '在判断句里，「唔係」表示“不是”。', knowledgeItemIds: ['grammar_is_not'], knowledgeItemId: 'grammar_is_not' },
  { id: 'l4-intro-is-question', type: 'INTRO', prompt: '「係咪」常用来问“是不是”。', knowledgeItemIds: ['grammar_is_question'], knowledgeItemId: 'grammar_is_question' },
  { id: 'l4-choice-not', type: 'CHOICE', prompt: '「唔係」是什么意思？', knowledgeItemIds: ['grammar_is_not'], choices: [{ id: 'is', text: '是' }, { id: 'not', text: '不是' }, { id: 'who', text: '谁' }, { id: 'where', text: '哪里' }], correctChoiceId: 'not' },
  { id: 'l4-match-forms', type: 'MATCH', prompt: '把说法和意思配起来。', knowledgeItemIds: ['grammar_is', 'grammar_is_not', 'grammar_is_question'], pairs: [{ id: 'is', left: '係', right: '是 / 对' }, { id: 'not', left: '唔係', right: '不是' }, { id: 'question', left: '係咪', right: '是不是' }] },
  { id: 'l4-order-sentence', type: 'ORDER', prompt: '把词语排成「我唔係小明。」', knowledgeItemIds: ['phrase_not_xiaoming'], tokens: [{ id: 'ming', text: '小明。' }, { id: 'not', text: '唔係' }, { id: 'i', text: '我' }], answerTokenIds: ['i', 'not', 'ming'] },
  { id: 'l4-choice-question', type: 'CHOICE', prompt: '听到「你係咪小明呀？」，回答“是”，可以选哪句？', knowledgeItemIds: ['phrase_is_xiaoming', 'grammar_is'], choices: [{ id: 'yes', text: '係。' }, { id: 'bye', text: '拜拜。' }, { id: 'ask-name', text: '你叫咩名呀？' }, { id: 'morning', text: '早晨。' }], correctChoiceId: 'yes' },
] satisfies LearningExercise[]

const l5 = [
  { id: 'l5-choice-morning', type: 'CHOICE', prompt: '早上见面时，哪句是常见问候？', knowledgeItemIds: ['greeting_morning'], choices: [{ id: 'morning', text: '早晨' }, { id: 'not', text: '唔係' }, { id: 'name', text: '我叫小明。' }, { id: 'you', text: '你哋' }], correctChoiceId: 'morning' },
  { id: 'l5-match-greetings', type: 'MATCH', prompt: '再配一次问候语和粤拼。', knowledgeItemIds: ['greeting_hello', 'greeting_morning', 'greeting_bye'], pairs: [{ id: 'hello', left: '你好', right: 'nei5 hou2' }, { id: 'morning', left: '早晨', right: 'zou2 san4' }, { id: 'bye', left: '拜拜', right: 'baai1 baai3' }] },
  { id: 'l5-order-hello', type: 'ORDER', prompt: '把字排成「你好」。', knowledgeItemIds: ['greeting_hello'], tokens: [{ id: 'good', text: '好' }, { id: 'you', text: '你' }], answerTokenIds: ['you', 'good'] },
  { id: 'l5-choice-pronoun', type: 'CHOICE', prompt: '「佢」指的是谁？', knowledgeItemIds: ['pronoun_he'], choices: [{ id: 'i', text: '我' }, { id: 'you', text: '你' }, { id: 'he', text: '他 / 她' }, { id: 'you-plural', text: '你们' }], correctChoiceId: 'he' },
  { id: 'l5-match-pronouns', type: 'MATCH', prompt: '再配一次人称和粤拼。', knowledgeItemIds: ['pronoun_i', 'pronoun_you', 'pronoun_he'], pairs: [{ id: 'i', left: '我', right: 'ngo5' }, { id: 'you', left: '你', right: 'nei5' }, { id: 'he', left: '佢', right: 'keoi5' }] },
  { id: 'l5-order-name', type: 'ORDER', prompt: '把词语排成「我叫小明。」', knowledgeItemIds: ['phrase_my_name'], tokens: [{ id: 'ming', text: '小明。' }, { id: 'call', text: '叫' }, { id: 'i', text: '我' }], answerTokenIds: ['i', 'call', 'ming'] },
  { id: 'l5-choice-is-question', type: 'CHOICE', prompt: '「係咪」最接近哪个意思？', knowledgeItemIds: ['grammar_is_question'], choices: [{ id: 'is', text: '是' }, { id: 'not', text: '不是' }, { id: 'whether', text: '是不是' }, { id: 'bye', text: '再见' }], correctChoiceId: 'whether' },
  { id: 'l5-choice-answer', type: 'CHOICE', prompt: '有人确认「你係咪小明呀？」，回答“是”可以说什么？', knowledgeItemIds: ['phrase_is_xiaoming', 'grammar_is'], choices: [{ id: 'yes', text: '係，我係小明。' }, { id: 'no', text: '早晨。' }, { id: 'bye', text: '拜拜。' }, { id: 'question', text: '你叫咩名呀？' }], correctChoiceId: 'yes' },
] satisfies LearningExercise[]

export const CANTONESE_LEGACY_LIFE_COURSE: Course = {
  id: 'cantonese-beginner-life',
  title: '粤语入门',
  subtitle: '生活里常用的几句话',
  type: 'LIFE_CANTONESE',
  contentStatus: 'CONTENT_REVIEW_REQUIRED',
  knowledgeItems: [
    { id: 'greeting_hello', type: 'WORD', text: '你好', jyutping: 'nei5 hou2', meaning: '你好；日常见面的问候语。', audioId: 'life.greeting.hello' },
    { id: 'greeting_morning', type: 'WORD', text: '早晨', jyutping: 'zou2 san4', meaning: '早上好 / 早安。', audioId: 'life.greeting.morning' },
    { id: 'greeting_bye', type: 'WORD', text: '拜拜', jyutping: 'baai1 baai3', meaning: '再见；口语告别。', audioId: 'life.greeting.bye' },
    { id: 'pronoun_i', type: 'WORD', text: '我', jyutping: 'ngo5', meaning: '说话的人自己。', audioId: 'life.pronoun.i' },
    { id: 'pronoun_you', type: 'WORD', text: '你', jyutping: 'nei5', meaning: '正在交谈的对方。', audioId: 'life.pronoun.you' },
    { id: 'pronoun_he', type: 'WORD', text: '佢', jyutping: 'keoi5', meaning: '他 / 她；粤语书写不区分这两个“他”。', audioId: 'life.pronoun.he' },
    { id: 'pronoun_you_plural', type: 'WORD', text: '你哋', jyutping: 'nei5 dei6', meaning: '你们。', audioId: 'life.pronoun.you-plural' },
    { id: 'phrase_my_name', type: 'PHRASE', text: '我叫小明。', jyutping: 'ngo5 giu3 siu2 ming4', meaning: '我的名字是小明。', audioId: 'life.introduction.my-name' },
    { id: 'phrase_ask_name', type: 'PHRASE', text: '你叫咩名呀？', jyutping: 'nei5 giu3 me1 meng2 aa3', meaning: '你叫什么名字？（自然口语问法）', audioId: 'life.introduction.ask-name' },
    { id: 'word_what', type: 'WORD', text: '咩', jyutping: 'me1', meaning: '什么；常见口语用法。', audioId: 'life.introduction.what' },
    { id: 'word_name', type: 'WORD', text: '名', jyutping: 'meng2', meaning: '名字 / 名称。', audioId: 'life.introduction.name' },
    { id: 'phrase_you-then', type: 'PHRASE', text: '你呢？', jyutping: 'nei5 ne1', meaning: '你呢？ / 那你呢？', audioId: 'life.introduction.you-then' },
    { id: 'grammar_is', type: 'GRAMMAR', text: '係', jyutping: 'hai6', meaning: '是 / 对；用于判断或确认。', audioId: 'life.confirmation.is' },
    { id: 'grammar_is_not', type: 'GRAMMAR', text: '唔係', jyutping: 'm4 hai6', meaning: '不是。', audioId: 'life.confirmation.is-not' },
    { id: 'grammar_is_question', type: 'GRAMMAR', text: '係咪', jyutping: 'hai6 mai6', meaning: '是不是；常用于是非问句。', audioId: 'life.confirmation.is-question' },
    { id: 'phrase_is_xiaoming', type: 'PHRASE', text: '你係咪小明呀？', jyutping: 'nei5 hai6 mai6 siu2 ming4 aa3', meaning: '你是小明吗？', audioId: 'life.confirmation.ask-xiaoming' },
    { id: 'phrase_not_xiaoming', type: 'PHRASE', text: '我唔係小明。', jyutping: 'ngo5 m4 hai6 siu2 ming4', meaning: '我不是小明。', audioId: 'life.confirmation.not-xiaoming' },
    { id: 'phrase_i_am_xiaoming', type: 'PHRASE', text: '我係小明。', jyutping: 'ngo5 hai6 siu2 ming4', meaning: '我是小明。', audioId: 'life.confirmation.i-am-xiaoming' },
  ],
  units: [
    {
      id: 'unit-01-first-cantonese',
      title: '第一次讲粤语',
      order: 1,
      lessons: [
        { id: 'lesson-01-hello', title: '你好', order: 1, estimatedMinutes: 3, exercises: l1 },
        { id: 'lesson-02-pronouns', title: '我、你、佢', order: 2, estimatedMinutes: 4, exercises: l2 },
        { id: 'lesson-03-my-name', title: '我叫……', order: 3, estimatedMinutes: 4, exercises: l3 },
        { id: 'lesson-04-is-or-not', title: '係 / 唔係', order: 4, estimatedMinutes: 4, exercises: l4 },
        { id: 'lesson-05-review', title: '综合复习', order: 5, estimatedMinutes: 4, exercises: l5 },
      ],
    },
  ],
}

// Restore the course structure that existed before the beta flow split the
// Foundation lesson from the five original life-language lessons. The course
// screen presents Foundation first, then these five lessons under one course ID.
export const CANTONESE_BEGINNER_COURSE: Course = CANTONESE_LEGACY_LIFE_COURSE
