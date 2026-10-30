import type { Course, LearningExercise, KnowledgeItem } from './domain'

const items: KnowledgeItem[] = [
  {
    id: 'tone-foundation-mnemonic',
    type: 'PHRASE',
    text: '番茄酱牛腩面不吃辣',
    jyutping: 'faan1 ke2 zoeng3 ngau4 naam5 min6 bat1 hek3 laat6',
    meaning: '这句短语包含六个舒声调示例，以及以 -p、-t、-k 收尾的入声音节。传统调类常称“九声六调”。课程内容待粤语母语者复核。',
    audioId: 'foundation.phrase',
  },
  { id: 'tone-foundation-1', type: 'WORD', text: '番', jyutping: 'faan1', meaning: '第 1 调示例：阴平，高而平。课程内容待粤语母语者复核。', audioId: 'foundation.tone.faan1' },
  { id: 'tone-foundation-2', type: 'WORD', text: '茄', jyutping: 'ke2', meaning: '第 2 调示例：阴上，由较低处上扬。课程内容待粤语母语者复核。', audioId: 'foundation.tone.ke2' },
  { id: 'tone-foundation-3', type: 'WORD', text: '酱', jyutping: 'zoeng3', meaning: '第 3 调示例：阴去，中音平调。课程内容待粤语母语者复核。', audioId: 'foundation.tone.zoeng3' },
  { id: 'tone-foundation-4', type: 'WORD', text: '牛', jyutping: 'ngau4', meaning: '第 4 调示例：阳平，低音起后下降。课程内容待粤语母语者复核。', audioId: 'foundation.tone.ngau4' },
  { id: 'tone-foundation-5', type: 'WORD', text: '腩', jyutping: 'naam5', meaning: '第 5 调示例：阳上，由低处上扬。课程内容待粤语母语者复核。', audioId: 'foundation.tone.naam5' },
  { id: 'tone-foundation-6', type: 'WORD', text: '面', jyutping: 'min6', meaning: '第 6 调示例：阳去，低音平调。课程内容待粤语母语者复核。', audioId: 'foundation.tone.min6' },
  { id: 'tone-foundation-entering-1', type: 'WORD', text: '不', jyutping: 'bat1', meaning: '阴入示例；以 -t 收尾，发音较短促。课程内容待粤语母语者复核。', audioId: 'foundation.tone.bat1' },
  { id: 'tone-foundation-entering-3', type: 'WORD', text: '吃', jyutping: 'hek3', meaning: '中入示例；以 -k 收尾，发音较短促。课程内容待粤语母语者复核。', audioId: 'foundation.tone.hek3' },
  { id: 'tone-foundation-entering-6', type: 'WORD', text: '辣', jyutping: 'laat6', meaning: '阳入示例；以 -t 收尾，发音较短促。课程内容待粤语母语者复核。', audioId: 'foundation.tone.laat6' },
  {
    id: 'tone-foundation-pair-hello',
    type: 'PHRASE',
    text: '你好',
    jyutping: 'nei5 hou2',
    meaning: '两个音节各自保留词语对应的调号；实际连读要按具体词语学习。课程内容待粤语母语者复核。',
    audioId: 'cantonese.v6.audio.lesson-01.hello',
  },
]

const intro = (id: string, knowledgeItemId: string, prompt: string): LearningExercise => ({
  id,
  type: 'INTRO',
  prompt,
  knowledgeItemId,
  knowledgeItemIds: [knowledgeItemId],
})

const choice = (
  id: string,
  prompt: string,
  knowledgeItemIds: string[],
  choices: { id: string; text: string }[],
  correctChoiceId: string,
  explanation: string,
): LearningExercise => ({
  id, type: 'CHOICE', prompt, knowledgeItemIds, choices, correctChoiceId, explanation,
})

const lessons = [
  {
    id: 'cantonese-foundation-tone-intro',
    title: '九声六调是什么',
    order: 1,
    estimatedMinutes: 4,
    exercises: [
      intro('tone-intro-teach-overview', 'tone-foundation-mnemonic', '先看九声六调的整体概念。'),
      intro('tone-intro-teach-tone', 'tone-foundation-1', '声调是音节中的音高走向；粤拼用数字标出调号。'),
      intro('tone-intro-teach-nine-six', 'tone-foundation-entering-1', '六个舒声调之外，传统调类还把短促的入声分成三类。'),
      intro('tone-intro-teach-contours', 'tone-foundation-2', '调值是描述音高走向的简写；图示只展示相对变化。'),
      choice('tone-intro-quiz-tone', '粤拼音节后的数字主要标记什么？', ['tone-foundation-1'], [
        { id: 'pitch', text: '声调类别与音高走向' },
        { id: 'length', text: '字的笔画数' },
        { id: 'meaning', text: '普通话声母' },
      ], 'pitch', '数字是粤拼的声调标记。'),
      choice('tone-intro-quiz-entering', '“九声六调”中的入声有什么常见特点？', ['tone-foundation-entering-1', 'tone-foundation-entering-3'], [
        { id: 'short', text: '常以 -p、-t 或 -k 收尾，发音较短促' },
        { id: 'silent', text: '不需要读出韵尾' },
        { id: 'extra-vowels', text: '一定多加一个元音' },
      ], 'short', '入声音节的塞音韵尾通常写作 -p、-t、-k。'),
    ],
  },
  {
    id: 'cantonese-foundation-six-tones',
    title: '六个舒声调',
    order: 2,
    estimatedMinutes: 4,
    exercises: [
      intro('six-tones-1', 'tone-foundation-1', '第 1 调：阴平，高而平。'),
      intro('six-tones-2', 'tone-foundation-2', '第 2 调：阴上，由较低处上扬。'),
      intro('six-tones-3', 'tone-foundation-3', '第 3 调：阴去，中音平调。'),
      intro('six-tones-4', 'tone-foundation-4', '第 4 调：阳平，低音起后下降。'),
      intro('six-tones-5', 'tone-foundation-5', '第 5 调：阳上，由低处上扬。'),
      intro('six-tones-6', 'tone-foundation-6', '第 6 调：阳去，低音平调。'),
      choice('six-tones-quiz-rising', '哪两个示例的调值描述包含上扬？', ['tone-foundation-2', 'tone-foundation-5'], [
        { id: '2-5', text: '第 2 调和第 5 调' },
        { id: '1-3', text: '第 1 调和第 3 调' },
        { id: '3-6', text: '第 3 调和第 6 调' },
      ], '2-5', '按本课示意，2、5 调均表现为上扬。'),
    ],
  },
  {
    id: 'cantonese-foundation-entering-tones',
    title: '三个入声',
    order: 3,
    estimatedMinutes: 3,
    exercises: [
      intro('entering-tone-1', 'tone-foundation-entering-1', '“不 bat1”以 -t 收尾，示范阴入。'),
      intro('entering-tone-2', 'tone-foundation-entering-3', '“吃 hek3”以 -k 收尾，示范中入。'),
      intro('entering-tone-3', 'tone-foundation-entering-6', '“辣 laat6”以 -t 收尾，示范阳入。'),
      intro('entering-tone-summary', 'tone-foundation-mnemonic', '六个舒声调加上三类入声，是传统“九声六调”说法的来源。'),
      choice('entering-tone-quiz-p', '以下哪组是常见入声韵尾？', ['tone-foundation-entering-1'], [
        { id: 'ptk', text: '-p、-t、-k' },
        { id: 'mng', text: '-m、-n、-ng' },
        { id: 'yw', text: '-y、-w' },
      ], 'ptk', '入声韵尾为塞音 -p、-t、-k。'),
      choice('entering-tone-quiz-nine', '为什么传统上会说“九声六调”？', ['tone-foundation-mnemonic'], [
        { id: 'classes', text: '六个舒声调之外，入声另分三类' },
        { id: 'letters', text: '粤拼有九个字母' },
        { id: 'languages', text: '粤语有九种方言' },
      ], 'classes', '“九声”按传统调类计数；“六调”指常用的六个调号体系。'),
    ],
  },
  {
    id: 'cantonese-foundation-listening',
    title: '听辨九声六调',
    order: 4,
    estimatedMinutes: 4,
    exercises: [
      intro('listening-teach', 'tone-foundation-mnemonic', '先按粤拼调号看示例，再听相应音节；本课音频仍待人工审核。'),
      ...(['1', '2', '3', '4', '5', '6'] as const).map((tone) => ({
        id: 'listening-tone-' + tone,
        type: 'LISTEN_CHOICE' as const,
        prompt: '听完后，选择与粤拼调号 ' + tone + ' 对应的示例。',
        audioId: 'foundation.tone.' + ({ '1': 'faan1', '2': 'ke2', '3': 'zoeng3', '4': 'ngau4', '5': 'naam5', '6': 'min6' }[tone]),
        knowledgeItemIds: ['tone-foundation-' + tone],
        choices: [
          { id: 'current-tone', text: '第 ' + tone + ' 调示例：' + ({ '1': '番', '2': '茄', '3': '酱', '4': '牛', '5': '腩', '6': '面' }[tone]) },
          { id: 'entering', text: '三个入声示例' },
          { id: 'other', text: '另一调类' },
        ],
        correctChoiceId: 'current-tone',
        explanation: '音频对应本课列出的示例；录音质量仍待人工复核。',
      })),
    ],
  },
  {
    id: 'cantonese-foundation-tone-pairs',
    title: '声调组合',
    order: 5,
    estimatedMinutes: 3,
    exercises: [
      intro('tone-pairs-hello', 'tone-foundation-pair-hello', '“你好 nei5 hou2”包含两个音节，各有自己的调号。'),
      intro('tone-pairs-first-syllable', 'tone-foundation-pair-hello', '先逐个音节读出粤拼，再把两个音节连起来。'),
      intro('tone-pairs-tone-mark', 'tone-foundation-pair-hello', '词语的调号属于各自音节；本课示例保留原有粤拼标记。'),
      intro('tone-pairs-reading', 'tone-foundation-pair-hello', '练习时先读“你 nei5”，再读“好 hou2”，最后连读。'),
      choice('tone-pairs-quiz-first', '“你好 nei5 hou2”的第一个音节标作第几调？', ['tone-foundation-pair-hello'], [
        { id: 'tone-5', text: '第 5 调' },
        { id: 'tone-2', text: '第 2 调' },
        { id: 'tone-6', text: '第 6 调' },
      ], 'tone-5', '“你”在本例的粤拼中标作 nei5。'),
      choice('tone-pairs-quiz-second', '同一句中“好 hou2”的调号是什么？', ['tone-foundation-pair-hello'], [
        { id: 'tone-2', text: '第 2 调' },
        { id: 'tone-5', text: '第 5 调' },
        { id: 'tone-4', text: '第 4 调' },
      ], 'tone-2', '“好”在本例的粤拼中标作 hou2。'),
    ],
  },
  {
    id: 'cantonese-foundation-review',
    title: '发音综合练习',
    order: 6,
    estimatedMinutes: 4,
    exercises: [
      intro('tone-review-six', 'tone-foundation-1', '综合复习：先认出六个舒声调的调号和音高走向。'),
      intro('tone-review-entering-intro', 'tone-foundation-entering-3', '再认入声音节的 -p、-t、-k 收尾线索。'),
      intro('tone-review-system-intro', 'tone-foundation-mnemonic', '最后把六调与三类入声放回“九声六调”的框架。'),
      {
        id: 'tone-review-match',
        type: 'MATCH',
        prompt: '把调号和本课的调类描述配起来。',
        knowledgeItemIds: ['tone-foundation-1', 'tone-foundation-2', 'tone-foundation-3', 'tone-foundation-4', 'tone-foundation-5', 'tone-foundation-6'],
        pairs: [
          { id: 'one', left: '1', right: '阴平 · 高而平' },
          { id: 'two', left: '2', right: '阴上 · 上扬' },
          { id: 'three', left: '3', right: '阴去 · 中平' },
          { id: 'four', left: '4', right: '阳平 · 低起后降' },
          { id: 'five', left: '5', right: '阳上 · 低起上扬' },
          { id: 'six', left: '6', right: '阳去 · 低平' },
        ],
        explanation: '这是便于入门的相对音高示意，实际音高会随说话人和语流变化。',
      },
      choice('tone-review-entering', '入声音节常见的韵尾是哪一组？', ['tone-foundation-entering-1', 'tone-foundation-entering-3', 'tone-foundation-entering-6'], [
        { id: 'stops', text: '-p、-t、-k' },
        { id: 'nasals', text: '-m、-n、-ng' },
        { id: 'vowels', text: '-a、-e、-o' },
      ], 'stops', '三个塞音韵尾是入声的重要识别线索。'),
      choice('tone-review-six-nine', '“九声六调”可以怎样理解？', ['tone-foundation-mnemonic'], [
        { id: 'six-three', text: '六个舒声调，加上三类入声' },
        { id: 'nine-contours', text: '九条完全不同的音高曲线' },
        { id: 'nine-letters', text: '九种粤拼字母' },
      ], 'six-three', '入声三类与六个调号的说法并存，因此常称“九声六调”。'),
    ],
  },
] as const

export const CANTONESE_BEGINNER_COURSE: Course = {
  id: 'cantonese-foundation-v1',
  title: '粤语入门',
  subtitle: '先学九声六调，再开始日常表达',
  type: 'LIFE_CANTONESE',
  contentStatus: 'CONTENT_REVIEW_REQUIRED',
  knowledgeItems: items,
  units: [
    {
      id: 'cantonese-foundation-unit-01',
      title: '发音基础',
      order: 1,
      lessons: lessons as unknown as Course['units'][number]['lessons'],
    },
  ],
}

export const CANTONESE_FOUNDATION_LESSON_IDS = lessons.map((lesson) => lesson.id)
export const CANTONESE_FOUNDATION_CONTENT_STATUS = 'CONTENT_REVIEW_REQUIRED' as const
