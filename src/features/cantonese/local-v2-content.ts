import type { CantoneseCourseSnapshot } from "./server-course"

export const CANTONESE_V2_LOCAL_METADATA = {
  contentBaselineSha: "2f1846ebcf94a3e3002aa33ba152a04d6912cab5",
  contentSnapshotSha256: "d4d06f8869d531feb2547f925ee9a335360033e28e19f01b0052f3d810eab1ab",
  contentApproval: "CONTENT_APPROVED",
  publicationApproved: false,
  sourceCopyrightApproved: false,
  audioApproved: false,
  audioQa: "PENDING_HUMAN_AUDIO_QA",
  audioSlotTotal: 126,
} as const

export const LOCAL_CANTONESE_V2_FOUNDATION = {
  "id": "foundation.nine-tones",
  "title": "發音基礎 · 九聲六調",
  "canonicalProductName": "番茄酱牛腩面不吃辣",
  "contentApproval": "CONTENT_APPROVED",
  "publicationApproved": false,
  "sourceCopyrightApproved": false,
  "audioApproved": false,
  "tones": [
    {
      "id": "cantonese.v6.content.foundation.nine-tones.faan1",
      "text": "番",
      "jyutping": "faan1",
      "tone": 1,
      "category": "陰平",
      "audioId": "foundation.tone.faan1",
      "enteringTone": false
    },
    {
      "id": "cantonese.v6.content.foundation.nine-tones.ke2",
      "text": "茄",
      "jyutping": "ke2",
      "tone": 2,
      "category": "陰上",
      "audioId": "foundation.tone.ke2",
      "enteringTone": false
    },
    {
      "id": "cantonese.v6.content.foundation.nine-tones.zoeng3",
      "text": "酱",
      "jyutping": "zoeng3",
      "tone": 3,
      "category": "陰去",
      "audioId": "foundation.tone.zoeng3",
      "enteringTone": false
    },
    {
      "id": "cantonese.v6.content.foundation.nine-tones.ngau4",
      "text": "牛",
      "jyutping": "ngau4",
      "tone": 4,
      "category": "陽平",
      "audioId": "foundation.tone.ngau4",
      "enteringTone": false
    },
    {
      "id": "cantonese.v6.content.foundation.nine-tones.naam5",
      "text": "腩",
      "jyutping": "naam5",
      "tone": 5,
      "category": "陽上",
      "audioId": "foundation.tone.naam5",
      "enteringTone": false
    },
    {
      "id": "cantonese.v6.content.foundation.nine-tones.min6",
      "text": "面",
      "jyutping": "min6",
      "tone": 6,
      "category": "陽去",
      "audioId": "foundation.tone.min6",
      "enteringTone": false
    },
    {
      "id": "cantonese.v6.content.foundation.nine-tones.bat1",
      "text": "不",
      "jyutping": "bat1",
      "tone": 1,
      "category": "陰入",
      "audioId": "foundation.tone.bat1",
      "enteringTone": true
    },
    {
      "id": "cantonese.v6.content.foundation.nine-tones.hek3",
      "text": "吃",
      "jyutping": "hek3",
      "tone": 3,
      "category": "中入",
      "audioId": "foundation.tone.hek3",
      "enteringTone": true
    },
    {
      "id": "cantonese.v6.content.foundation.nine-tones.laat6",
      "text": "辣",
      "jyutping": "laat6",
      "tone": 6,
      "category": "陽入",
      "audioId": "foundation.tone.laat6",
      "enteringTone": true
    }
  ],
  "phrase": {
    "id": "cantonese.v6.content.foundation.nine-tones.phrase",
    "text": "番茄酱牛腩面不吃辣",
    "jyutping": "faan1 ke2 zoeng3 ngau4 naam5 min6 bat1 hek3 laat6",
    "meaning": "九聲六調記憶句；不是功能正式名稱。",
    "audioId": "foundation.phrase"
  },
  "questions": [
    {
      "id": "foundation.nine-tones.quiz.01",
      "type": "SINGLE_SELECT",
      "prompt": "「茄 ke2」是第几声？",
      "options": [
        "1",
        "2",
        "3",
        "4"
      ],
      "answer": "2",
      "explanation": "ke2 是第二声 · 阴上。",
      "audioId": null
    },
    {
      "id": "foundation.nine-tones.quiz.02",
      "type": "SINGLE_SELECT",
      "prompt": "「吃 hek3」属于哪一种入声？",
      "options": [
        "阴入",
        "中入",
        "阳入"
      ],
      "answer": "中入",
      "explanation": "hek3 以 -k 收尾，属于中入；粤拼仍写 3。",
      "audioId": null
    },
    {
      "id": "foundation.nine-tones.quiz.03",
      "type": "LISTENING",
      "prompt": "听发音，选出声调。",
      "options": [
        "3",
        "4",
        "5",
        "6"
      ],
      "answer": "4",
      "explanation": "牛 ngau4 是第四声 · 阳平。",
      "audioId": "foundation.tone.ngau4"
    }
  ]
} as const

export const LOCAL_CANTONESE_V2_COURSE: CantoneseCourseSnapshot = {
  source: "LOCAL_BUNDLED_V2",
  approvedOnly: false,
  code: "LOCAL_BUNDLED_V2",
  lessons: [
  {
    "id": "lesson-01",
    "lessonNumber": 1,
    "title": "你好",
    "subtitle": "初次见面，从简单问候开始",
    "description": "认识你好、早晨和拜拜，并在简单场景中辨认文字与粤拼。",
    "sortOrder": 1,
    "prerequisiteLessonId": null,
    "readiness": "READY",
    "assessmentAvailability": "READY",
    "questionCount": 6,
    "approvedQuestionCount": 6,
    "content": [
      {
        "id": "cantonese.v6.content.lesson-01.hello",
        "lessonId": "lesson-01",
        "stageId": "cantonese-life-01",
        "stepId": "lesson-01.hello",
        "section": "01-問候",
        "sortOrder": 0,
        "title": "你好",
        "body": "认识一句日常见面时可以使用的问候语。",
        "contentType": "WORD",
        "displayText": "你好",
        "jyutping": "nei5 hou2",
        "translation": "你好；日常见面的问候语。",
        "explanation": "认识一句日常见面时可以使用的问候语。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-01.hello",
        "requiresAudio": true,
        "requiresSpeaking": false
      },
      {
        "id": "cantonese.v6.content.lesson-01.morning",
        "lessonId": "lesson-01",
        "stageId": "cantonese-life-01",
        "stepId": "lesson-01.morning",
        "section": "01-問候",
        "sortOrder": 1,
        "title": "早晨",
        "body": "早上见面时可以使用的简短问候。",
        "contentType": "WORD",
        "displayText": "早晨",
        "jyutping": "zou2 san4",
        "translation": "早上好 / 早安。",
        "explanation": "早上见面时可以使用的简短问候。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-01.morning",
        "requiresAudio": true,
        "requiresSpeaking": false
      },
      {
        "id": "cantonese.v6.content.lesson-01.bye",
        "lessonId": "lesson-01",
        "stageId": "cantonese-life-01",
        "stepId": "lesson-01.bye",
        "section": "02-告別",
        "sortOrder": 2,
        "title": "拜拜",
        "body": "分别时使用的口语告别语。",
        "contentType": "WORD",
        "displayText": "拜拜",
        "jyutping": "baai1 baai3",
        "translation": "再见；口语告别。",
        "explanation": "分别时使用的口语告别语。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-01.bye",
        "requiresAudio": true,
        "requiresSpeaking": false
      }
    ],
    "questions": [
      {
        "id": "cantonese.v6.question.lesson-01.morning-meaning",
        "lessonId": "lesson-01",
        "stageId": "cantonese-life-01",
        "type": "SINGLE_SELECT",
        "prompt": "「早晨」是什么意思？",
        "options": [
          {
            "id": "a",
            "text": "早上好"
          },
          {
            "id": "b",
            "text": "晚安"
          },
          {
            "id": "c",
            "text": "谢谢"
          },
          {
            "id": "d",
            "text": "再见"
          }
        ],
        "explanation": "「早晨」是早上见面时的问候；此释义仍待人工审核。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-01.morning"
        ],
        "audioId": null,
        "speakingReferenceId": null,
        "sortOrder": 0
      },
      {
        "id": "cantonese.v6.question.lesson-01.greeting-situation",
        "lessonId": "lesson-01",
        "stageId": "cantonese-life-01",
        "type": "SINGLE_SELECT",
        "prompt": "早上见到朋友，哪句最合适？",
        "options": [
          {
            "id": "a",
            "text": "早晨"
          },
          {
            "id": "b",
            "text": "拜拜"
          },
          {
            "id": "c",
            "text": "你好"
          }
        ],
        "explanation": "「早晨」是早上见面时的问候；「拜拜」用于告别，「你好」是一般问候。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-01.hello",
          "cantonese.v6.content.lesson-01.morning",
          "cantonese.v6.content.lesson-01.bye"
        ],
        "audioId": null,
        "speakingReferenceId": null,
        "sortOrder": 1
      },
      {
        "id": "cantonese.v6.question.lesson-01.match-hello-jyutping",
        "lessonId": "lesson-01",
        "stageId": "cantonese-life-01",
        "type": "SINGLE_SELECT",
        "prompt": "「你好」对应哪组粤拼？",
        "options": [
          {
            "id": "a",
            "text": "nei5 hou2"
          },
          {
            "id": "b",
            "text": "zou2 san4"
          },
          {
            "id": "c",
            "text": "baai1 baai3"
          }
        ],
        "explanation": "「你好」读作 nei5 hou2：nei5 对应「你」，hou2 对应「好」；数字标记各音节的声调。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-01.hello",
          "cantonese.v6.content.lesson-01.morning",
          "cantonese.v6.content.lesson-01.bye"
        ],
        "audioId": null,
        "speakingReferenceId": null,
        "sortOrder": 2
      },
      {
        "id": "cantonese.v6.question.lesson-01.match-morning-jyutping",
        "lessonId": "lesson-01",
        "stageId": "cantonese-life-01",
        "type": "SINGLE_SELECT",
        "prompt": "「早晨」对应哪组粤拼？",
        "options": [
          {
            "id": "a",
            "text": "nei5 hou2"
          },
          {
            "id": "b",
            "text": "zou2 san4"
          },
          {
            "id": "c",
            "text": "baai1 baai3"
          }
        ],
        "explanation": "「早晨」读作 zou2 san4：zou2 对应「早」，san4 对应「晨」；两个音节的声调数字不同。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-01.hello",
          "cantonese.v6.content.lesson-01.morning",
          "cantonese.v6.content.lesson-01.bye"
        ],
        "audioId": null,
        "speakingReferenceId": null,
        "sortOrder": 3
      },
      {
        "id": "cantonese.v6.question.lesson-01.match-bye-jyutping",
        "lessonId": "lesson-01",
        "stageId": "cantonese-life-01",
        "type": "SINGLE_SELECT",
        "prompt": "「拜拜」对应哪组粤拼？",
        "options": [
          {
            "id": "a",
            "text": "nei5 hou2"
          },
          {
            "id": "b",
            "text": "zou2 san4"
          },
          {
            "id": "c",
            "text": "baai1 baai3"
          }
        ],
        "explanation": "「拜拜」读作 baai1 baai3；重复的「拜」在这组粤拼里分别标为第一声和第三声。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-01.hello",
          "cantonese.v6.content.lesson-01.morning",
          "cantonese.v6.content.lesson-01.bye"
        ],
        "audioId": null,
        "speakingReferenceId": null,
        "sortOrder": 4
      },
      {
        "id": "cantonese.v6.question.lesson-01.order-hello",
        "lessonId": "lesson-01",
        "stageId": "cantonese-life-01",
        "type": "SINGLE_SELECT",
        "prompt": "选出正确写法：「你好」",
        "options": [
          {
            "id": "a",
            "text": "好你"
          },
          {
            "id": "b",
            "text": "你好"
          },
          {
            "id": "c",
            "text": "你我"
          },
          {
            "id": "d",
            "text": "早好"
          }
        ],
        "explanation": "问候语按「你」在前、「好」在后的顺序写作「你好」；倒转词序就不是本课这句问候。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-01.hello"
        ],
        "audioId": null,
        "speakingReferenceId": null,
        "sortOrder": 5
      }
    ],
    "audio": [
      {
        "id": "cantonese.v6.audio.lesson-01.hello",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "de6f0cbb14ff5f9aaf28d91010a9ff8c3b00ab91ecfbc8275129eff13c4369df",
        "fileSize": 4320
      },
      {
        "id": "cantonese.v6.audio.lesson-01.morning",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "a76ba99f30978d37a0ab414a085af701786c3bd6e5f24962b4ad92dd3596fad9",
        "fileSize": 4896
      },
      {
        "id": "cantonese.v6.audio.lesson-01.bye",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "46f5ceb4a427bd4a678e8e344e7743aef7f0118337b0adfd29b53906a3e6d4a5",
        "fileSize": 4896
      }
    ]
  },
  {
    "id": "lesson-02",
    "lessonNumber": 2,
    "title": "我、你、佢",
    "subtitle": "认识对话中的人称",
    "description": "辨认我、你、佢和你哋，并将常用人称与粤拼对应。",
    "sortOrder": 2,
    "prerequisiteLessonId": "lesson-01",
    "readiness": "READY",
    "assessmentAvailability": "READY",
    "questionCount": 5,
    "approvedQuestionCount": 5,
    "content": [
      {
        "id": "cantonese.v6.content.lesson-02.i",
        "lessonId": "lesson-02",
        "stageId": "cantonese-life-02",
        "stepId": "lesson-02.i",
        "section": "01-人稱",
        "sortOrder": 0,
        "title": "我",
        "body": "指说话的人自己。",
        "contentType": "WORD",
        "displayText": "我",
        "jyutping": "ngo5",
        "translation": "说话的人自己。",
        "explanation": "指说话的人自己。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-02.i",
        "requiresAudio": true,
        "requiresSpeaking": false
      },
      {
        "id": "cantonese.v6.content.lesson-02.you",
        "lessonId": "lesson-02",
        "stageId": "cantonese-life-02",
        "stepId": "lesson-02.you",
        "section": "01-人稱",
        "sortOrder": 1,
        "title": "你",
        "body": "面对交谈对象时使用。",
        "contentType": "WORD",
        "displayText": "你",
        "jyutping": "nei5",
        "translation": "正在交谈的对方。",
        "explanation": "面对交谈对象时使用。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-02.you",
        "requiresAudio": true,
        "requiresSpeaking": false
      },
      {
        "id": "cantonese.v6.content.lesson-02.he",
        "lessonId": "lesson-02",
        "stageId": "cantonese-life-02",
        "stepId": "lesson-02.he",
        "section": "01-人稱",
        "sortOrder": 2,
        "title": "佢",
        "body": "粤语口语中用「佢」指第三人，不区分汉语书写里的“他”和“她”。",
        "contentType": "WORD",
        "displayText": "佢",
        "jyutping": "keoi5",
        "translation": "他 / 她；粤语书写不区分这两个“他”。",
        "explanation": "粤语口语中用「佢」指第三人，不区分汉语书写里的“他”和“她”。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-02.he",
        "requiresAudio": true,
        "requiresSpeaking": false
      },
      {
        "id": "cantonese.v6.content.lesson-02.you-plural",
        "lessonId": "lesson-02",
        "stageId": "cantonese-life-02",
        "stepId": "lesson-02.you-plural",
        "section": "02-複數",
        "sortOrder": 3,
        "title": "你哋",
        "body": "「你哋」表示复数的交谈对象。",
        "contentType": "WORD",
        "displayText": "你哋",
        "jyutping": "nei5 dei6",
        "translation": "你们。",
        "explanation": "「你哋」表示复数的交谈对象。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-02.you-plural",
        "requiresAudio": true,
        "requiresSpeaking": false
      }
    ],
    "questions": [
      {
        "id": "cantonese.v6.question.lesson-02.pronoun-he",
        "lessonId": "lesson-02",
        "stageId": "cantonese-life-02",
        "type": "SINGLE_SELECT",
        "prompt": "「佢」通常指谁？",
        "options": [
          {
            "id": "a",
            "text": "我自己"
          },
          {
            "id": "b",
            "text": "正在听的人"
          },
          {
            "id": "c",
            "text": "他 / 她"
          },
          {
            "id": "d",
            "text": "我们"
          }
        ],
        "explanation": "粤语「佢」不区分中文书写里的“他”和“她”。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-02.i",
          "cantonese.v6.content.lesson-02.you",
          "cantonese.v6.content.lesson-02.he"
        ],
        "audioId": null,
        "speakingReferenceId": null,
        "sortOrder": 0
      },
      {
        "id": "cantonese.v6.question.lesson-02.match-i-jyutping",
        "lessonId": "lesson-02",
        "stageId": "cantonese-life-02",
        "type": "SINGLE_SELECT",
        "prompt": "「我」对应哪组粤拼？",
        "options": [
          {
            "id": "a",
            "text": "ngo5"
          },
          {
            "id": "b",
            "text": "nei5"
          },
          {
            "id": "c",
            "text": "keoi5"
          },
          {
            "id": "d",
            "text": "nei5 dei6"
          }
        ],
        "explanation": "「我」对应 ngo5，末尾的 5 是这个音节的声调标记；nei5、keoi5 和 nei5 dei6 分别对应其他人称。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-02.i",
          "cantonese.v6.content.lesson-02.you",
          "cantonese.v6.content.lesson-02.he",
          "cantonese.v6.content.lesson-02.you-plural"
        ],
        "audioId": null,
        "speakingReferenceId": null,
        "sortOrder": 1
      },
      {
        "id": "cantonese.v6.question.lesson-02.match-you-jyutping",
        "lessonId": "lesson-02",
        "stageId": "cantonese-life-02",
        "type": "SINGLE_SELECT",
        "prompt": "「你」对应哪组粤拼？",
        "options": [
          {
            "id": "a",
            "text": "ngo5"
          },
          {
            "id": "b",
            "text": "nei5"
          },
          {
            "id": "c",
            "text": "keoi5"
          },
          {
            "id": "d",
            "text": "nei5 dei6"
          }
        ],
        "explanation": "「你」对应 nei5；不要与 ngo5「我」、keoi5「佢」或双音节的 nei5 dei6「你哋」混淆。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-02.i",
          "cantonese.v6.content.lesson-02.you",
          "cantonese.v6.content.lesson-02.he",
          "cantonese.v6.content.lesson-02.you-plural"
        ],
        "audioId": null,
        "speakingReferenceId": null,
        "sortOrder": 2
      },
      {
        "id": "cantonese.v6.question.lesson-02.match-he-jyutping",
        "lessonId": "lesson-02",
        "stageId": "cantonese-life-02",
        "type": "SINGLE_SELECT",
        "prompt": "「佢」对应哪组粤拼？",
        "options": [
          {
            "id": "a",
            "text": "ngo5"
          },
          {
            "id": "b",
            "text": "nei5"
          },
          {
            "id": "c",
            "text": "keoi5"
          },
          {
            "id": "d",
            "text": "nei5 dei6"
          }
        ],
        "explanation": "「佢」对应 keoi5；粤拼用 keoi 表示这个音节，末尾 5 标示声调。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-02.i",
          "cantonese.v6.content.lesson-02.you",
          "cantonese.v6.content.lesson-02.he",
          "cantonese.v6.content.lesson-02.you-plural"
        ],
        "audioId": null,
        "speakingReferenceId": null,
        "sortOrder": 3
      },
      {
        "id": "cantonese.v6.question.lesson-02.you-plural-meaning",
        "lessonId": "lesson-02",
        "stageId": "cantonese-life-02",
        "type": "SINGLE_SELECT",
        "prompt": "「你哋」是什么意思？",
        "options": [
          {
            "id": "a",
            "text": "你"
          },
          {
            "id": "b",
            "text": "你们"
          },
          {
            "id": "c",
            "text": "他们"
          },
          {
            "id": "d",
            "text": "我"
          }
        ],
        "explanation": "「哋」与人称搭配时可表示复数；具体讲解待人工审核。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-02.you",
          "cantonese.v6.content.lesson-02.you-plural"
        ],
        "audioId": null,
        "speakingReferenceId": null,
        "sortOrder": 4
      }
    ],
    "audio": [
      {
        "id": "cantonese.v6.audio.lesson-02.i",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "cba780918815a929d4a0b4ede62680ffe7072c15e4edc6ceb8a1085a48293400",
        "fileSize": 3888
      },
      {
        "id": "cantonese.v6.audio.lesson-02.you",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "895c481f909def0ad3ea9f6d223d84c8cb53592c1b11a2ec1114109623ab0570",
        "fileSize": 3456
      },
      {
        "id": "cantonese.v6.audio.lesson-02.he",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "6f9ff3a61cd4b3f7b10e2cc9b0dced173c14bb4d99e31729a10a66db55437121",
        "fileSize": 3744
      },
      {
        "id": "cantonese.v6.audio.lesson-02.you-plural",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "2ce4b2670ec094613bd288434718ca04031b6a157ec26c88b044fb317c973965",
        "fileSize": 4464
      }
    ]
  },
  {
    "id": "lesson-03",
    "lessonNumber": 3,
    "title": "我叫……",
    "subtitle": "介绍自己，也问问对方",
    "description": "用「我叫……」介绍自己，用「你叫咩名呀？」询问姓名，再练习「你呢？」。",
    "sortOrder": 3,
    "prerequisiteLessonId": "lesson-02",
    "readiness": "READY",
    "assessmentAvailability": "READY",
    "questionCount": 5,
    "approvedQuestionCount": 5,
    "content": [
      {
        "id": "cantonese.v6.content.lesson-03.my-name",
        "lessonId": "lesson-03",
        "stageId": "cantonese-life-03",
        "stepId": "lesson-03.my-name",
        "section": "01-自我介紹",
        "sortOrder": 0,
        "title": "我叫小明。",
        "body": "介绍自己的名字时可以使用这个句式。",
        "contentType": "SENTENCE",
        "displayText": "我叫小明。",
        "jyutping": "ngo5 giu3 siu2 ming4",
        "translation": "我的名字是小明。",
        "explanation": "介绍自己的名字时可以使用这个句式。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-03.my-name",
        "requiresAudio": true,
        "requiresSpeaking": false
      },
      {
        "id": "cantonese.v6.content.lesson-03.ask-name",
        "lessonId": "lesson-03",
        "stageId": "cantonese-life-03",
        "stepId": "lesson-03.ask-name",
        "section": "01-自我介紹",
        "sortOrder": 1,
        "title": "你叫咩名呀？",
        "body": "用来询问对方的名字；语气词和场合仍需人工审核。",
        "contentType": "SENTENCE",
        "displayText": "你叫咩名呀？",
        "jyutping": "nei5 giu3 me1 meng2 aa3",
        "translation": "你叫什么名字？（自然口语问法）",
        "explanation": "用来询问对方的名字；语气词和场合仍需人工审核。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-03.ask-name",
        "requiresAudio": true,
        "requiresSpeaking": false
      },
      {
        "id": "cantonese.v6.content.lesson-03.what",
        "lessonId": "lesson-03",
        "stageId": "cantonese-life-03",
        "stepId": "lesson-03.what",
        "section": "02-詞語",
        "sortOrder": 2,
        "title": "咩",
        "body": "在本课问句中，「咩」对应“什么”。",
        "contentType": "WORD",
        "displayText": "咩",
        "jyutping": "me1",
        "translation": "什么；常见口语用法。",
        "explanation": "在本课问句中，「咩」对应“什么”。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-03.what",
        "requiresAudio": true,
        "requiresSpeaking": false
      },
      {
        "id": "cantonese.v6.content.lesson-03.name",
        "lessonId": "lesson-03",
        "stageId": "cantonese-life-03",
        "stepId": "lesson-03.name",
        "section": "02-詞語",
        "sortOrder": 3,
        "title": "名",
        "body": "在「你叫咩名呀？」中指名字；单字读音和语境须核对。",
        "contentType": "WORD",
        "displayText": "名",
        "jyutping": "meng2",
        "translation": "名字 / 名称。",
        "explanation": "在「你叫咩名呀？」中指名字；单字读音和语境须核对。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-03.name",
        "requiresAudio": true,
        "requiresSpeaking": false
      },
      {
        "id": "cantonese.v6.content.lesson-03.you-then",
        "lessonId": "lesson-03",
        "stageId": "cantonese-life-03",
        "stepId": "lesson-03.you-then",
        "section": "03-對話延伸",
        "sortOrder": 4,
        "title": "你呢？",
        "body": "回答后可以用来把问题交还给对方。",
        "contentType": "PHRASE",
        "displayText": "你呢？",
        "jyutping": "nei5 ne1",
        "translation": "你呢？ / 那你呢？",
        "explanation": "回答后可以用来把问题交还给对方。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-03.you-then",
        "requiresAudio": true,
        "requiresSpeaking": false
      }
    ],
    "questions": [
      {
        "id": "cantonese.v6.question.lesson-03.ask-name-meaning",
        "lessonId": "lesson-03",
        "stageId": "cantonese-life-03",
        "type": "SINGLE_SELECT",
        "prompt": "「你叫咩名呀？」是什么意思？",
        "options": [
          {
            "id": "a",
            "text": "你在哪里？"
          },
          {
            "id": "b",
            "text": "你叫什么名字？"
          },
          {
            "id": "c",
            "text": "吃饭了吗？"
          },
          {
            "id": "d",
            "text": "早上好。"
          }
        ],
        "explanation": "「咩」在这个问句中表示“什么”；释义和语气待人工审核。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-03.ask-name",
          "cantonese.v6.content.lesson-03.what",
          "cantonese.v6.content.lesson-03.name"
        ],
        "audioId": null,
        "speakingReferenceId": null,
        "sortOrder": 0
      },
      {
        "id": "cantonese.v6.question.lesson-03.what-meaning",
        "lessonId": "lesson-03",
        "stageId": "cantonese-life-03",
        "type": "SINGLE_SELECT",
        "prompt": "「咩」在本课问句中对应哪个意思？",
        "options": [
          {
            "id": "a",
            "text": "谁"
          },
          {
            "id": "b",
            "text": "什么"
          },
          {
            "id": "c",
            "text": "哪里"
          },
          {
            "id": "d",
            "text": "什么时候"
          }
        ],
        "explanation": "根据「你叫咩名呀？」的上下文理解词义。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-03.ask-name",
          "cantonese.v6.content.lesson-03.what"
        ],
        "audioId": null,
        "speakingReferenceId": null,
        "sortOrder": 1
      },
      {
        "id": "cantonese.v6.question.lesson-03.name-meaning",
        "lessonId": "lesson-03",
        "stageId": "cantonese-life-03",
        "type": "SINGLE_SELECT",
        "prompt": "「名」在「你叫咩名呀？」中指什么？",
        "options": [
          {
            "id": "a",
            "text": "名字"
          },
          {
            "id": "b",
            "text": "地方"
          },
          {
            "id": "c",
            "text": "时间"
          },
          {
            "id": "d",
            "text": "食物"
          }
        ],
        "explanation": "这里「名」与询问姓名有关；单字读音须人工确认。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-03.ask-name",
          "cantonese.v6.content.lesson-03.name"
        ],
        "audioId": null,
        "speakingReferenceId": null,
        "sortOrder": 2
      },
      {
        "id": "cantonese.v6.question.lesson-03.order-my-name",
        "lessonId": "lesson-03",
        "stageId": "cantonese-life-03",
        "type": "SINGLE_SELECT",
        "prompt": "选出正确句子：「我的名字是小明。」",
        "options": [
          {
            "id": "a",
            "text": "小明叫我。"
          },
          {
            "id": "b",
            "text": "我叫小明。"
          },
          {
            "id": "c",
            "text": "你叫小明。"
          },
          {
            "id": "d",
            "text": "我小明叫。"
          }
        ],
        "explanation": "自我介绍用「我叫 + 名字」；先说主语「我」，再说「叫」，最后接名字「小明」。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-03.my-name"
        ],
        "audioId": null,
        "speakingReferenceId": null,
        "sortOrder": 3
      },
      {
        "id": "cantonese.v6.question.lesson-03.answer-introduction",
        "lessonId": "lesson-03",
        "stageId": "cantonese-life-03",
        "type": "SINGLE_SELECT",
        "prompt": "有人问「你叫咩名呀？」，哪句可以回答自己的名字？",
        "options": [
          {
            "id": "a",
            "text": "我叫小明。"
          },
          {
            "id": "b",
            "text": "早晨。"
          },
          {
            "id": "c",
            "text": "拜拜。"
          },
          {
            "id": "d",
            "text": "你叫咩名呀？"
          }
        ],
        "explanation": "用「我叫……」回答自己的名字；示例姓名可替换。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-03.my-name",
          "cantonese.v6.content.lesson-03.ask-name",
          "cantonese.v6.content.lesson-03.you-then"
        ],
        "audioId": null,
        "speakingReferenceId": null,
        "sortOrder": 4
      }
    ],
    "audio": [
      {
        "id": "cantonese.v6.audio.lesson-03.my-name",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "1531098cca8e7691735f1439dc630daed7d9aaef0a343b16d096a5a743d82d3a",
        "fileSize": 6336
      },
      {
        "id": "cantonese.v6.audio.lesson-03.ask-name",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "e76ddbc381467efa631ce8c002df1dd44561a2d5a57204717e05202b6dfb4d40",
        "fileSize": 6768
      },
      {
        "id": "cantonese.v6.audio.lesson-03.what",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "91698a7662602b5a0bb3d7851f3a6d41b34030bd24de6b015eae3bce029401b7",
        "fileSize": 3600
      },
      {
        "id": "cantonese.v6.audio.lesson-03.name",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "92b2eb35b3bba07fd79403b6d3a01dfc3f2af74c5a78463982514db860a3a8af",
        "fileSize": 3888
      },
      {
        "id": "cantonese.v6.audio.lesson-03.you-then",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "ec20b8f31b7a83dc6b2cb40fa6e0a2985db46ef2142abe72319795d2704750b7",
        "fileSize": 3888
      }
    ]
  },
  {
    "id": "lesson-04",
    "lessonNumber": 4,
    "title": "係 / 唔係",
    "subtitle": "肯定、否定与确认",
    "description": "区分「係」「唔係」「係咪」，并在完整句中练习肯定和否定判断。",
    "sortOrder": 4,
    "prerequisiteLessonId": "lesson-03",
    "readiness": "READY",
    "assessmentAvailability": "READY",
    "questionCount": 6,
    "approvedQuestionCount": 6,
    "content": [
      {
        "id": "cantonese.v6.content.lesson-04.is",
        "lessonId": "lesson-04",
        "stageId": "cantonese-life-04",
        "stepId": "lesson-04.is",
        "section": "01-基本判斷",
        "sortOrder": 0,
        "title": "係",
        "body": "在本课基础判断句中表示“是 / 对”。",
        "contentType": "WORD",
        "displayText": "係",
        "jyutping": "hai6",
        "translation": "是 / 对；用于判断或确认。",
        "explanation": "在本课基础判断句中表示“是 / 对”。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-04.is",
        "requiresAudio": true,
        "requiresSpeaking": false
      },
      {
        "id": "cantonese.v6.content.lesson-04.is-not",
        "lessonId": "lesson-04",
        "stageId": "cantonese-life-04",
        "stepId": "lesson-04.is-not",
        "section": "01-基本判斷",
        "sortOrder": 1,
        "title": "唔係",
        "body": "在本课判断句中表示“不是”。",
        "contentType": "WORD",
        "displayText": "唔係",
        "jyutping": "m4 hai6",
        "translation": "不是。",
        "explanation": "在本课判断句中表示“不是”。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-04.is-not",
        "requiresAudio": true,
        "requiresSpeaking": false
      },
      {
        "id": "cantonese.v6.content.lesson-04.is-question",
        "lessonId": "lesson-04",
        "stageId": "cantonese-life-04",
        "stepId": "lesson-04.is-question",
        "section": "01-基本判斷",
        "sortOrder": 2,
        "title": "係咪",
        "body": "常放在判断问句中询问“是不是”。",
        "contentType": "WORD",
        "displayText": "係咪",
        "jyutping": "hai6 mai6",
        "translation": "是不是；常用于是非问句。",
        "explanation": "常放在判断问句中询问“是不是”。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-04.is-question",
        "requiresAudio": true,
        "requiresSpeaking": false
      },
      {
        "id": "cantonese.v6.content.lesson-04.ask-xiaoming",
        "lessonId": "lesson-04",
        "stageId": "cantonese-life-04",
        "stepId": "lesson-04.ask-xiaoming",
        "section": "02-完整句子",
        "sortOrder": 3,
        "title": "你係咪小明呀？",
        "body": "用「係咪」询问对方是否为小明。",
        "contentType": "SENTENCE",
        "displayText": "你係咪小明呀？",
        "jyutping": "nei5 hai6 mai6 siu2 ming4 aa3",
        "translation": "你是小明吗？",
        "explanation": "用「係咪」询问对方是否为小明。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-04.ask-xiaoming",
        "requiresAudio": true,
        "requiresSpeaking": false
      },
      {
        "id": "cantonese.v6.content.lesson-04.not-xiaoming",
        "lessonId": "lesson-04",
        "stageId": "cantonese-life-04",
        "stepId": "lesson-04.not-xiaoming",
        "section": "02-完整句子",
        "sortOrder": 4,
        "title": "我唔係小明。",
        "body": "用「唔係」表达否定判断。",
        "contentType": "SENTENCE",
        "displayText": "我唔係小明。",
        "jyutping": "ngo5 m4 hai6 siu2 ming4",
        "translation": "我不是小明。",
        "explanation": "用「唔係」表达否定判断。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-04.not-xiaoming",
        "requiresAudio": true,
        "requiresSpeaking": false
      },
      {
        "id": "cantonese.v6.content.lesson-04.i-am-xiaoming",
        "lessonId": "lesson-04",
        "stageId": "cantonese-life-04",
        "stepId": "lesson-04.i-am-xiaoming",
        "section": "02-完整句子",
        "sortOrder": 5,
        "title": "我係小明。",
        "body": "用「係」作肯定回答；这是课程示例姓名。",
        "contentType": "SENTENCE",
        "displayText": "我係小明。",
        "jyutping": "ngo5 hai6 siu2 ming4",
        "translation": "我是小明。",
        "explanation": "用「係」作肯定回答；这是课程示例姓名。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-04.i-am-xiaoming",
        "requiresAudio": true,
        "requiresSpeaking": false
      }
    ],
    "questions": [
      {
        "id": "cantonese.v6.question.lesson-04.not-meaning",
        "lessonId": "lesson-04",
        "stageId": "cantonese-life-04",
        "type": "SINGLE_SELECT",
        "prompt": "「唔係」是什么意思？",
        "options": [
          {
            "id": "a",
            "text": "是"
          },
          {
            "id": "b",
            "text": "不是"
          },
          {
            "id": "c",
            "text": "谁"
          },
          {
            "id": "d",
            "text": "哪里"
          }
        ],
        "explanation": "「唔係」表示否定判断；释义仍需人工审核。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-04.is",
          "cantonese.v6.content.lesson-04.is-not"
        ],
        "audioId": null,
        "speakingReferenceId": null,
        "sortOrder": 0
      },
      {
        "id": "cantonese.v6.question.lesson-04.match-is-meaning",
        "lessonId": "lesson-04",
        "stageId": "cantonese-life-04",
        "type": "SINGLE_SELECT",
        "prompt": "「係」最接近哪个意思？",
        "options": [
          {
            "id": "a",
            "text": "是 / 对"
          },
          {
            "id": "b",
            "text": "不是"
          },
          {
            "id": "c",
            "text": "是不是"
          },
          {
            "id": "d",
            "text": "再见"
          }
        ],
        "explanation": "根据本课判断句理解；具体用法需要人工审核。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-04.is",
          "cantonese.v6.content.lesson-04.is-not",
          "cantonese.v6.content.lesson-04.is-question"
        ],
        "audioId": null,
        "speakingReferenceId": null,
        "sortOrder": 1
      },
      {
        "id": "cantonese.v6.question.lesson-04.match-is-not-meaning",
        "lessonId": "lesson-04",
        "stageId": "cantonese-life-04",
        "type": "SINGLE_SELECT",
        "prompt": "「唔係」最接近哪个意思？",
        "options": [
          {
            "id": "a",
            "text": "是 / 对"
          },
          {
            "id": "b",
            "text": "不是"
          },
          {
            "id": "c",
            "text": "是不是"
          },
          {
            "id": "d",
            "text": "再见"
          }
        ],
        "explanation": "注意否定词「唔」；读音和语法仍需人工确认。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-04.is",
          "cantonese.v6.content.lesson-04.is-not",
          "cantonese.v6.content.lesson-04.is-question"
        ],
        "audioId": null,
        "speakingReferenceId": null,
        "sortOrder": 2
      },
      {
        "id": "cantonese.v6.question.lesson-04.match-is-question-meaning",
        "lessonId": "lesson-04",
        "stageId": "cantonese-life-04",
        "type": "SINGLE_SELECT",
        "prompt": "「係咪」最接近哪个意思？",
        "options": [
          {
            "id": "a",
            "text": "是"
          },
          {
            "id": "b",
            "text": "不是"
          },
          {
            "id": "c",
            "text": "是不是"
          },
          {
            "id": "d",
            "text": "再见"
          }
        ],
        "explanation": "「係咪」在本课用于是非问句。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-04.is",
          "cantonese.v6.content.lesson-04.is-not",
          "cantonese.v6.content.lesson-04.is-question"
        ],
        "audioId": null,
        "speakingReferenceId": null,
        "sortOrder": 3
      },
      {
        "id": "cantonese.v6.question.lesson-04.order-negative",
        "lessonId": "lesson-04",
        "stageId": "cantonese-life-04",
        "type": "SINGLE_SELECT",
        "prompt": "选出正确句子：「我不是小明。」",
        "options": [
          {
            "id": "a",
            "text": "小明我唔係。"
          },
          {
            "id": "b",
            "text": "我唔係小明。"
          },
          {
            "id": "c",
            "text": "我係小明。"
          },
          {
            "id": "d",
            "text": "你係咪小明呀？"
          }
        ],
        "explanation": "本课否定句按「我 + 唔係 + 小明」排列；「唔」放在「係」前面，形成「不是」的判断。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-04.is-not",
          "cantonese.v6.content.lesson-04.not-xiaoming"
        ],
        "audioId": null,
        "speakingReferenceId": null,
        "sortOrder": 4
      },
      {
        "id": "cantonese.v6.question.lesson-04.affirmative-answer",
        "lessonId": "lesson-04",
        "stageId": "cantonese-life-04",
        "type": "SINGLE_SELECT",
        "prompt": "听到「你係咪小明呀？」，回答“是”，可以选哪句？",
        "options": [
          {
            "id": "a",
            "text": "係，我係小明。"
          },
          {
            "id": "b",
            "text": "早晨。"
          },
          {
            "id": "c",
            "text": "拜拜。"
          },
          {
            "id": "d",
            "text": "你叫咩名呀？"
          }
        ],
        "explanation": "用「係」作肯定回答；完整答句为候选表达。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-04.is",
          "cantonese.v6.content.lesson-04.ask-xiaoming",
          "cantonese.v6.content.lesson-04.i-am-xiaoming"
        ],
        "audioId": null,
        "speakingReferenceId": null,
        "sortOrder": 5
      }
    ],
    "audio": [
      {
        "id": "cantonese.v6.audio.lesson-04.is",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "79c6c9918cf978dbd561ed4e8d43f5ab1f937f462fdcce5e74422da6408ddb29",
        "fileSize": 3888
      },
      {
        "id": "cantonese.v6.audio.lesson-04.is-not",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "18ed6ff3cd4d9bcf5999a683b1019a45cb6fa75f3b45377eaed8eb797b17d7ac",
        "fileSize": 4320
      },
      {
        "id": "cantonese.v6.audio.lesson-04.is-question",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "dde31b8a85ab95c8890685dd5fea85f59349779b069e30ae0191bb5fd43a6cc5",
        "fileSize": 4608
      },
      {
        "id": "cantonese.v6.audio.lesson-04.ask-xiaoming",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "b41b4a04ef2858873e61648018bdf76fc6f4d9f4b3cba16085f3130bb3d7a428",
        "fileSize": 7200
      },
      {
        "id": "cantonese.v6.audio.lesson-04.not-xiaoming",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "0238c6b24978741f58ea3f359623b159d1545d9f7fccc858669039a7a9df2408",
        "fileSize": 6768
      },
      {
        "id": "cantonese.v6.audio.lesson-04.i-am-xiaoming",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "8c5c56471f95440b1dc98a99ab039d7d5d2385b071319d73cfe1b1fa4e65530b",
        "fileSize": 6480
      }
    ]
  },
  {
    "id": "lesson-05",
    "lessonNumber": 5,
    "title": "打招呼與基本交流",
    "subtitle": "從開場、道謝到自然告別",
    "description": "以短詞、日常寒暄與三段短對話練習基本交流。",
    "sortOrder": 5,
    "prerequisiteLessonId": "lesson-04",
    "readiness": "READY",
    "assessmentAvailability": "READY",
    "questionCount": 18,
    "approvedQuestionCount": 16,
    "content": [
      {
        "id": "cantonese.v6.content.lesson-05.intro",
        "lessonId": "lesson-05",
        "stageId": "greetings-basic",
        "stepId": "lesson-05.intro",
        "section": "01-場景介紹",
        "sortOrder": 0,
        "title": "見面、道謝和道歉",
        "body": "本课先练短语，再练熟人、陌生人与服务场景；所有表达及读音均须语言审核。",
        "contentType": "CONCEPT",
        "displayText": null,
        "jyutping": null,
        "translation": "认识日常寒暄的使用场合",
        "explanation": "本课先练短语，再练熟人、陌生人与服务场景；所有表达及读音均须语言审核。",
        "usageNote": null,
        "audioId": null,
        "requiresAudio": false,
        "requiresSpeaking": false
      },
      {
        "id": "cantonese.v6.content.lesson-05.morning",
        "lessonId": "lesson-05",
        "stageId": "greetings-basic",
        "stepId": "lesson-05.morning",
        "section": "02-關鍵詞",
        "sortOrder": 1,
        "title": "早晨",
        "body": "早上见面时的简短招呼。",
        "contentType": "WORD",
        "displayText": "早晨",
        "jyutping": "zou2 san4",
        "translation": "早上好",
        "explanation": "早上见面时的简短招呼。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-05.morning",
        "requiresAudio": true,
        "requiresSpeaking": true
      },
      {
        "id": "cantonese.v6.content.lesson-05.hello",
        "lessonId": "lesson-05",
        "stageId": "greetings-basic",
        "stepId": "lesson-05.hello",
        "section": "02-關鍵詞",
        "sortOrder": 2,
        "title": "你好",
        "body": "可作礼貌招呼；不同关系和场合也可能用更自然的短句。",
        "contentType": "WORD",
        "displayText": "你好",
        "jyutping": "nei5 hou2",
        "translation": "你好",
        "explanation": "可作礼貌招呼；不同关系和场合也可能用更自然的短句。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-05.hello",
        "requiresAudio": true,
        "requiresSpeaking": false
      },
      {
        "id": "cantonese.v6.content.lesson-05.long-time",
        "lessonId": "lesson-05",
        "stageId": "greetings-basic",
        "stepId": "lesson-05.long-time",
        "section": "02-關鍵詞",
        "sortOrder": 3,
        "title": "好耐冇見",
        "body": "较久未见的熟人再次见面时使用。",
        "contentType": "WORD",
        "displayText": "好耐冇見",
        "jyutping": "hou2 noi6 mou5 gin3",
        "translation": "好久不见",
        "explanation": "较久未见的熟人再次见面时使用。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-05.long-time",
        "requiresAudio": true,
        "requiresSpeaking": true
      },
      {
        "id": "cantonese.v6.content.lesson-05.please",
        "lessonId": "lesson-05",
        "stageId": "greetings-basic",
        "stepId": "lesson-05.please",
        "section": "02-關鍵詞",
        "sortOrder": 4,
        "title": "唔該",
        "body": "可用于请求、吸引注意，或感谢别人提供服务。",
        "contentType": "WORD",
        "displayText": "唔該",
        "jyutping": "m4 goi1",
        "translation": "劳驾／谢谢帮忙",
        "explanation": "可用于请求、吸引注意，或感谢别人提供服务。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-05.please",
        "requiresAudio": true,
        "requiresSpeaking": true
      },
      {
        "id": "cantonese.v6.content.lesson-05.thanks",
        "lessonId": "lesson-05",
        "stageId": "greetings-basic",
        "stepId": "lesson-05.thanks",
        "section": "02-關鍵詞",
        "sortOrder": 5,
        "title": "多謝",
        "body": "常用于感谢礼物或明显的好意；和「唔該」的用法要作对比。",
        "contentType": "WORD",
        "displayText": "多謝",
        "jyutping": "do1 ze6",
        "translation": "谢谢",
        "explanation": "常用于感谢礼物或明显的好意；和「唔該」的用法要作对比。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-05.thanks",
        "requiresAudio": true,
        "requiresSpeaking": true
      },
      {
        "id": "cantonese.v6.content.lesson-05.youre-welcome",
        "lessonId": "lesson-05",
        "stageId": "greetings-basic",
        "stepId": "lesson-05.youre-welcome",
        "section": "02-關鍵詞",
        "sortOrder": 6,
        "title": "唔使客氣",
        "body": "回应对方的感谢；个别语境也可以表示“不必麻烦”。",
        "contentType": "WORD",
        "displayText": "唔使客氣",
        "jyutping": "m4 sai2 haak3 hei3",
        "translation": "不用客气",
        "explanation": "回应对方的感谢；个别语境也可以表示“不必麻烦”。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-05.youre-welcome",
        "requiresAudio": true,
        "requiresSpeaking": false
      },
      {
        "id": "cantonese.v6.content.lesson-05.sorry",
        "lessonId": "lesson-05",
        "stageId": "greetings-basic",
        "stepId": "lesson-05.sorry",
        "section": "02-關鍵詞",
        "sortOrder": 7,
        "title": "對唔住",
        "body": "承认给别人带来麻烦或做错事时使用。",
        "contentType": "WORD",
        "displayText": "對唔住",
        "jyutping": "deoi3 m4 zyu6",
        "translation": "对不起",
        "explanation": "承认给别人带来麻烦或做错事时使用。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-05.sorry",
        "requiresAudio": true,
        "requiresSpeaking": true
      },
      {
        "id": "cantonese.v6.content.lesson-05.no-matter",
        "lessonId": "lesson-05",
        "stageId": "greetings-basic",
        "stepId": "lesson-05.no-matter",
        "section": "02-關鍵詞",
        "sortOrder": 8,
        "title": "唔緊要",
        "body": "回应轻微道歉时常用，具体语气和程度须审核。",
        "contentType": "WORD",
        "displayText": "唔緊要",
        "jyutping": "m4 gan2 jiu3",
        "translation": "没关系",
        "explanation": "回应轻微道歉时常用，具体语气和程度须审核。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-05.no-matter",
        "requiresAudio": true,
        "requiresSpeaking": false
      },
      {
        "id": "cantonese.v6.content.lesson-05.see-you",
        "lessonId": "lesson-05",
        "stageId": "greetings-basic",
        "stepId": "lesson-05.see-you",
        "section": "02-關鍵詞",
        "sortOrder": 9,
        "title": "下次見",
        "body": "告别时约定以后再见。",
        "contentType": "WORD",
        "displayText": "下次見",
        "jyutping": "haa6 ci3 gin3",
        "translation": "下次见",
        "explanation": "告别时约定以后再见。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-05.see-you",
        "requiresAudio": true,
        "requiresSpeaking": false
      },
      {
        "id": "cantonese.v6.content.lesson-05.thanks-contrast",
        "lessonId": "lesson-05",
        "stageId": "greetings-basic",
        "stepId": "lesson-05.thanks-contrast",
        "section": "03-核心句型",
        "sortOrder": 10,
        "title": "唔該與多謝",
        "body": "让座、指路等协助常可说「唔該」；收到礼物常可说「多謝」。不是机械一对一翻译。",
        "contentType": "CONTRAST",
        "displayText": "唔該／多謝",
        "jyutping": "m4 goi1 / do1 ze6",
        "translation": "两种“谢谢”要看情境",
        "explanation": "让座、指路等协助常可说「唔該」；收到礼物常可说「多謝」。不是机械一对一翻译。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-05.thanks-contrast",
        "requiresAudio": true,
        "requiresSpeaking": false
      },
      {
        "id": "cantonese.v6.content.lesson-05.thanks-phrase",
        "lessonId": "lesson-05",
        "stageId": "greetings-basic",
        "stepId": "lesson-05.thanks-phrase",
        "section": "03-核心短語",
        "sortOrder": 11,
        "title": "唔該晒",
        "body": "得到具体帮助后可以用来表达谢意；实际语气和使用范围待审核。",
        "contentType": "PHRASE",
        "displayText": "唔該晒",
        "jyutping": "m4 goi1 saai3",
        "translation": "非常感谢",
        "explanation": "得到具体帮助后可以用来表达谢意；实际语气和使用范围待审核。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-05.thanks-phrase",
        "requiresAudio": true,
        "requiresSpeaking": true
      },
      {
        "id": "cantonese.v6.content.lesson-05.how-lately",
        "lessonId": "lesson-05",
        "stageId": "greetings-basic",
        "stepId": "lesson-05.how-lately",
        "section": "03-核心句型",
        "sortOrder": 12,
        "title": "近排點呀？",
        "body": "熟人寒暄的开放式问题；语气和读音待核对。",
        "contentType": "SENTENCE",
        "displayText": "近排點呀？",
        "jyutping": "gan6 paai4 dim2 aa3",
        "translation": "最近怎么样？",
        "explanation": "熟人寒暄的开放式问题；语气和读音待核对。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-05.how-lately",
        "requiresAudio": true,
        "requiresSpeaking": true
      },
      {
        "id": "cantonese.v6.content.lesson-05.im-good",
        "lessonId": "lesson-05",
        "stageId": "greetings-basic",
        "stepId": "lesson-05.im-good",
        "section": "03-核心句型",
        "sortOrder": 13,
        "title": "我幾好，你呢？",
        "body": "简短回答后把话题交还给对方。",
        "contentType": "SENTENCE",
        "displayText": "我幾好，你呢？",
        "jyutping": "ngo5 gei2 hou2 nei5 ne1",
        "translation": "我还不错，你呢？",
        "explanation": "简短回答后把话题交还给对方。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-05.im-good",
        "requiresAudio": true,
        "requiresSpeaking": true
      },
      {
        "id": "cantonese.v6.content.lesson-05.excuse-question",
        "lessonId": "lesson-05",
        "stageId": "greetings-basic",
        "stepId": "lesson-05.excuse-question",
        "section": "03-核心句型",
        "sortOrder": 14,
        "title": "唔該，想問你一樣嘢。",
        "body": "向陌生人发问前先礼貌开场。",
        "contentType": "SENTENCE",
        "displayText": "唔該，想問你一樣嘢。",
        "jyutping": "m4 goi1 soeng2 man6 nei5 jat1 joeng6 je5",
        "translation": "劳驾，我想问你一件事。",
        "explanation": "向陌生人发问前先礼貌开场。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-05.excuse-question",
        "requiresAudio": true,
        "requiresSpeaking": false
      },
      {
        "id": "cantonese.v6.content.lesson-05.gift-thanks",
        "lessonId": "lesson-05",
        "stageId": "greetings-basic",
        "stepId": "lesson-05.gift-thanks",
        "section": "03-核心句型",
        "sortOrder": 15,
        "title": "多謝你送畀我。",
        "body": "表达对礼物的感谢；「畀」的读音待专业核对。",
        "contentType": "SENTENCE",
        "displayText": "多謝你送畀我。",
        "jyutping": "do1 ze6 nei5 sung3 bei2 ngo5",
        "translation": "谢谢你送给我。",
        "explanation": "表达对礼物的感谢；「畀」的读音待专业核对。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-05.gift-thanks",
        "requiresAudio": true,
        "requiresSpeaking": false
      },
      {
        "id": "cantonese.v6.content.lesson-05.bye",
        "lessonId": "lesson-05",
        "stageId": "greetings-basic",
        "stepId": "lesson-05.bye",
        "section": "03-核心句型",
        "sortOrder": 16,
        "title": "我走先喇，下次見。",
        "body": "自然结束短谈；句末语气词须核对使用场景。",
        "contentType": "SENTENCE",
        "displayText": "我走先喇，下次見。",
        "jyutping": "ngo5 zau2 sin1 laa3 haa6 ci3 gin3",
        "translation": "我先走了，下次见。",
        "explanation": "自然结束短谈；句末语气词须核对使用场景。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-05.bye",
        "requiresAudio": true,
        "requiresSpeaking": true
      },
      {
        "id": "cantonese.v6.content.lesson-05.d1a",
        "lessonId": "lesson-05",
        "stageId": "greetings-basic",
        "stepId": "lesson-05.d1a",
        "section": "04-真實對話",
        "sortOrder": 17,
        "title": "熟人相遇 · A",
        "body": "先打招呼，再说明久未见。",
        "contentType": "DIALOGUE",
        "displayText": "早晨！好耐冇見。",
        "jyutping": "zou2 san4 hou2 noi6 mou5 gin3",
        "translation": "早上好，好久不见。",
        "explanation": "先打招呼，再说明久未见。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-05.d1a",
        "requiresAudio": true,
        "requiresSpeaking": false
      },
      {
        "id": "cantonese.v6.content.lesson-05.d1b",
        "lessonId": "lesson-05",
        "stageId": "greetings-basic",
        "stepId": "lesson-05.d1b",
        "section": "04-真實對話",
        "sortOrder": 18,
        "title": "熟人相遇 · B",
        "body": "回应并接一个关心的问题。",
        "contentType": "DIALOGUE",
        "displayText": "係呀，近排點呀？",
        "jyutping": "hai6 aa3 gan6 paai4 dim2 aa3",
        "translation": "是啊，最近怎么样？",
        "explanation": "回应并接一个关心的问题。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-05.d1b",
        "requiresAudio": true,
        "requiresSpeaking": false
      },
      {
        "id": "cantonese.v6.content.lesson-05.d1c",
        "lessonId": "lesson-05",
        "stageId": "greetings-basic",
        "stepId": "lesson-05.d1c",
        "section": "04-真實對話",
        "sortOrder": 19,
        "title": "熟人相遇 · A",
        "body": "承接上句并回问。",
        "contentType": "DIALOGUE",
        "displayText": "我幾好，你呢？",
        "jyutping": "ngo5 gei2 hou2 nei5 ne1",
        "translation": "我还不错，你呢？",
        "explanation": "承接上句并回问。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-05.d1c",
        "requiresAudio": true,
        "requiresSpeaking": false
      },
      {
        "id": "cantonese.v6.content.lesson-05.d1d",
        "lessonId": "lesson-05",
        "stageId": "greetings-basic",
        "stepId": "lesson-05.d1d",
        "section": "04-真實對話",
        "sortOrder": 20,
        "title": "熟人相遇 · B",
        "body": "把短谈自然收束；「得閒」的用法待审核。",
        "contentType": "DIALOGUE",
        "displayText": "我都幾好。得閒再傾！",
        "jyutping": "ngo5 dou1 gei2 hou2 dak1 haan4 zoi3 king1",
        "translation": "我也还好，有空再聊。",
        "explanation": "把短谈自然收束；「得閒」的用法待审核。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-05.d1d",
        "requiresAudio": true,
        "requiresSpeaking": false
      },
      {
        "id": "cantonese.v6.content.lesson-05.d2a",
        "lessonId": "lesson-05",
        "stageId": "greetings-basic",
        "stepId": "lesson-05.d2a",
        "section": "04-真實對話",
        "sortOrder": 21,
        "title": "請人幫忙 · A",
        "body": "有礼貌地提出请求。",
        "contentType": "DIALOGUE",
        "displayText": "唔該，可唔可以幫我開門？",
        "jyutping": "m4 goi1 ho2 m4 ho2 ji5 bong1 ngo5 hoi1 mun4",
        "translation": "劳驾，可以帮我开门吗？",
        "explanation": "有礼貌地提出请求。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-05.d2a",
        "requiresAudio": true,
        "requiresSpeaking": true
      },
      {
        "id": "cantonese.v6.content.lesson-05.d2b",
        "lessonId": "lesson-05",
        "stageId": "greetings-basic",
        "stepId": "lesson-05.d2b",
        "section": "04-真實對話",
        "sortOrder": 22,
        "title": "請人幫忙 · B",
        "body": "简短答应请求。",
        "contentType": "DIALOGUE",
        "displayText": "得，冇問題。",
        "jyutping": "dak1 mou5 man6 tai4",
        "translation": "可以，没问题。",
        "explanation": "简短答应请求。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-05.d2b",
        "requiresAudio": true,
        "requiresSpeaking": false
      },
      {
        "id": "cantonese.v6.content.lesson-05.d2c",
        "lessonId": "lesson-05",
        "stageId": "greetings-basic",
        "stepId": "lesson-05.d2c",
        "section": "04-真實對話",
        "sortOrder": 23,
        "title": "請人幫忙 · A",
        "body": "感谢对方提供的帮助。",
        "contentType": "DIALOGUE",
        "displayText": "唔該晒！",
        "jyutping": "m4 goi1 saai3",
        "translation": "十分感谢。",
        "explanation": "感谢对方提供的帮助。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-05.d2c",
        "requiresAudio": true,
        "requiresSpeaking": false
      },
      {
        "id": "cantonese.v6.content.lesson-05.d2d",
        "lessonId": "lesson-05",
        "stageId": "greetings-basic",
        "stepId": "lesson-05.d2d",
        "section": "04-真實對話",
        "sortOrder": 24,
        "title": "請人幫忙 · B",
        "body": "回应感谢。",
        "contentType": "DIALOGUE",
        "displayText": "唔使客氣。",
        "jyutping": "m4 sai2 haak3 hei3",
        "translation": "不用客气。",
        "explanation": "回应感谢。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-05.d2d",
        "requiresAudio": true,
        "requiresSpeaking": false
      },
      {
        "id": "cantonese.v6.content.lesson-05.d3a",
        "lessonId": "lesson-05",
        "stageId": "greetings-basic",
        "stepId": "lesson-05.d3a",
        "section": "04-真實對話",
        "sortOrder": 25,
        "title": "輕微碰撞 · A",
        "body": "承认自己的疏忽。",
        "contentType": "DIALOGUE",
        "displayText": "對唔住，我冇留意。",
        "jyutping": "deoi3 m4 zyu6 ngo5 mou5 lau4 ji3",
        "translation": "对不起，我没留意。",
        "explanation": "承认自己的疏忽。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-05.d3a",
        "requiresAudio": true,
        "requiresSpeaking": true
      },
      {
        "id": "cantonese.v6.content.lesson-05.d3b",
        "lessonId": "lesson-05",
        "stageId": "greetings-basic",
        "stepId": "lesson-05.d3b",
        "section": "04-真實對話",
        "sortOrder": 26,
        "title": "輕微碰撞 · B",
        "body": "回应道歉并确认对方情况。",
        "contentType": "DIALOGUE",
        "displayText": "唔緊要，你冇事呀？",
        "jyutping": "m4 gan2 jiu3 nei5 mou5 si6 aa3",
        "translation": "没关系，你没事吧？",
        "explanation": "回应道歉并确认对方情况。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-05.d3b",
        "requiresAudio": true,
        "requiresSpeaking": false
      },
      {
        "id": "cantonese.v6.content.lesson-05.d3c",
        "lessonId": "lesson-05",
        "stageId": "greetings-basic",
        "stepId": "lesson-05.d3c",
        "section": "04-真實對話",
        "sortOrder": 27,
        "title": "輕微碰撞 · A",
        "body": "回应关心；此处道谢词选择待人工审核。",
        "contentType": "DIALOGUE",
        "displayText": "冇事，多謝你。",
        "jyutping": "mou5 si6 do1 ze6 nei5",
        "translation": "没事，谢谢你。",
        "explanation": "回应关心；此处道谢词选择待人工审核。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-05.d3c",
        "requiresAudio": true,
        "requiresSpeaking": false
      },
      {
        "id": "cantonese.v6.content.lesson-05.d3d",
        "lessonId": "lesson-05",
        "stageId": "greetings-basic",
        "stepId": "lesson-05.d3d",
        "section": "04-真實對話",
        "sortOrder": 28,
        "title": "輕微碰撞 · B",
        "body": "结束短对话。",
        "contentType": "DIALOGUE",
        "displayText": "咁就好，拜拜。",
        "jyutping": "gam2 zau6 hou2 baai1 baai3",
        "translation": "那就好，再见。",
        "explanation": "结束短对话。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-05.d3d",
        "requiresAudio": true,
        "requiresSpeaking": false
      },
      {
        "id": "cantonese.v6.content.lesson-05.self-compare",
        "lessonId": "lesson-05",
        "stageId": "greetings-basic",
        "stepId": "lesson-05.self-compare",
        "section": "06-跟讀",
        "sortOrder": 29,
        "title": "自己比較：禮貌開場",
        "body": "先听审核通过的标准音，再录自己的声音并 A/B 回听；不评分。",
        "contentType": "SPEAKING_PRACTICE",
        "displayText": "唔該，可唔可以幫我開門？",
        "jyutping": "m4 goi1 ho2 m4 ho2 ji5 bong1 ngo5 hoi1 mun4",
        "translation": "练习礼貌请求",
        "explanation": "先听审核通过的标准音，再录自己的声音并 A/B 回听；不评分。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-05.self-compare",
        "requiresAudio": true,
        "requiresSpeaking": true
      },
      {
        "id": "cantonese.v6.content.lesson-05.review",
        "lessonId": "lesson-05",
        "stageId": "greetings-basic",
        "stepId": "lesson-05.review",
        "section": "08-回顧",
        "sortOrder": 30,
        "title": "見面與禮貌用語回顧",
        "body": "「唔該」和「多謝」不能只看中文译词，须结合是否请求帮助、服务或礼物。",
        "contentType": "SUMMARY",
        "displayText": null,
        "jyutping": null,
        "translation": "复习",
        "explanation": "「唔該」和「多謝」不能只看中文译词，须结合是否请求帮助、服务或礼物。",
        "usageNote": null,
        "audioId": null,
        "requiresAudio": false,
        "requiresSpeaking": false
      }
    ],
    "questions": [
      {
        "id": "cantonese.v6.question.lesson-05.greet-morning",
        "lessonId": "lesson-05",
        "stageId": "greetings-basic",
        "type": "SINGLE_SELECT",
        "prompt": "早上遇到熟人，想明确说“早上好”，选哪句？",
        "options": [
          {
            "id": "a",
            "text": "早晨！"
          },
          {
            "id": "b",
            "text": "好耐冇見！"
          },
          {
            "id": "c",
            "text": "近排點呀？"
          },
          {
            "id": "d",
            "text": "下次見！"
          }
        ],
        "explanation": "几句都可能用于寒暄，但只有「早晨」明确是早上招呼。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-05.morning",
          "cantonese.v6.content.lesson-05.long-time",
          "cantonese.v6.content.lesson-05.how-lately",
          "cantonese.v6.content.lesson-05.see-you"
        ],
        "audioId": null,
        "speakingReferenceId": null,
        "sortOrder": 0
      },
      {
        "id": "cantonese.v6.question.lesson-05.long-time",
        "lessonId": "lesson-05",
        "stageId": "greetings-basic",
        "type": "SINGLE_SELECT",
        "prompt": "很久没见的朋友再见面，哪句直接点出“好久不见”？",
        "options": [
          {
            "id": "a",
            "text": "好耐冇見。"
          },
          {
            "id": "b",
            "text": "近排點呀？"
          },
          {
            "id": "c",
            "text": "我幾好，你呢？"
          },
          {
            "id": "d",
            "text": "下次見。"
          }
        ],
        "explanation": "几句都可出现在同一段寒暄中，但「好耐冇見」直接说明久未相见。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-05.long-time",
          "cantonese.v6.content.lesson-05.how-lately",
          "cantonese.v6.content.lesson-05.im-good",
          "cantonese.v6.content.lesson-05.see-you"
        ],
        "audioId": null,
        "speakingReferenceId": null,
        "sortOrder": 1
      },
      {
        "id": "cantonese.v6.question.lesson-05.ask-help",
        "lessonId": "lesson-05",
        "stageId": "greetings-basic",
        "type": "SINGLE_SELECT",
        "prompt": "想请人帮忙开门，哪句较有礼貌？",
        "options": [
          {
            "id": "a",
            "text": "唔該，可唔可以幫我開門？"
          },
          {
            "id": "b",
            "text": "多謝"
          },
          {
            "id": "c",
            "text": "對唔住"
          },
          {
            "id": "d",
            "text": "唔使客氣"
          }
        ],
        "explanation": "第一句用「唔該」礼貌地提出尚未完成的请求；「多謝」是感谢，「對唔住」是道歉，「唔使客氣」是回应感谢。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-05.please",
          "cantonese.v6.content.lesson-05.d2a",
          "cantonese.v6.content.lesson-05.thanks",
          "cantonese.v6.content.lesson-05.sorry",
          "cantonese.v6.content.lesson-05.youre-welcome"
        ],
        "audioId": null,
        "speakingReferenceId": null,
        "sortOrder": 2
      },
      {
        "id": "cantonese.v6.question.lesson-05.gift",
        "lessonId": "lesson-05",
        "stageId": "greetings-basic",
        "type": "SINGLE_SELECT",
        "prompt": "按照本课学习的常用表达，收到别人送你的礼物时，更适合选择哪一句？",
        "options": [
          {
            "id": "a",
            "text": "多謝"
          },
          {
            "id": "b",
            "text": "唔該"
          },
          {
            "id": "c",
            "text": "唔緊要"
          },
          {
            "id": "d",
            "text": "下次見"
          }
        ],
        "explanation": "本课把「多謝」用于收到礼物、明显恩惠等感谢语境。「唔該」在其他语境也可以表达礼貌或感谢；这里考的是本课学习的常见使用区分。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-05.thanks",
          "cantonese.v6.content.lesson-05.thanks-contrast",
          "cantonese.v6.content.lesson-05.no-matter",
          "cantonese.v6.content.lesson-05.see-you"
        ],
        "audioId": null,
        "speakingReferenceId": null,
        "sortOrder": 3
      },
      {
        "id": "cantonese.v6.question.lesson-05.service",
        "lessonId": "lesson-05",
        "stageId": "greetings-basic",
        "type": "SINGLE_SELECT",
        "prompt": "别人帮你推开门后，本课对话用哪句道谢？",
        "options": [
          {
            "id": "a",
            "text": "唔該晒！"
          },
          {
            "id": "b",
            "text": "唔使客氣。"
          },
          {
            "id": "c",
            "text": "對唔住。"
          },
          {
            "id": "d",
            "text": "我冇留意。"
          }
        ],
        "explanation": "「唔該晒」感谢帮助；「唔使客氣」由对方回应。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-05.please",
          "cantonese.v6.content.lesson-05.d2c",
          "cantonese.v6.content.lesson-05.youre-welcome",
          "cantonese.v6.content.lesson-05.sorry"
        ],
        "audioId": null,
        "speakingReferenceId": null,
        "sortOrder": 4
      },
      {
        "id": "cantonese.v6.question.lesson-05.sorry-response",
        "lessonId": "lesson-05",
        "stageId": "greetings-basic",
        "type": "SINGLE_SELECT",
        "prompt": "有人轻轻碰到你并道歉，可怎样回应？",
        "options": [
          {
            "id": "a",
            "text": "唔緊要。"
          },
          {
            "id": "b",
            "text": "多謝你送畀我。"
          },
          {
            "id": "c",
            "text": "我走先喇。"
          },
          {
            "id": "d",
            "text": "可唔可以幫我開門？"
          }
        ],
        "explanation": "「唔緊要」可回应轻微道歉。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-05.no-matter",
          "cantonese.v6.content.lesson-05.d3b"
        ],
        "audioId": null,
        "speakingReferenceId": null,
        "sortOrder": 5
      },
      {
        "id": "cantonese.v6.question.lesson-05.reply-how",
        "lessonId": "lesson-05",
        "stageId": "greetings-basic",
        "type": "SINGLE_SELECT",
        "prompt": "对方问「近排點呀？」，哪句是自然接话？",
        "options": [
          {
            "id": "a",
            "text": "我幾好，你呢？"
          },
          {
            "id": "b",
            "text": "好耐冇見，你呢？"
          },
          {
            "id": "c",
            "text": "多謝你送畀我。"
          },
          {
            "id": "d",
            "text": "我走先喇，下次見。"
          }
        ],
        "explanation": "先回答自己的近况，再回问对方；其余分别是重新寒暄、收礼道谢和告别。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-05.how-lately",
          "cantonese.v6.content.lesson-05.im-good",
          "cantonese.v6.content.lesson-05.long-time",
          "cantonese.v6.content.lesson-05.gift-thanks",
          "cantonese.v6.content.lesson-05.bye"
        ],
        "audioId": null,
        "speakingReferenceId": null,
        "sortOrder": 6
      },
      {
        "id": "cantonese.v6.question.lesson-05.bye-context",
        "lessonId": "lesson-05",
        "stageId": "greetings-basic",
        "type": "SINGLE_SELECT",
        "prompt": "准备结束短谈时，哪句更贴合？",
        "options": [
          {
            "id": "a",
            "text": "我走先喇，下次見。"
          },
          {
            "id": "b",
            "text": "可唔可以幫我開門？"
          },
          {
            "id": "c",
            "text": "對唔住，我冇留意。"
          },
          {
            "id": "d",
            "text": "你冇事呀？"
          }
        ],
        "explanation": "「我走先喇，下次見」用于告别。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-05.bye"
        ],
        "audioId": null,
        "speakingReferenceId": null,
        "sortOrder": 7
      },
      {
        "id": "cantonese.v6.question.lesson-05.thanks-multi",
        "lessonId": "lesson-05",
        "stageId": "greetings-basic",
        "type": "SINGLE_SELECT",
        "prompt": "按照本课学习的常用表达，别人帮你开门后，更适合选择哪一句？",
        "options": [
          {
            "id": "a",
            "text": "唔該"
          },
          {
            "id": "b",
            "text": "多謝"
          },
          {
            "id": "c",
            "text": "唔使客氣"
          },
          {
            "id": "d",
            "text": "對唔住"
          }
        ],
        "explanation": "本课把「唔該」作为别人提供帮助、服务或礼貌请求时的常用表达。「多謝」也可以表达感谢；这里考的是本课学习的常见使用区分，不是判断另一种说法绝对错误。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-05.please",
          "cantonese.v6.content.lesson-05.thanks",
          "cantonese.v6.content.lesson-05.youre-welcome",
          "cantonese.v6.content.lesson-05.sorry"
        ],
        "audioId": null,
        "speakingReferenceId": null,
        "sortOrder": 8
      },
      {
        "id": "cantonese.v6.question.lesson-05.apology-multi",
        "lessonId": "lesson-05",
        "stageId": "greetings-basic",
        "type": "MULTI_SELECT",
        "prompt": "轻微碰撞的对话中，哪些表达可以自然出现？（多选）",
        "options": [
          {
            "id": "a",
            "text": "道歉者说「對唔住」"
          },
          {
            "id": "b",
            "text": "对方说「唔緊要」"
          },
          {
            "id": "c",
            "text": "道歉者说「唔使客氣」"
          },
          {
            "id": "d",
            "text": "对方关心「你冇事呀？」"
          }
        ],
        "explanation": "道歉、体谅和关心可按对话角色依次衔接；「唔使客氣」通常是回应感谢，不是这段道歉对话中的表达。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-05.sorry",
          "cantonese.v6.content.lesson-05.no-matter",
          "cantonese.v6.content.lesson-05.youre-welcome",
          "cantonese.v6.content.lesson-05.d3a",
          "cantonese.v6.content.lesson-05.d3b"
        ],
        "audioId": null,
        "speakingReferenceId": null,
        "sortOrder": 9
      },
      {
        "id": "cantonese.v6.question.lesson-05.thanks-false",
        "lessonId": "lesson-05",
        "stageId": "greetings-basic",
        "type": "TRUE_FALSE",
        "prompt": "「唔該」和「多謝」在所有场景都可以无差别交换。",
        "options": [
          {
            "id": "a",
            "text": "正确"
          },
          {
            "id": "b",
            "text": "错误"
          }
        ],
        "explanation": "两词侧重的场合不同，不能机械互换。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-05.thanks-contrast"
        ],
        "audioId": null,
        "speakingReferenceId": null,
        "sortOrder": 10
      },
      {
        "id": "cantonese.v6.question.lesson-05.review-true",
        "lessonId": "lesson-05",
        "stageId": "greetings-basic",
        "type": "TRUE_FALSE",
        "prompt": "课程对话里，「唔使客氣」可用于回应别人道谢。",
        "options": [
          {
            "id": "a",
            "text": "正确"
          },
          {
            "id": "b",
            "text": "错误"
          }
        ],
        "explanation": "「唔使客氣」可以用来回应对方的道谢。本课帮助场景中，对方说「唔該晒」后，可以回应「唔使客氣」。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-05.youre-welcome",
          "cantonese.v6.content.lesson-05.d2d"
        ],
        "audioId": null,
        "speakingReferenceId": null,
        "sortOrder": 11
      },
      {
        "id": "cantonese.v6.question.lesson-05.listen-morning",
        "lessonId": "lesson-05",
        "stageId": "greetings-basic",
        "type": "LISTENING",
        "prompt": "听标准音，选择听到的招呼。",
        "options": [
          {
            "id": "a",
            "text": "早晨"
          },
          {
            "id": "b",
            "text": "多謝"
          },
          {
            "id": "c",
            "text": "對唔住"
          },
          {
            "id": "d",
            "text": "唔緊要"
          }
        ],
        "explanation": "听到「早晨」时选它；这句是早上见面时的招呼，不是道谢或道歉。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-05.morning"
        ],
        "audioId": "cantonese.v6.audio.lesson-05.morning",
        "speakingReferenceId": null,
        "sortOrder": 12
      },
      {
        "id": "cantonese.v6.question.lesson-05.listen-thanks",
        "lessonId": "lesson-05",
        "stageId": "greetings-basic",
        "type": "LISTENING",
        "prompt": "听标准音，选择听到的道谢语。",
        "options": [
          {
            "id": "a",
            "text": "唔該晒"
          },
          {
            "id": "b",
            "text": "下次見"
          },
          {
            "id": "c",
            "text": "好耐冇見"
          },
          {
            "id": "d",
            "text": "唔使客氣"
          }
        ],
        "explanation": "「唔該晒」表达对方提供帮助后的谢意；「唔使客氣」是对方回应感谢，两个表达的对话角色不同。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-05.d2c"
        ],
        "audioId": "cantonese.v6.audio.lesson-05.d2c",
        "speakingReferenceId": null,
        "sortOrder": 13
      },
      {
        "id": "cantonese.v6.question.lesson-05.listen-apology",
        "lessonId": "lesson-05",
        "stageId": "greetings-basic",
        "type": "LISTENING",
        "prompt": "听标准音，选择听到的回应。",
        "options": [
          {
            "id": "a",
            "text": "唔緊要，你冇事呀？"
          },
          {
            "id": "b",
            "text": "我幾好，你呢？"
          },
          {
            "id": "c",
            "text": "得，冇問題。"
          },
          {
            "id": "d",
            "text": "我走先喇。"
          }
        ],
        "explanation": "「唔緊要」回应对方的道歉；接着问「你冇事呀？」是在关心对方是否安好。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-05.d3b"
        ],
        "audioId": "cantonese.v6.audio.lesson-05.d3b",
        "speakingReferenceId": null,
        "sortOrder": 14
      },
      {
        "id": "cantonese.v6.question.lesson-05.speak-morning",
        "lessonId": "lesson-05",
        "stageId": "greetings-basic",
        "type": "SPEAKING",
        "prompt": "情景：早上遇到熟人。听标准音，录下「早晨」并自行比较。",
        "options": [],
        "explanation": "本题只做本机 A/B 回听，不给 AI 分数。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-05.morning"
        ],
        "audioId": "cantonese.v6.audio.lesson-05.morning",
        "speakingReferenceId": "cantonese.v6.content.lesson-05.morning",
        "sortOrder": 15
      },
      {
        "id": "cantonese.v6.question.lesson-05.speak-help",
        "lessonId": "lesson-05",
        "stageId": "greetings-basic",
        "type": "SPEAKING",
        "prompt": "情景：请别人帮你开门。听标准音，录下礼貌请求并自行比较。",
        "options": [],
        "explanation": "对照课程的完整请求句，自主回听。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-05.d2a"
        ],
        "audioId": "cantonese.v6.audio.lesson-05.d2a",
        "speakingReferenceId": "cantonese.v6.content.lesson-05.d2a",
        "sortOrder": 16
      },
      {
        "id": "cantonese.v6.question.lesson-05.challenge-open",
        "lessonId": "lesson-05",
        "stageId": "greetings-basic",
        "type": "SINGLE_SELECT",
        "prompt": "情景挑战：陌生人帮你开了门，下一句怎样自然衔接？",
        "options": [
          {
            "id": "a",
            "text": "唔該晒！"
          },
          {
            "id": "b",
            "text": "好耐冇見！"
          },
          {
            "id": "c",
            "text": "我冇留意。"
          },
          {
            "id": "d",
            "text": "你冇事呀？"
          }
        ],
        "explanation": "对帮助致谢，接着可听到「唔使客氣」。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-05.d2a",
          "cantonese.v6.content.lesson-05.d2b",
          "cantonese.v6.content.lesson-05.d2c",
          "cantonese.v6.content.lesson-05.d2d"
        ],
        "audioId": null,
        "speakingReferenceId": null,
        "sortOrder": 17
      }
    ],
    "audio": [
      {
        "id": "cantonese.v6.audio.lesson-05.morning",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "a76ba99f30978d37a0ab414a085af701786c3bd6e5f24962b4ad92dd3596fad9",
        "fileSize": 4896
      },
      {
        "id": "cantonese.v6.audio.lesson-05.hello",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "de6f0cbb14ff5f9aaf28d91010a9ff8c3b00ab91ecfbc8275129eff13c4369df",
        "fileSize": 4320
      },
      {
        "id": "cantonese.v6.audio.lesson-05.long-time",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "2202682f5485c8478b6c486b9b0cb0abea5d35123f01e0837407ec47856a06d9",
        "fileSize": 6336
      },
      {
        "id": "cantonese.v6.audio.lesson-05.please",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "cf6958c4bb91e14bfc9d5a7ef6b216cac7fcefa1d7f80be5d54454615384b1e8",
        "fileSize": 4608
      },
      {
        "id": "cantonese.v6.audio.lesson-05.thanks",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "fcc2b8b622985aa411ad0abfbd3d552181575bf5871fefe1a8a2d5358f93f435",
        "fileSize": 4752
      },
      {
        "id": "cantonese.v6.audio.lesson-05.youre-welcome",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "b68c2e7b69d7585dc2dac9b6e1314b03880810c24ff55fc05d14b00dfaf80440",
        "fileSize": 6336
      },
      {
        "id": "cantonese.v6.audio.lesson-05.sorry",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "8985a34e8519942e064f75de4f72b4d7649b620ca0a71853b45affcf7d19bd8e",
        "fileSize": 5184
      },
      {
        "id": "cantonese.v6.audio.lesson-05.no-matter",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "305e15d7a0d8389d93814db8139891bc111d0ee3642ce414e1e56587e2490ed7",
        "fileSize": 5328
      },
      {
        "id": "cantonese.v6.audio.lesson-05.see-you",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "a55bd4b01853a2f77886814f3fa635e6efb80e4ad32dbf55652fff14b1ee1ef9",
        "fileSize": 5616
      },
      {
        "id": "cantonese.v6.audio.lesson-05.thanks-contrast",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "7b942ec45d61160a7a36b8d48cc94201f91c949a368a6502beb5f544110105c4",
        "fileSize": 6048
      },
      {
        "id": "cantonese.v6.audio.lesson-05.thanks-phrase",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "69784467fec12e70545907a67e10c8e9f1a1023099482496d092e16523bffc07",
        "fileSize": 5616
      },
      {
        "id": "cantonese.v6.audio.lesson-05.how-lately",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "021bd85fd9b7f2337fc81bdc044c3c6ffc8e4eba679bc38f49ea06cffb34f4f6",
        "fileSize": 6192
      },
      {
        "id": "cantonese.v6.audio.lesson-05.im-good",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "53b4fdc1c4cf1edcdb5231ba53432dedd3093e22eb606f8bdc6f196393d2cab2",
        "fileSize": 7056
      },
      {
        "id": "cantonese.v6.audio.lesson-05.excuse-question",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "1c41e0f7832240609e7b6be96f4ae976035c1d3d95ec877cd64adf039e1707d9",
        "fileSize": 9648
      },
      {
        "id": "cantonese.v6.audio.lesson-05.gift-thanks",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "98ec203441f78cc8f07a87e58752feecfcbcf6b11ea0ca12939aad25d492df23",
        "fileSize": 7776
      },
      {
        "id": "cantonese.v6.audio.lesson-05.bye",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "90b94608afccb76416fc68ca34964f58ae798f051d2b8bfd6477302824c74d79",
        "fileSize": 9072
      },
      {
        "id": "cantonese.v6.audio.lesson-05.d1a",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "4c77d6cfcc7d2493830902f0920b4bc8a7b947840dd648fda61fe5b50d057a62",
        "fileSize": 11376
      },
      {
        "id": "cantonese.v6.audio.lesson-05.d1b",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "7a1f995b3275e59edd674ee805efa7bcf0047fdb72694c46b66b0485912c6824",
        "fileSize": 8208
      },
      {
        "id": "cantonese.v6.audio.lesson-05.d1c",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "53b4fdc1c4cf1edcdb5231ba53432dedd3093e22eb606f8bdc6f196393d2cab2",
        "fileSize": 7056
      },
      {
        "id": "cantonese.v6.audio.lesson-05.d1d",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "6ab6d04e4ca259ecb9a1d847d0d78fca90aedbc1e1d7d6051591b3f15f720bf2",
        "fileSize": 12096
      },
      {
        "id": "cantonese.v6.audio.lesson-05.d2a",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "42c2613cf98a621016be4a91c385e5733c988d37d1fb875b5bac72a7bfb99ec6",
        "fileSize": 10512
      },
      {
        "id": "cantonese.v6.audio.lesson-05.d2b",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "5574097ffc2c67a64aa1cefaf6d56a779a5da598a638af844415e5d2f6e14154",
        "fileSize": 6624
      },
      {
        "id": "cantonese.v6.audio.lesson-05.d2c",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "4de58ed6166d2014622738f0a3c4de95cae591b3ecd7536848007ce6c17b3d8c",
        "fileSize": 5616
      },
      {
        "id": "cantonese.v6.audio.lesson-05.d2d",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "93a197185d931d102cdecf7d13f2cbf147fad84df0cf2ea8073eb6b8c0047d89",
        "fileSize": 6336
      },
      {
        "id": "cantonese.v6.audio.lesson-05.d3a",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "50b548567e7b5e644b5595c1e13ea1ef02216af3dd6f83c11a42dc34b47600e9",
        "fileSize": 8640
      },
      {
        "id": "cantonese.v6.audio.lesson-05.d3b",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "5fe51b442ceb165ed29df43caebbbb2d85199fb6c3ad788407a205a0e03dd4f5",
        "fileSize": 8496
      },
      {
        "id": "cantonese.v6.audio.lesson-05.d3c",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "64ffc33ac9cdbda703c852ce5f615e460c17ecf7114fb820bef96f3e9c41deab",
        "fileSize": 7488
      },
      {
        "id": "cantonese.v6.audio.lesson-05.d3d",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "72151e87a29524c5288b6f3b180b12ca858cfca06d156a38d5489b7f1dcbd2d8",
        "fileSize": 7920
      },
      {
        "id": "cantonese.v6.audio.lesson-05.self-compare",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "42c2613cf98a621016be4a91c385e5733c988d37d1fb875b5bac72a7bfb99ec6",
        "fileSize": 10512
      }
    ]
  },
  {
    "id": "lesson-06",
    "lessonNumber": 6,
    "title": "問路與出行",
    "subtitle": "問位置、聽方向、再確認",
    "description": "練習步行問路、時間距離及上車前確認。",
    "sortOrder": 6,
    "prerequisiteLessonId": "lesson-05",
    "readiness": "READY",
    "assessmentAvailability": "READY",
    "questionCount": 20,
    "approvedQuestionCount": 18,
    "content": [
      {
        "id": "cantonese.v6.content.lesson-06.intro",
        "lessonId": "lesson-06",
        "stageId": "directions-travel",
        "stepId": "lesson-06.intro",
        "section": "01-場景介紹",
        "sortOrder": 0,
        "title": "先問地方，再確認路線",
        "body": "本课分为步行方向、时间距离和乘车确认；地名与实际路线仅作情境，不构成真实导航建议。",
        "contentType": "CONCEPT",
        "displayText": null,
        "jyutping": null,
        "translation": "学习在香港问路",
        "explanation": "本课分为步行方向、时间距离和乘车确认；地名与实际路线仅作情境，不构成真实导航建议。",
        "usageNote": null,
        "audioId": null,
        "requiresAudio": false,
        "requiresSpeaking": false
      },
      {
        "id": "cantonese.v6.content.lesson-06.station",
        "lessonId": "lesson-06",
        "stageId": "directions-travel",
        "stepId": "lesson-06.station",
        "section": "02-關鍵詞",
        "sortOrder": 1,
        "title": "地鐵站",
        "body": "询问车站位置时使用；实际港铁线路以现场信息为准。",
        "contentType": "WORD",
        "displayText": "地鐵站",
        "jyutping": "dei6 tit3 zaam6",
        "translation": "港铁车站",
        "explanation": "询问车站位置时使用；实际港铁线路以现场信息为准。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-06.station",
        "requiresAudio": true,
        "requiresSpeaking": true
      },
      {
        "id": "cantonese.v6.content.lesson-06.where",
        "lessonId": "lesson-06",
        "stageId": "directions-travel",
        "stepId": "lesson-06.where",
        "section": "02-關鍵詞",
        "sortOrder": 2,
        "title": "邊度",
        "body": "问位置的常见口语词。",
        "contentType": "WORD",
        "displayText": "邊度",
        "jyutping": "bin1 dou6",
        "translation": "哪里",
        "explanation": "问位置的常见口语词。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-06.where",
        "requiresAudio": true,
        "requiresSpeaking": false
      },
      {
        "id": "cantonese.v6.content.lesson-06.how",
        "lessonId": "lesson-06",
        "stageId": "directions-travel",
        "stepId": "lesson-06.how",
        "section": "02-關鍵詞",
        "sortOrder": 3,
        "title": "點樣",
        "body": "问方法或路线，需与「邊度」区别。",
        "contentType": "WORD",
        "displayText": "點樣",
        "jyutping": "dim2 joeng2",
        "translation": "怎样",
        "explanation": "问方法或路线，需与「邊度」区别。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-06.how",
        "requiresAudio": true,
        "requiresSpeaking": false
      },
      {
        "id": "cantonese.v6.content.lesson-06.straight",
        "lessonId": "lesson-06",
        "stageId": "directions-travel",
        "stepId": "lesson-06.straight",
        "section": "02-關鍵詞",
        "sortOrder": 4,
        "title": "一直行",
        "body": "表示沿目前方向继续步行；整句粤拼待人工确认。",
        "contentType": "WORD",
        "displayText": "一直行",
        "jyutping": "jat1 zik6 haang4",
        "translation": "一直走",
        "explanation": "表示沿目前方向继续步行；整句粤拼待人工确认。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-06.straight",
        "requiresAudio": true,
        "requiresSpeaking": true
      },
      {
        "id": "cantonese.v6.content.lesson-06.left",
        "lessonId": "lesson-06",
        "stageId": "directions-travel",
        "stepId": "lesson-06.left",
        "section": "02-關鍵詞",
        "sortOrder": 5,
        "title": "轉左",
        "body": "与「轉右」形成最基本的方向对比。",
        "contentType": "WORD",
        "displayText": "轉左",
        "jyutping": "zyun2 zo2",
        "translation": "向左转",
        "explanation": "与「轉右」形成最基本的方向对比。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-06.left",
        "requiresAudio": true,
        "requiresSpeaking": true
      },
      {
        "id": "cantonese.v6.content.lesson-06.right",
        "lessonId": "lesson-06",
        "stageId": "directions-travel",
        "stepId": "lesson-06.right",
        "section": "02-關鍵詞",
        "sortOrder": 6,
        "title": "轉右",
        "body": "听清左、右，再确认路口位置。",
        "contentType": "WORD",
        "displayText": "轉右",
        "jyutping": "zyun2 jau6",
        "translation": "向右转",
        "explanation": "听清左、右，再确认路口位置。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-06.right",
        "requiresAudio": true,
        "requiresSpeaking": true
      },
      {
        "id": "cantonese.v6.content.lesson-06.cross",
        "lessonId": "lesson-06",
        "stageId": "directions-travel",
        "stepId": "lesson-06.cross",
        "section": "02-關鍵詞",
        "sortOrder": 7,
        "title": "過馬路",
        "body": "涉及安全时以实际交通灯和路况为准。",
        "contentType": "WORD",
        "displayText": "過馬路",
        "jyutping": "gwo3 maa5 lou6",
        "translation": "过马路",
        "explanation": "涉及安全时以实际交通灯和路况为准。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-06.cross",
        "requiresAudio": true,
        "requiresSpeaking": false
      },
      {
        "id": "cantonese.v6.content.lesson-06.next-stop",
        "lessonId": "lesson-06",
        "stageId": "directions-travel",
        "stepId": "lesson-06.next-stop",
        "section": "02-關鍵詞",
        "sortOrder": 8,
        "title": "下一站",
        "body": "乘车时询问或确认站名。",
        "contentType": "WORD",
        "displayText": "下一站",
        "jyutping": "haa6 jat1 zaam6",
        "translation": "下一站",
        "explanation": "乘车时询问或确认站名。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-06.next-stop",
        "requiresAudio": true,
        "requiresSpeaking": false
      },
      {
        "id": "cantonese.v6.content.lesson-06.where-station",
        "lessonId": "lesson-06",
        "stageId": "directions-travel",
        "stepId": "lesson-06.where-station",
        "section": "03-核心句型",
        "sortOrder": 9,
        "title": "唔好意思，地鐵站喺邊度？",
        "body": "向陌生人问路先用礼貌开场。",
        "contentType": "SENTENCE",
        "displayText": "唔好意思，地鐵站喺邊度？",
        "jyutping": "m4 hou2 ji3 si3 dei6 tit3 zaam6 hai2 bin1 dou6",
        "translation": "不好意思，地铁站在哪里？",
        "explanation": "向陌生人问路先用礼貌开场。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-06.where-station",
        "requiresAudio": true,
        "requiresSpeaking": true
      },
      {
        "id": "cantonese.v6.content.lesson-06.how-go",
        "lessonId": "lesson-06",
        "stageId": "directions-travel",
        "stepId": "lesson-06.how-go",
        "section": "03-核心句型",
        "sortOrder": 10,
        "title": "請問點樣去地鐵站？",
        "body": "重点是问路线，而不只问地点。",
        "contentType": "SENTENCE",
        "displayText": "請問點樣去地鐵站？",
        "jyutping": "cing2 man6 dim2 joeng2 heoi3 dei6 tit3 zaam6",
        "translation": "请问怎样去地铁站？",
        "explanation": "重点是问路线，而不只问地点。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-06.how-go",
        "requiresAudio": true,
        "requiresSpeaking": true
      },
      {
        "id": "cantonese.v6.content.lesson-06.how-long",
        "lessonId": "lesson-06",
        "stageId": "directions-travel",
        "stepId": "lesson-06.how-long",
        "section": "03-核心句型",
        "sortOrder": 11,
        "title": "行過去要幾耐？",
        "body": "在听过方向之后询问步行时间。",
        "contentType": "SENTENCE",
        "displayText": "行過去要幾耐？",
        "jyutping": "haang4 gwo3 heoi3 jiu3 gei2 noi6",
        "translation": "走过去要多久？",
        "explanation": "在听过方向之后询问步行时间。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-06.how-long",
        "requiresAudio": true,
        "requiresSpeaking": true
      },
      {
        "id": "cantonese.v6.content.lesson-06.bus-go",
        "lessonId": "lesson-06",
        "stageId": "directions-travel",
        "stepId": "lesson-06.bus-go",
        "section": "03-核心句型",
        "sortOrder": 12,
        "title": "呢架車去唔去旺角？",
        "body": "上车前核对方向与目的地；实际班次须现场确认。",
        "contentType": "SENTENCE",
        "displayText": "呢架車去唔去旺角？",
        "jyutping": "ni1 gaa3 ce1 heoi3 m4 heoi3 wong6 gok3",
        "translation": "这辆车去不去旺角？",
        "explanation": "上车前核对方向与目的地；实际班次须现场确认。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-06.bus-go",
        "requiresAudio": true,
        "requiresSpeaking": true
      },
      {
        "id": "cantonese.v6.content.lesson-06.please-repeat",
        "lessonId": "lesson-06",
        "stageId": "directions-travel",
        "stepId": "lesson-06.please-repeat",
        "section": "03-核心句型",
        "sortOrder": 13,
        "title": "唔該，可唔可以講多次？",
        "body": "没听清指路时主动确认，避免误走。",
        "contentType": "SENTENCE",
        "displayText": "唔該，可唔可以講多次？",
        "jyutping": "m4 goi1 ho2 m4 ho2 ji5 gong2 do1 ci3",
        "translation": "劳驾，可以再说一次吗？",
        "explanation": "没听清指路时主动确认，避免误走。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-06.please-repeat",
        "requiresAudio": true,
        "requiresSpeaking": true
      },
      {
        "id": "cantonese.v6.content.lesson-06.direction-contrast",
        "lessonId": "lesson-06",
        "stageId": "directions-travel",
        "stepId": "lesson-06.direction-contrast",
        "section": "03-核心句型",
        "sortOrder": 14,
        "title": "邊度與點樣",
        "body": "「喺邊度」偏重位置；「點樣去」偏重走法。",
        "contentType": "CONTRAST",
        "displayText": "喺邊度？／點樣去？",
        "jyutping": "hai2 bin1 dou6 / dim2 joeng2 heoi3",
        "translation": "位置／方法",
        "explanation": "「喺邊度」偏重位置；「點樣去」偏重走法。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-06.direction-contrast",
        "requiresAudio": true,
        "requiresSpeaking": false
      },
      {
        "id": "cantonese.v6.content.lesson-06.junction-phrase",
        "lessonId": "lesson-06",
        "stageId": "directions-travel",
        "stepId": "lesson-06.junction-phrase",
        "section": "03-核心短語",
        "sortOrder": 15,
        "title": "前面個路口",
        "body": "常与「轉左／轉右」组合，形成清楚的方向提示；粤拼待人工核对。",
        "contentType": "PHRASE",
        "displayText": "前面個路口",
        "jyutping": "cin4 min6 go3 lou6 hau2",
        "translation": "前面的路口",
        "explanation": "常与「轉左／轉右」组合，形成清楚的方向提示；粤拼待人工核对。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-06.junction-phrase",
        "requiresAudio": true,
        "requiresSpeaking": true
      },
      {
        "id": "cantonese.v6.content.lesson-06.d1a",
        "lessonId": "lesson-06",
        "stageId": "directions-travel",
        "stepId": "lesson-06.d1a",
        "section": "04-真實對話",
        "sortOrder": 16,
        "title": "尋找車站 · A",
        "body": "先礼貌开场。",
        "contentType": "DIALOGUE",
        "displayText": "唔好意思，地鐵站喺邊度？",
        "jyutping": "m4 hou2 ji3 si3 dei6 tit3 zaam6 hai2 bin1 dou6",
        "translation": "不好意思，港铁站在哪里？",
        "explanation": "先礼貌开场。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-06.d1a",
        "requiresAudio": true,
        "requiresSpeaking": false
      },
      {
        "id": "cantonese.v6.content.lesson-06.d1b",
        "lessonId": "lesson-06",
        "stageId": "directions-travel",
        "stepId": "lesson-06.d1b",
        "section": "04-真實對話",
        "sortOrder": 17,
        "title": "尋找車站 · B",
        "body": "先直走再左转。",
        "contentType": "DIALOGUE",
        "displayText": "一直行，前面個路口轉左。",
        "jyutping": "jat1 zik6 haang4 cin4 min6 go3 lou6 hau2 zyun2 zo2",
        "translation": "一直走，在前面路口左转。",
        "explanation": "先直走再左转。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-06.d1b",
        "requiresAudio": true,
        "requiresSpeaking": false
      },
      {
        "id": "cantonese.v6.content.lesson-06.d1c",
        "lessonId": "lesson-06",
        "stageId": "directions-travel",
        "stepId": "lesson-06.d1c",
        "section": "04-真實對話",
        "sortOrder": 18,
        "title": "尋找車站 · A",
        "body": "复述关键信息以确认。",
        "contentType": "DIALOGUE",
        "displayText": "係咪過咗馬路就到？",
        "jyutping": "hai6 mai6 gwo3 zo2 maa5 lou6 zau6 dou3",
        "translation": "是不是过了马路就到了？",
        "explanation": "复述关键信息以确认。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-06.d1c",
        "requiresAudio": true,
        "requiresSpeaking": false
      },
      {
        "id": "cantonese.v6.content.lesson-06.d1d",
        "lessonId": "lesson-06",
        "stageId": "directions-travel",
        "stepId": "lesson-06.d1d",
        "section": "04-真實對話",
        "sortOrder": 19,
        "title": "尋找車站 · B",
        "body": "确认目的地。",
        "contentType": "DIALOGUE",
        "displayText": "係，過咗馬路就見到。",
        "jyutping": "hai6 gwo3 zo2 maa5 lou6 zau6 gin3 dou3",
        "translation": "是，过马路就看见。",
        "explanation": "确认目的地。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-06.d1d",
        "requiresAudio": true,
        "requiresSpeaking": false
      },
      {
        "id": "cantonese.v6.content.lesson-06.d1e",
        "lessonId": "lesson-06",
        "stageId": "directions-travel",
        "stepId": "lesson-06.d1e",
        "section": "04-真實對話",
        "sortOrder": 20,
        "title": "尋找車站 · A",
        "body": "向指路者道谢。",
        "contentType": "DIALOGUE",
        "displayText": "唔該晒！",
        "jyutping": "m4 goi1 saai3",
        "translation": "十分感谢。",
        "explanation": "向指路者道谢。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-06.d1e",
        "requiresAudio": true,
        "requiresSpeaking": false
      },
      {
        "id": "cantonese.v6.content.lesson-06.d2a",
        "lessonId": "lesson-06",
        "stageId": "directions-travel",
        "stepId": "lesson-06.d2a",
        "section": "04-真實對話",
        "sortOrder": 21,
        "title": "確認時間 · A",
        "body": "问步行耗时。",
        "contentType": "DIALOGUE",
        "displayText": "行過去要幾耐？",
        "jyutping": "haang4 gwo3 heoi3 jiu3 gei2 noi6",
        "translation": "走过去要多久？",
        "explanation": "问步行耗时。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-06.d2a",
        "requiresAudio": true,
        "requiresSpeaking": false
      },
      {
        "id": "cantonese.v6.content.lesson-06.d2b",
        "lessonId": "lesson-06",
        "stageId": "directions-travel",
        "stepId": "lesson-06.d2b",
        "section": "04-真實對話",
        "sortOrder": 22,
        "title": "確認時間 · B",
        "body": "时间是对话示例，不是实际地理承诺。",
        "contentType": "DIALOGUE",
        "displayText": "大概十分鐘。",
        "jyutping": "daai6 koi3 sap6 fan1 zung1",
        "translation": "大约十分钟。",
        "explanation": "时间是对话示例，不是实际地理承诺。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-06.d2b",
        "requiresAudio": true,
        "requiresSpeaking": false
      },
      {
        "id": "cantonese.v6.content.lesson-06.d2c",
        "lessonId": "lesson-06",
        "stageId": "directions-travel",
        "stepId": "lesson-06.d2c",
        "section": "04-真實對話",
        "sortOrder": 23,
        "title": "確認時間 · A",
        "body": "分辨路线是否需要转向。",
        "contentType": "DIALOGUE",
        "displayText": "一直行，定係要轉彎？",
        "jyutping": "jat1 zik6 haang4 ding6 hai6 jiu3 zyun2 waan4",
        "translation": "一直走，还是要转弯？",
        "explanation": "分辨路线是否需要转向。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-06.d2c",
        "requiresAudio": true,
        "requiresSpeaking": false
      },
      {
        "id": "cantonese.v6.content.lesson-06.d2d",
        "lessonId": "lesson-06",
        "stageId": "directions-travel",
        "stepId": "lesson-06.d2d",
        "section": "04-真實對話",
        "sortOrder": 24,
        "title": "確認時間 · B",
        "body": "给出路口和方向两项信息。",
        "contentType": "DIALOGUE",
        "displayText": "行到個路口轉右。",
        "jyutping": "haang4 dou3 go3 lou6 hau2 zyun2 jau6",
        "translation": "走到路口右转。",
        "explanation": "给出路口和方向两项信息。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-06.d2d",
        "requiresAudio": true,
        "requiresSpeaking": false
      },
      {
        "id": "cantonese.v6.content.lesson-06.d3a",
        "lessonId": "lesson-06",
        "stageId": "directions-travel",
        "stepId": "lesson-06.d3a",
        "section": "04-真實對話",
        "sortOrder": 25,
        "title": "上車前確認 · A",
        "body": "上车前确认目的地。",
        "contentType": "DIALOGUE",
        "displayText": "唔該，呢架車去唔去旺角？",
        "jyutping": "m4 goi1 ni1 gaa3 ce1 heoi3 m4 heoi3 wong6 gok3",
        "translation": "劳驾，这辆车去不去旺角？",
        "explanation": "上车前确认目的地。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-06.d3a",
        "requiresAudio": true,
        "requiresSpeaking": false
      },
      {
        "id": "cantonese.v6.content.lesson-06.d3b",
        "lessonId": "lesson-06",
        "stageId": "directions-travel",
        "stepId": "lesson-06.d3b",
        "section": "04-真實對話",
        "sortOrder": 26,
        "title": "上車前確認 · B",
        "body": "对话示例；实际路线仍须以现场信息为准。",
        "contentType": "DIALOGUE",
        "displayText": "去，你可以上車。",
        "jyutping": "heoi3 nei5 ho2 ji5 soeng5 ce1",
        "translation": "去，你可以上车。",
        "explanation": "对话示例；实际路线仍须以现场信息为准。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-06.d3b",
        "requiresAudio": true,
        "requiresSpeaking": false
      },
      {
        "id": "cantonese.v6.content.lesson-06.d3c",
        "lessonId": "lesson-06",
        "stageId": "directions-travel",
        "stepId": "lesson-06.d3c",
        "section": "04-真實對話",
        "sortOrder": 27,
        "title": "上車前確認 · A",
        "body": "进一步确认下车站。",
        "contentType": "DIALOGUE",
        "displayText": "請問喺邊個站落車？",
        "jyutping": "cing2 man6 hai2 bin1 go3 zaam6 lok6 ce1",
        "translation": "请问在哪一站下车？",
        "explanation": "进一步确认下车站。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-06.d3c",
        "requiresAudio": true,
        "requiresSpeaking": false
      },
      {
        "id": "cantonese.v6.content.lesson-06.d3d",
        "lessonId": "lesson-06",
        "stageId": "directions-travel",
        "stepId": "lesson-06.d3d",
        "section": "04-真實對話",
        "sortOrder": 28,
        "title": "上車前確認 · B",
        "body": "不知道时不编造路线。",
        "contentType": "DIALOGUE",
        "displayText": "我唔肯定，你睇下車上面嘅站牌。",
        "jyutping": "ngo5 m4 hang2 ding6 nei5 tai2 haa5 ce1 soeng6 min6 ge3 zaam6 paai4",
        "translation": "我不确定，请看车上的站牌。",
        "explanation": "不知道时不编造路线。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-06.d3d",
        "requiresAudio": true,
        "requiresSpeaking": false
      },
      {
        "id": "cantonese.v6.content.lesson-06.d4a",
        "lessonId": "lesson-06",
        "stageId": "directions-travel",
        "stepId": "lesson-06.d4a",
        "section": "04-真實對話",
        "sortOrder": 29,
        "title": "沒聽清路線 · A",
        "body": "请对方重复。",
        "contentType": "DIALOGUE",
        "displayText": "唔該，可唔可以講多次？",
        "jyutping": "m4 goi1 ho2 m4 ho2 ji5 gong2 do1 ci3",
        "translation": "劳驾，可以再说一次吗？",
        "explanation": "请对方重复。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-06.d4a",
        "requiresAudio": true,
        "requiresSpeaking": true
      },
      {
        "id": "cantonese.v6.content.lesson-06.d4b",
        "lessonId": "lesson-06",
        "stageId": "directions-travel",
        "stepId": "lesson-06.d4b",
        "section": "04-真實對話",
        "sortOrder": 30,
        "title": "沒聽清路線 · B",
        "body": "再次说清路线。",
        "contentType": "DIALOGUE",
        "displayText": "一直行，第二個路口轉左。",
        "jyutping": "jat1 zik6 haang4 dai6 ji6 go3 lou6 hau2 zyun2 zo2",
        "translation": "一直走，在第二个路口左转。",
        "explanation": "再次说清路线。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-06.d4b",
        "requiresAudio": true,
        "requiresSpeaking": false
      },
      {
        "id": "cantonese.v6.content.lesson-06.d4c",
        "lessonId": "lesson-06",
        "stageId": "directions-travel",
        "stepId": "lesson-06.d4c",
        "section": "04-真實對話",
        "sortOrder": 31,
        "title": "沒聽清路線 · A",
        "body": "复述确认，避免左、右听错。",
        "contentType": "DIALOGUE",
        "displayText": "第二個路口轉左，係咪？",
        "jyutping": "dai6 ji6 go3 lou6 hau2 zyun2 zo2 hai6 mai6",
        "translation": "第二个路口左转，对吗？",
        "explanation": "复述确认，避免左、右听错。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-06.d4c",
        "requiresAudio": true,
        "requiresSpeaking": true
      },
      {
        "id": "cantonese.v6.content.lesson-06.d4d",
        "lessonId": "lesson-06",
        "stageId": "directions-travel",
        "stepId": "lesson-06.d4d",
        "section": "04-真實對話",
        "sortOrder": 32,
        "title": "沒聽清路線 · B",
        "body": "回应确认。",
        "contentType": "DIALOGUE",
        "displayText": "係，行多陣就到。",
        "jyutping": "hai6 haang4 do1 zan6 zau6 dou3",
        "translation": "对，再走一会儿就到了。",
        "explanation": "回应确认。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-06.d4d",
        "requiresAudio": true,
        "requiresSpeaking": false
      },
      {
        "id": "cantonese.v6.content.lesson-06.review",
        "lessonId": "lesson-06",
        "stageId": "directions-travel",
        "stepId": "lesson-06.review",
        "section": "08-回顧",
        "sortOrder": 33,
        "title": "問路回顧",
        "body": "问路时确认左、右、路口和时间；本课不提供真实导航服务。",
        "contentType": "SUMMARY",
        "displayText": null,
        "jyutping": null,
        "translation": "复习",
        "explanation": "问路时确认左、右、路口和时间；本课不提供真实导航服务。",
        "usageNote": null,
        "audioId": null,
        "requiresAudio": false,
        "requiresSpeaking": false
      }
    ],
    "questions": [
      {
        "id": "cantonese.v6.question.lesson-06.where-vs-how",
        "lessonId": "lesson-06",
        "stageId": "directions-travel",
        "type": "SINGLE_SELECT",
        "prompt": "只想问港铁站的位置，选哪句？",
        "options": [
          {
            "id": "a",
            "text": "地鐵站喺邊度？"
          },
          {
            "id": "b",
            "text": "點樣去地鐵站？"
          },
          {
            "id": "c",
            "text": "行過去要幾耐？"
          },
          {
            "id": "d",
            "text": "喺邊個站落車？"
          }
        ],
        "explanation": "几句都与出行有关；「喺邊度」最直接询问地点。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-06.where",
          "cantonese.v6.content.lesson-06.where-station",
          "cantonese.v6.content.lesson-06.how-go",
          "cantonese.v6.content.lesson-06.how-long",
          "cantonese.v6.content.lesson-06.d3c"
        ],
        "audioId": null,
        "speakingReferenceId": null,
        "sortOrder": 0
      },
      {
        "id": "cantonese.v6.question.lesson-06.how-route",
        "lessonId": "lesson-06",
        "stageId": "directions-travel",
        "type": "SINGLE_SELECT",
        "prompt": "想知道去港铁站的走法，选哪句？",
        "options": [
          {
            "id": "a",
            "text": "點樣去地鐵站？"
          },
          {
            "id": "b",
            "text": "地鐵站喺邊度？"
          },
          {
            "id": "c",
            "text": "行過去要幾耐？"
          },
          {
            "id": "d",
            "text": "喺邊個站落車？"
          }
        ],
        "explanation": "「點樣去」问方法或路线，不是只问位置、时间或下车站。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-06.how",
          "cantonese.v6.content.lesson-06.how-go",
          "cantonese.v6.content.lesson-06.where-station",
          "cantonese.v6.content.lesson-06.how-long",
          "cantonese.v6.content.lesson-06.d3c"
        ],
        "audioId": null,
        "speakingReferenceId": null,
        "sortOrder": 1
      },
      {
        "id": "cantonese.v6.question.lesson-06.left",
        "lessonId": "lesson-06",
        "stageId": "directions-travel",
        "type": "SINGLE_SELECT",
        "prompt": "对方说「轉左」，你应往哪边？",
        "options": [
          {
            "id": "a",
            "text": "左边"
          },
          {
            "id": "b",
            "text": "右边"
          },
          {
            "id": "c",
            "text": "直走不转"
          },
          {
            "id": "d",
            "text": "原路返回"
          }
        ],
        "explanation": "在本课的路线语境里，「轉左」表示向左转，其中「左」表示左边。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-06.left",
          "cantonese.v6.content.lesson-06.right"
        ],
        "audioId": null,
        "speakingReferenceId": null,
        "sortOrder": 2
      },
      {
        "id": "cantonese.v6.question.lesson-06.right",
        "lessonId": "lesson-06",
        "stageId": "directions-travel",
        "type": "SINGLE_SELECT",
        "prompt": "哪句包含「右转」的意思？",
        "options": [
          {
            "id": "a",
            "text": "行到個路口轉右。"
          },
          {
            "id": "b",
            "text": "前面個路口轉左。"
          },
          {
            "id": "c",
            "text": "一直行唔使轉。"
          },
          {
            "id": "d",
            "text": "過咗馬路就見到。"
          }
        ],
        "explanation": "在本课的路线语境里，「轉右」表示向右转，其中「右」表示右边。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-06.right",
          "cantonese.v6.content.lesson-06.d2d"
        ],
        "audioId": null,
        "speakingReferenceId": null,
        "sortOrder": 3
      },
      {
        "id": "cantonese.v6.question.lesson-06.duration",
        "lessonId": "lesson-06",
        "stageId": "directions-travel",
        "type": "SINGLE_SELECT",
        "prompt": "想问步行需要多久，哪句合适？",
        "options": [
          {
            "id": "a",
            "text": "行過去要幾耐？"
          },
          {
            "id": "b",
            "text": "點樣去地鐵站？"
          },
          {
            "id": "c",
            "text": "喺邊個站落車？"
          },
          {
            "id": "d",
            "text": "第二個路口轉左，係咪？"
          }
        ],
        "explanation": "「幾耐」这里问时长；其余问路线、站名或核对方向。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-06.how-long",
          "cantonese.v6.content.lesson-06.how-go",
          "cantonese.v6.content.lesson-06.d3c",
          "cantonese.v6.content.lesson-06.d4c"
        ],
        "audioId": null,
        "speakingReferenceId": null,
        "sortOrder": 4
      },
      {
        "id": "cantonese.v6.question.lesson-06.bus-check",
        "lessonId": "lesson-06",
        "stageId": "directions-travel",
        "type": "SINGLE_SELECT",
        "prompt": "上车前想确认这条车线是否到旺角，选哪句？",
        "options": [
          {
            "id": "a",
            "text": "呢架車去唔去旺角？"
          },
          {
            "id": "b",
            "text": "點樣去旺角？"
          },
          {
            "id": "c",
            "text": "行過去要幾耐？"
          },
          {
            "id": "d",
            "text": "喺邊個站落車？"
          }
        ],
        "explanation": "A 直接确认这条车线是否前往目的地；B 问去旺角的方法，C 问步行时间，D 问下车站。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-06.bus-go",
          "cantonese.v6.content.lesson-06.next-stop",
          "cantonese.v6.content.lesson-06.how-long",
          "cantonese.v6.content.lesson-06.where"
        ],
        "audioId": null,
        "speakingReferenceId": null,
        "sortOrder": 5
      },
      {
        "id": "cantonese.v6.question.lesson-06.repeat",
        "lessonId": "lesson-06",
        "stageId": "directions-travel",
        "type": "SINGLE_SELECT",
        "prompt": "没听清方向，应怎样礼貌请对方重说？",
        "options": [
          {
            "id": "a",
            "text": "唔該，可唔可以講多次？"
          },
          {
            "id": "b",
            "text": "一直行，前面個路口轉左。"
          },
          {
            "id": "c",
            "text": "呢架車去唔去旺角？"
          },
          {
            "id": "d",
            "text": "請問喺邊個站落車？"
          }
        ],
        "explanation": "第一句用「可唔可以講多次」请对方重复；其他已学句子是在提供或确认路线信息。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-06.please-repeat",
          "cantonese.v6.content.lesson-06.d1b",
          "cantonese.v6.content.lesson-06.bus-go",
          "cantonese.v6.content.lesson-06.d3c"
        ],
        "audioId": null,
        "speakingReferenceId": null,
        "sortOrder": 6
      },
      {
        "id": "cantonese.v6.question.lesson-06.verify-left",
        "lessonId": "lesson-06",
        "stageId": "directions-travel",
        "type": "SINGLE_SELECT",
        "prompt": "对方说第二个路口左转，哪句是在核对信息？",
        "options": [
          {
            "id": "a",
            "text": "第二個路口轉左，係咪？"
          },
          {
            "id": "b",
            "text": "一直行，定係要轉彎？"
          },
          {
            "id": "c",
            "text": "呢架車去唔去旺角？"
          },
          {
            "id": "d",
            "text": "我唔肯定。"
          }
        ],
        "explanation": "复述路口和方向并以「係咪」确认。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-06.d4b",
          "cantonese.v6.content.lesson-06.d4c"
        ],
        "audioId": null,
        "speakingReferenceId": null,
        "sortOrder": 7
      },
      {
        "id": "cantonese.v6.question.lesson-06.unknown-route",
        "lessonId": "lesson-06",
        "stageId": "directions-travel",
        "type": "SINGLE_SELECT",
        "prompt": "当你不知道答案时，哪句表达「我不确定」？",
        "options": [
          {
            "id": "a",
            "text": "我唔肯定，你睇下車上面嘅站牌。"
          },
          {
            "id": "b",
            "text": "唔該，可唔可以講多次？"
          },
          {
            "id": "c",
            "text": "行到個路口轉右。"
          },
          {
            "id": "d",
            "text": "好，請等一陣。"
          }
        ],
        "explanation": "「唔肯定」表示「不确定」；完整句的后半句请对方看站牌，是在交代暂时不确定后的建议。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-06.d3d",
          "cantonese.v6.content.lesson-06.please-repeat",
          "cantonese.v6.content.lesson-06.d2d"
        ],
        "audioId": null,
        "speakingReferenceId": null,
        "sortOrder": 8
      },
      {
        "id": "cantonese.v6.question.lesson-06.direction-multi",
        "lessonId": "lesson-06",
        "stageId": "directions-travel",
        "type": "MULTI_SELECT",
        "prompt": "哪些句子包含本课学过的步行方向表达？（多选）",
        "options": [
          {
            "id": "a",
            "text": "一直行"
          },
          {
            "id": "b",
            "text": "轉左"
          },
          {
            "id": "c",
            "text": "轉右"
          },
          {
            "id": "d",
            "text": "呢架車去唔去旺角？"
          }
        ],
        "explanation": "「一直行」「轉左」「轉右」分别表达直行、左转和右转；最后一句是在确认车是否到目的地。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-06.straight",
          "cantonese.v6.content.lesson-06.left",
          "cantonese.v6.content.lesson-06.right",
          "cantonese.v6.content.lesson-06.bus-go"
        ],
        "audioId": null,
        "speakingReferenceId": null,
        "sortOrder": 9
      },
      {
        "id": "cantonese.v6.question.lesson-06.safety-multi",
        "lessonId": "lesson-06",
        "stageId": "directions-travel",
        "type": "MULTI_SELECT",
        "prompt": "哪些表达说明自己未能确认，或请对方再说一次？（多选）",
        "options": [
          {
            "id": "a",
            "text": "我唔肯定，你睇下車上面嘅站牌。"
          },
          {
            "id": "b",
            "text": "唔該，可唔可以講多次？"
          },
          {
            "id": "c",
            "text": "行到個路口轉右。"
          },
          {
            "id": "d",
            "text": "係，過咗馬路就見到。"
          }
        ],
        "explanation": "「我唔肯定」直接表示不确定；「可唔可以講多次」是请对方重复。后两句分别给出方向和确认结果。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-06.d3d",
          "cantonese.v6.content.lesson-06.please-repeat",
          "cantonese.v6.content.lesson-06.d2d",
          "cantonese.v6.content.lesson-06.d1d"
        ],
        "audioId": null,
        "speakingReferenceId": null,
        "sortOrder": 10
      },
      {
        "id": "cantonese.v6.question.lesson-06.where-true",
        "lessonId": "lesson-06",
        "stageId": "directions-travel",
        "type": "TRUE_FALSE",
        "prompt": "「喺邊度」可用于问某个地点在哪里。",
        "options": [
          {
            "id": "a",
            "text": "正确"
          },
          {
            "id": "b",
            "text": "错误"
          }
        ],
        "explanation": "「喺」在这里表示「在」，「邊度」表示「哪里」；「喺邊度？」可以用来询问某人或某个地方在哪里。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-06.where",
          "cantonese.v6.content.lesson-06.where-station"
        ],
        "audioId": null,
        "speakingReferenceId": null,
        "sortOrder": 11
      },
      {
        "id": "cantonese.v6.question.lesson-06.route-false",
        "lessonId": "lesson-06",
        "stageId": "directions-travel",
        "type": "TRUE_FALSE",
        "prompt": "「一直行，第二個路口轉左」表示先直行，再在第二个路口左转。",
        "options": [
          {
            "id": "a",
            "text": "正确"
          },
          {
            "id": "b",
            "text": "错误"
          }
        ],
        "explanation": "「一直行」表示继续直行；「第二個路口轉左」接着说明在第二个路口左转。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-06.straight",
          "cantonese.v6.content.lesson-06.left",
          "cantonese.v6.content.lesson-06.d4b"
        ],
        "audioId": null,
        "speakingReferenceId": null,
        "sortOrder": 12
      },
      {
        "id": "cantonese.v6.question.lesson-06.listen-left",
        "lessonId": "lesson-06",
        "stageId": "directions-travel",
        "type": "LISTENING",
        "prompt": "听标准音，选择对方指示的方向。",
        "options": [
          {
            "id": "a",
            "text": "左转"
          },
          {
            "id": "b",
            "text": "右转"
          },
          {
            "id": "c",
            "text": "坐车"
          },
          {
            "id": "d",
            "text": "回头"
          }
        ],
        "explanation": "「轉左」表示向左转；原句先说「一直行」，再说在前面的路口左转。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-06.d1b"
        ],
        "audioId": "cantonese.v6.audio.lesson-06.d1b",
        "speakingReferenceId": null,
        "sortOrder": 13
      },
      {
        "id": "cantonese.v6.question.lesson-06.listen-right",
        "lessonId": "lesson-06",
        "stageId": "directions-travel",
        "type": "LISTENING",
        "prompt": "听标准音，选出对方说的路线。",
        "options": [
          {
            "id": "a",
            "text": "到路口右转"
          },
          {
            "id": "b",
            "text": "到路口左转"
          },
          {
            "id": "c",
            "text": "过桥后下车"
          },
          {
            "id": "d",
            "text": "原路返回"
          }
        ],
        "explanation": "「行到個路口轉右」先说明走到路口，再用「轉右」指出向右转。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-06.d2d"
        ],
        "audioId": "cantonese.v6.audio.lesson-06.d2d",
        "speakingReferenceId": null,
        "sortOrder": 14
      },
      {
        "id": "cantonese.v6.question.lesson-06.listen-time",
        "lessonId": "lesson-06",
        "stageId": "directions-travel",
        "type": "LISTENING",
        "prompt": "听标准音，对方说步行大概多久？",
        "options": [
          {
            "id": "a",
            "text": "十分钟"
          },
          {
            "id": "b",
            "text": "五分钟"
          },
          {
            "id": "c",
            "text": "半小时"
          },
          {
            "id": "d",
            "text": "没说"
          }
        ],
        "explanation": "「大概十分鐘」表示约十分钟；这是对话示例，不是现实路线的时长承诺。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-06.d2b"
        ],
        "audioId": "cantonese.v6.audio.lesson-06.d2b",
        "speakingReferenceId": null,
        "sortOrder": 15
      },
      {
        "id": "cantonese.v6.question.lesson-06.speak-station",
        "lessonId": "lesson-06",
        "stageId": "directions-travel",
        "type": "SPEAKING",
        "prompt": "情景：礼貌问陌生人港铁站在哪里。听标准音、录音并自行比较。",
        "options": [],
        "explanation": "本机录音 A/B 比较，不评分。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-06.where-station"
        ],
        "audioId": "cantonese.v6.audio.lesson-06.where-station",
        "speakingReferenceId": "cantonese.v6.content.lesson-06.where-station",
        "sortOrder": 16
      },
      {
        "id": "cantonese.v6.question.lesson-06.speak-repeat",
        "lessonId": "lesson-06",
        "stageId": "directions-travel",
        "type": "SPEAKING",
        "prompt": "情景：没听清路线。跟读礼貌地请对方再说一次。",
        "options": [],
        "explanation": "重点练礼貌请求，不上传语音。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-06.d4a"
        ],
        "audioId": "cantonese.v6.audio.lesson-06.d4a",
        "speakingReferenceId": "cantonese.v6.content.lesson-06.d4a",
        "sortOrder": 17
      },
      {
        "id": "cantonese.v6.question.lesson-06.challenge-start",
        "lessonId": "lesson-06",
        "stageId": "directions-travel",
        "type": "SINGLE_SELECT",
        "prompt": "情景挑战：你迷路了，想先问港铁站在哪里，哪句最切合？",
        "options": [
          {
            "id": "a",
            "text": "唔好意思，地鐵站喺邊度？"
          },
          {
            "id": "b",
            "text": "唔該，可唔可以講多次？"
          },
          {
            "id": "c",
            "text": "呢架車去唔去旺角？"
          },
          {
            "id": "d",
            "text": "行過去要幾耐？"
          }
        ],
        "explanation": "「地鐵站喺邊度？」询问地点，前面加「唔好意思」作礼貌开场；其他句子分别请求重说、确认车线和询问步行时间。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-06.where-station",
          "cantonese.v6.content.lesson-06.d1a",
          "cantonese.v6.content.lesson-06.please-repeat",
          "cantonese.v6.content.lesson-06.bus-go",
          "cantonese.v6.content.lesson-06.how-long"
        ],
        "audioId": null,
        "speakingReferenceId": null,
        "sortOrder": 18
      },
      {
        "id": "cantonese.v6.question.lesson-06.challenge-understand",
        "lessonId": "lesson-06",
        "stageId": "directions-travel",
        "type": "SINGLE_SELECT",
        "prompt": "情景挑战：听到「一直行，第二個路口轉左」，应该怎样走？",
        "options": [
          {
            "id": "a",
            "text": "先直走，在第二个路口左转"
          },
          {
            "id": "b",
            "text": "第一个路口右转"
          },
          {
            "id": "c",
            "text": "直接上车"
          },
          {
            "id": "d",
            "text": "过马路后立刻回头"
          }
        ],
        "explanation": "把动作次序和第几个路口都听完整。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-06.straight",
          "cantonese.v6.content.lesson-06.left",
          "cantonese.v6.content.lesson-06.d4b"
        ],
        "audioId": null,
        "speakingReferenceId": null,
        "sortOrder": 19
      }
    ],
    "audio": [
      {
        "id": "cantonese.v6.audio.lesson-06.station",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "ef433503f612dfa5d5739d75a661917d7d6dc72af74ac833a4abe0b17504ea50",
        "fileSize": 5760
      },
      {
        "id": "cantonese.v6.audio.lesson-06.where",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "816f0eba7257f66d65377723672b74353febdb2e6a5a75f137978ca0784f1768",
        "fileSize": 4608
      },
      {
        "id": "cantonese.v6.audio.lesson-06.how",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "a7474b25aa048938f51dbf6251e29add0c335ba54cf8c52cc408b77669b8e0c8",
        "fileSize": 4896
      },
      {
        "id": "cantonese.v6.audio.lesson-06.straight",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "650e90df90cf3d7c98d5f3399a8edbb1b42da9bd6e015235eb5c2ecd44e0d5b2",
        "fileSize": 5472
      },
      {
        "id": "cantonese.v6.audio.lesson-06.left",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "40c5f47617080792e233b638096d4c3c48b1375fab84bf9ce5ec0b3dc9cdd7b1",
        "fileSize": 4752
      },
      {
        "id": "cantonese.v6.audio.lesson-06.right",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "4edf9b0ad855a3da3b4f228842e0327352b9b70dd0114091204b8bfebc8446f6",
        "fileSize": 5040
      },
      {
        "id": "cantonese.v6.audio.lesson-06.cross",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "f25cef08aed5098df82cf8a390b2d64a2b977cc4d425842efa52694407e960d5",
        "fileSize": 5328
      },
      {
        "id": "cantonese.v6.audio.lesson-06.next-stop",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "d4c7a0a052d402094b3dd8dbadb5de2dee93e1a65feba730f891b0bda5b8b7a9",
        "fileSize": 5616
      },
      {
        "id": "cantonese.v6.audio.lesson-06.where-station",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "84e5227bfb7331c6e2ae0e5cc9c54b36e387952d4f0e081bb6690a4fbc84792e",
        "fileSize": 10656
      },
      {
        "id": "cantonese.v6.audio.lesson-06.how-go",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "581890ac53d0a272ce85f2558c2ba34d2ca16687d131792936011a48745e63f6",
        "fileSize": 10080
      },
      {
        "id": "cantonese.v6.audio.lesson-06.how-long",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "4dc917e81ecf7aa4e642c8410e7dd04b724ef64872a8e72c96438f98b4fcee50",
        "fileSize": 8064
      },
      {
        "id": "cantonese.v6.audio.lesson-06.bus-go",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "a441bdc7a15b41c173d9e823daad53df17f0fb4eb69c171162d3b81282c3ceff",
        "fileSize": 8928
      },
      {
        "id": "cantonese.v6.audio.lesson-06.please-repeat",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "0c8480b7bef4d382227fd9c0291b918c6ad5af3e09c23d4a58048c8316fc3d20",
        "fileSize": 9504
      },
      {
        "id": "cantonese.v6.audio.lesson-06.direction-contrast",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "b66154b5db6978fec25d437acea34f4dd1e242e37ac1b8f31d5885c5e055f8bc",
        "fileSize": 12240
      },
      {
        "id": "cantonese.v6.audio.lesson-06.junction-phrase",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "48545016bd15aa45386c7bd7b1ad3494f173d7a67414848237998499769938d5",
        "fileSize": 6912
      },
      {
        "id": "cantonese.v6.audio.lesson-06.d1a",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "84e5227bfb7331c6e2ae0e5cc9c54b36e387952d4f0e081bb6690a4fbc84792e",
        "fileSize": 10656
      },
      {
        "id": "cantonese.v6.audio.lesson-06.d1b",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "fe829d7c46b172295694af4868c66cdb4b30ea0b0b6f2afe2e035e004483ba05",
        "fileSize": 11376
      },
      {
        "id": "cantonese.v6.audio.lesson-06.d1c",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "34e2f1fd65db0339d6c82313d39b99b76e3f61ee15a779bf31d5c6033e27efcd",
        "fileSize": 9072
      },
      {
        "id": "cantonese.v6.audio.lesson-06.d1d",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "49cb51f0cc61030e4c0b25a9f4cbc98624fa51cf6c9781daab4e94a7cd06cebc",
        "fileSize": 9504
      },
      {
        "id": "cantonese.v6.audio.lesson-06.d1e",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "4de58ed6166d2014622738f0a3c4de95cae591b3ecd7536848007ce6c17b3d8c",
        "fileSize": 5616
      },
      {
        "id": "cantonese.v6.audio.lesson-06.d2a",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "4dc917e81ecf7aa4e642c8410e7dd04b724ef64872a8e72c96438f98b4fcee50",
        "fileSize": 8064
      },
      {
        "id": "cantonese.v6.audio.lesson-06.d2b",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "6eb76f07fcc6f6a0e31c4edce142fbd6d672cae305f9a63c744cfb8d1e8c0b26",
        "fileSize": 6912
      },
      {
        "id": "cantonese.v6.audio.lesson-06.d2c",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "06bb1ab2c1ea4467ac2170c0f759d6e08f320c51870c2f7ffad93486ba5e5607",
        "fileSize": 9936
      },
      {
        "id": "cantonese.v6.audio.lesson-06.d2d",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "2522944bea7a0b9c60a8af83d42715fa79a73f1df05c8dd82960f48093f6987f",
        "fileSize": 8784
      },
      {
        "id": "cantonese.v6.audio.lesson-06.d3a",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "d7c9a06dc269518c07377836ead13cd059d7ef94e9b9b2b393ffc6447dc2f5bc",
        "fileSize": 10656
      },
      {
        "id": "cantonese.v6.audio.lesson-06.d3b",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "001f61e44d7a52bb4372347740dc08b84a847b9b4a19f10ff2405448d18187fe",
        "fileSize": 8064
      },
      {
        "id": "cantonese.v6.audio.lesson-06.d3c",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "904cc699618fbcbc89c876d8618f928aace6b57dce63dfe7eef5837ace049d08",
        "fileSize": 9504
      },
      {
        "id": "cantonese.v6.audio.lesson-06.d3d",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "ac188b84461f97a59adfb4661bfa6c06b7b94c6e0ee26f72fd008db649b28aa7",
        "fileSize": 13536
      },
      {
        "id": "cantonese.v6.audio.lesson-06.d4a",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "0c8480b7bef4d382227fd9c0291b918c6ad5af3e09c23d4a58048c8316fc3d20",
        "fileSize": 9504
      },
      {
        "id": "cantonese.v6.audio.lesson-06.d4b",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "aa9a8c0261acb614388e2490b6ed55955d363b2882ff4b6fb8ca78696ba7f020",
        "fileSize": 10944
      },
      {
        "id": "cantonese.v6.audio.lesson-06.d4c",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "8a0336dfc64e249a7d7dfe8c259e0c65d9fb6cfa4cf57b3222b0ed6bed1c713a",
        "fileSize": 9792
      },
      {
        "id": "cantonese.v6.audio.lesson-06.d4d",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "fce7f66b48d91486b1f1a70cc2211cf171c1728bf66db59e093926e69a0a5adf",
        "fileSize": 8208
      }
    ]
  },
  {
    "id": "lesson-07",
    "lessonNumber": 7,
    "title": "餐廳點餐",
    "subtitle": "由入座、口味到埋單",
    "description": "在短對話中練習堂食外賣、飲品要求、確認辣度與付款。",
    "sortOrder": 7,
    "prerequisiteLessonId": "lesson-06",
    "readiness": "READY",
    "assessmentAvailability": "READY",
    "questionCount": 19,
    "approvedQuestionCount": 17,
    "content": [
      {
        "id": "cantonese.v6.content.lesson-07.intro",
        "lessonId": "lesson-07",
        "stageId": "restaurant-ordering",
        "stepId": "lesson-07.intro",
        "section": "01-場景介紹",
        "sortOrder": 0,
        "title": "從入座到埋單",
        "body": "不同餐厅的服务流程、支付方式和用词可能不同；示例须由香港粤语审核员确认。",
        "contentType": "CONCEPT",
        "displayText": null,
        "jyutping": null,
        "translation": "餐厅点餐流程",
        "explanation": "不同餐厅的服务流程、支付方式和用词可能不同；示例须由香港粤语审核员确认。",
        "usageNote": null,
        "audioId": null,
        "requiresAudio": false,
        "requiresSpeaking": false
      },
      {
        "id": "cantonese.v6.content.lesson-07.dine-in",
        "lessonId": "lesson-07",
        "stageId": "restaurant-ordering",
        "stepId": "lesson-07.dine-in",
        "section": "02-關鍵詞",
        "sortOrder": 1,
        "title": "堂食",
        "body": "与「外賣」相对。",
        "contentType": "WORD",
        "displayText": "堂食",
        "jyutping": "tong4 sik6",
        "translation": "店内用餐",
        "explanation": "与「外賣」相对。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-07.dine-in",
        "requiresAudio": true,
        "requiresSpeaking": true
      },
      {
        "id": "cantonese.v6.content.lesson-07.takeaway",
        "lessonId": "lesson-07",
        "stageId": "restaurant-ordering",
        "stepId": "lesson-07.takeaway",
        "section": "02-關鍵詞",
        "sortOrder": 2,
        "title": "外賣",
        "body": "说明不在店内吃；与堂食的具体店内用法须审核。",
        "contentType": "WORD",
        "displayText": "外賣",
        "jyutping": "ngoi6 maai6",
        "translation": "外带／外卖",
        "explanation": "说明不在店内吃；与堂食的具体店内用法须审核。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-07.takeaway",
        "requiresAudio": true,
        "requiresSpeaking": true
      },
      {
        "id": "cantonese.v6.content.lesson-07.take-away-action",
        "lessonId": "lesson-07",
        "stageId": "restaurant-ordering",
        "stepId": "lesson-07.take-away-action",
        "section": "02-關鍵詞",
        "sortOrder": 3,
        "title": "拎走",
        "body": "与「外賣」相关但用法和句式位置可能不同；例句及语境须由审核员确认。",
        "contentType": "WORD",
        "displayText": "拎走",
        "jyutping": "ling1 zau2",
        "translation": "拿走／带走",
        "explanation": "与「外賣」相关但用法和句式位置可能不同；例句及语境须由审核员确认。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-07.take-away-action",
        "requiresAudio": true,
        "requiresSpeaking": true
      },
      {
        "id": "cantonese.v6.content.lesson-07.order",
        "lessonId": "lesson-07",
        "stageId": "restaurant-ordering",
        "stepId": "lesson-07.order",
        "section": "02-關鍵詞",
        "sortOrder": 4,
        "title": "落單",
        "body": "点好餐后向店员下单。",
        "contentType": "WORD",
        "displayText": "落單",
        "jyutping": "lok6 daan1",
        "translation": "下单",
        "explanation": "点好餐后向店员下单。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-07.order",
        "requiresAudio": true,
        "requiresSpeaking": false
      },
      {
        "id": "cantonese.v6.content.lesson-07.bill",
        "lessonId": "lesson-07",
        "stageId": "restaurant-ordering",
        "stepId": "lesson-07.bill",
        "section": "02-關鍵詞",
        "sortOrder": 5,
        "title": "埋單",
        "body": "吃完后请求结账。",
        "contentType": "WORD",
        "displayText": "埋單",
        "jyutping": "maai4 daan1",
        "translation": "结账",
        "explanation": "吃完后请求结账。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-07.bill",
        "requiresAudio": true,
        "requiresSpeaking": true
      },
      {
        "id": "cantonese.v6.content.lesson-07.less-ice",
        "lessonId": "lesson-07",
        "stageId": "restaurant-ordering",
        "stepId": "lesson-07.less-ice",
        "section": "02-關鍵詞",
        "sortOrder": 6,
        "title": "少冰",
        "body": "饮品冰量要求；和「走冰」不同。",
        "contentType": "WORD",
        "displayText": "少冰",
        "jyutping": "siu2 bing1",
        "translation": "少放冰",
        "explanation": "饮品冰量要求；和「走冰」不同。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-07.less-ice",
        "requiresAudio": true,
        "requiresSpeaking": false
      },
      {
        "id": "cantonese.v6.content.lesson-07.no-ice",
        "lessonId": "lesson-07",
        "stageId": "restaurant-ordering",
        "stepId": "lesson-07.no-ice",
        "section": "02-關鍵詞",
        "sortOrder": 7,
        "title": "走冰",
        "body": "点饮品时要求不加冰。",
        "contentType": "WORD",
        "displayText": "走冰",
        "jyutping": "zau2 bing1",
        "translation": "不加冰",
        "explanation": "点饮品时要求不加冰。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-07.no-ice",
        "requiresAudio": true,
        "requiresSpeaking": true
      },
      {
        "id": "cantonese.v6.content.lesson-07.less-sweet",
        "lessonId": "lesson-07",
        "stageId": "restaurant-ordering",
        "stepId": "lesson-07.less-sweet",
        "section": "02-關鍵詞",
        "sortOrder": 8,
        "title": "少甜",
        "body": "并非每种饮品都能调甜度，应先询问店员。",
        "contentType": "WORD",
        "displayText": "少甜",
        "jyutping": "siu2 tim4",
        "translation": "甜度少一点",
        "explanation": "并非每种饮品都能调甜度，应先询问店员。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-07.less-sweet",
        "requiresAudio": true,
        "requiresSpeaking": false
      },
      {
        "id": "cantonese.v6.content.lesson-07.no-sweet",
        "lessonId": "lesson-07",
        "stageId": "restaurant-ordering",
        "stepId": "lesson-07.no-sweet",
        "section": "02-關鍵詞",
        "sortOrder": 9,
        "title": "走甜",
        "body": "与「少甜」的差别及实际点单习惯须由粤语审核员确认。",
        "contentType": "WORD",
        "displayText": "走甜",
        "jyutping": "zau2 tim4",
        "translation": "不加糖／不加甜味",
        "explanation": "与「少甜」的差别及实际点单习惯须由粤语审核员确认。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-07.no-sweet",
        "requiresAudio": true,
        "requiresSpeaking": true
      },
      {
        "id": "cantonese.v6.content.lesson-07.sweetness-contrast",
        "lessonId": "lesson-07",
        "stageId": "restaurant-ordering",
        "stepId": "lesson-07.sweetness-contrast",
        "section": "03-核心句型",
        "sortOrder": 10,
        "title": "少甜與走甜",
        "body": "暂按「减少」与「不加」作对比示例；各店可调整选项不同，须经语言审核。",
        "contentType": "CONTRAST",
        "displayText": "少甜／走甜",
        "jyutping": "siu2 tim4 / zau2 tim4",
        "translation": "减少甜度／不加甜味",
        "explanation": "暂按「减少」与「不加」作对比示例；各店可调整选项不同，须经语言审核。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-07.sweetness-contrast",
        "requiresAudio": true,
        "requiresSpeaking": false
      },
      {
        "id": "cantonese.v6.content.lesson-07.not-spicy",
        "lessonId": "lesson-07",
        "stageId": "restaurant-ordering",
        "stepId": "lesson-07.not-spicy",
        "section": "02-關鍵詞",
        "sortOrder": 11,
        "title": "唔要辣",
        "body": "点餐时说明口味；具体菜品能否调整应询问店员。",
        "contentType": "WORD",
        "displayText": "唔要辣",
        "jyutping": "m4 jiu3 laat6",
        "translation": "不要辣",
        "explanation": "点餐时说明口味；具体菜品能否调整应询问店员。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-07.not-spicy",
        "requiresAudio": true,
        "requiresSpeaking": true
      },
      {
        "id": "cantonese.v6.content.lesson-07.iced-lemon-tea",
        "lessonId": "lesson-07",
        "stageId": "restaurant-ordering",
        "stepId": "lesson-07.iced-lemon-tea",
        "section": "02-關鍵詞",
        "sortOrder": 12,
        "title": "凍檸茶",
        "body": "香港常见饮品之一。",
        "contentType": "WORD",
        "displayText": "凍檸茶",
        "jyutping": "dung3 ning2 caa4",
        "translation": "冰柠檬茶",
        "explanation": "香港常见饮品之一。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-07.iced-lemon-tea",
        "requiresAudio": true,
        "requiresSpeaking": false
      },
      {
        "id": "cantonese.v6.content.lesson-07.two-people",
        "lessonId": "lesson-07",
        "stageId": "restaurant-ordering",
        "stepId": "lesson-07.two-people",
        "section": "03-核心句型",
        "sortOrder": 13,
        "title": "兩位，唔該。",
        "body": "进店时告知人数，语气须人工审核。",
        "contentType": "SENTENCE",
        "displayText": "兩位，唔該。",
        "jyutping": "loeng5 wai2 m4 goi1",
        "translation": "两位，谢谢／劳驾。",
        "explanation": "进店时告知人数，语气须人工审核。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-07.two-people",
        "requiresAudio": true,
        "requiresSpeaking": true
      },
      {
        "id": "cantonese.v6.content.lesson-07.want-this",
        "lessonId": "lesson-07",
        "stageId": "restaurant-ordering",
        "stepId": "lesson-07.want-this",
        "section": "03-核心句型",
        "sortOrder": 14,
        "title": "我想要呢個。",
        "body": "指着菜单明确点选，可再说出菜名避免误会。",
        "contentType": "SENTENCE",
        "displayText": "我想要呢個。",
        "jyutping": "ngo5 soeng2 jiu3 ni1 go3",
        "translation": "我想要这个。",
        "explanation": "指着菜单明确点选，可再说出菜名避免误会。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-07.want-this",
        "requiresAudio": true,
        "requiresSpeaking": true
      },
      {
        "id": "cantonese.v6.content.lesson-07.order-drink",
        "lessonId": "lesson-07",
        "stageId": "restaurant-ordering",
        "stepId": "lesson-07.order-drink",
        "section": "03-核心句型",
        "sortOrder": 15,
        "title": "一杯凍檸茶，少冰，唔該。",
        "body": "点饮品时说清冰量；具体制作方式仍以店员答复为准。",
        "contentType": "SENTENCE",
        "displayText": "一杯凍檸茶，少冰，唔該。",
        "jyutping": "jat1 bui1 dung3 ning2 caa4 siu2 bing1 m4 goi1",
        "translation": "一杯冰柠檬茶，少冰，劳驾。",
        "explanation": "点饮品时说清冰量；具体制作方式仍以店员答复为准。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-07.order-drink",
        "requiresAudio": true,
        "requiresSpeaking": true
      },
      {
        "id": "cantonese.v6.content.lesson-07.spicy-check",
        "lessonId": "lesson-07",
        "stageId": "restaurant-ordering",
        "stepId": "lesson-07.spicy-check",
        "section": "03-核心句型",
        "sortOrder": 16,
        "title": "呢個辣唔辣？",
        "body": "先问菜品辣度，不能仅凭名字推断。",
        "contentType": "SENTENCE",
        "displayText": "呢個辣唔辣？",
        "jyutping": "ni1 go3 laat6 m4 laat6",
        "translation": "这个辣不辣？",
        "explanation": "先问菜品辣度，不能仅凭名字推断。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-07.spicy-check",
        "requiresAudio": true,
        "requiresSpeaking": true
      },
      {
        "id": "cantonese.v6.content.lesson-07.bill-please",
        "lessonId": "lesson-07",
        "stageId": "restaurant-ordering",
        "stepId": "lesson-07.bill-please",
        "section": "03-核心句型",
        "sortOrder": 17,
        "title": "唔該，埋單。",
        "body": "餐后向店员提出结账请求。",
        "contentType": "SENTENCE",
        "displayText": "唔該，埋單。",
        "jyutping": "m4 goi1 maai4 daan1",
        "translation": "劳驾，结账。",
        "explanation": "餐后向店员提出结账请求。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-07.bill-please",
        "requiresAudio": true,
        "requiresSpeaking": true
      },
      {
        "id": "cantonese.v6.content.lesson-07.ice-contrast",
        "lessonId": "lesson-07",
        "stageId": "restaurant-ordering",
        "stepId": "lesson-07.ice-contrast",
        "section": "03-核心句型",
        "sortOrder": 18,
        "title": "少冰與走冰",
        "body": "两种要求不同；如果饮品本身以冰为特征，可重新确认店员是否能制作。",
        "contentType": "CONTRAST",
        "displayText": "少冰／走冰",
        "jyutping": "siu2 bing1 / zau2 bing1",
        "translation": "少放冰／不放冰",
        "explanation": "两种要求不同；如果饮品本身以冰为特征，可重新确认店员是否能制作。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-07.ice-contrast",
        "requiresAudio": true,
        "requiresSpeaking": false
      },
      {
        "id": "cantonese.v6.content.lesson-07.less-ice-phrase",
        "lessonId": "lesson-07",
        "stageId": "restaurant-ordering",
        "stepId": "lesson-07.less-ice-phrase",
        "section": "03-核心短語",
        "sortOrder": 19,
        "title": "少冰，唔該",
        "body": "点饮品时提出冰量要求；具体读音与餐饮语境仍须审核。",
        "contentType": "PHRASE",
        "displayText": "少冰，唔該",
        "jyutping": "siu2 bing1 m4 goi1",
        "translation": "少放冰，谢谢／劳驾",
        "explanation": "点饮品时提出冰量要求；具体读音与餐饮语境仍须审核。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-07.less-ice-phrase",
        "requiresAudio": true,
        "requiresSpeaking": true
      },
      {
        "id": "cantonese.v6.content.lesson-07.d1a",
        "lessonId": "lesson-07",
        "stageId": "restaurant-ordering",
        "stepId": "lesson-07.d1a",
        "section": "04-真實對話",
        "sortOrder": 20,
        "title": "進店 · 店員",
        "body": "店员询问人数。",
        "contentType": "DIALOGUE",
        "displayText": "幾多位？",
        "jyutping": "gei2 do1 wai2",
        "translation": "几位？",
        "explanation": "店员询问人数。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-07.d1a",
        "requiresAudio": true,
        "requiresSpeaking": false
      },
      {
        "id": "cantonese.v6.content.lesson-07.d1b",
        "lessonId": "lesson-07",
        "stageId": "restaurant-ordering",
        "stepId": "lesson-07.d1b",
        "section": "04-真實對話",
        "sortOrder": 21,
        "title": "進店 · 顧客",
        "body": "说明人数。",
        "contentType": "DIALOGUE",
        "displayText": "兩位，唔該。",
        "jyutping": "loeng5 wai2 m4 goi1",
        "translation": "两位，劳驾。",
        "explanation": "说明人数。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-07.d1b",
        "requiresAudio": true,
        "requiresSpeaking": false
      },
      {
        "id": "cantonese.v6.content.lesson-07.d1c",
        "lessonId": "lesson-07",
        "stageId": "restaurant-ordering",
        "stepId": "lesson-07.d1c",
        "section": "04-真實對話",
        "sortOrder": 22,
        "title": "進店 · 店員",
        "body": "区分用餐方式。",
        "contentType": "DIALOGUE",
        "displayText": "堂食定外賣？",
        "jyutping": "tong4 sik6 ding6 ngoi6 maai6",
        "translation": "堂食还是外带？",
        "explanation": "区分用餐方式。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-07.d1c",
        "requiresAudio": true,
        "requiresSpeaking": false
      },
      {
        "id": "cantonese.v6.content.lesson-07.d1d",
        "lessonId": "lesson-07",
        "stageId": "restaurant-ordering",
        "stepId": "lesson-07.d1d",
        "section": "04-真實對話",
        "sortOrder": 23,
        "title": "進店 · 顧客",
        "body": "确认店内用餐。",
        "contentType": "DIALOGUE",
        "displayText": "堂食，唔該。",
        "jyutping": "tong4 sik6 m4 goi1",
        "translation": "堂食，劳驾。",
        "explanation": "确认店内用餐。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-07.d1d",
        "requiresAudio": true,
        "requiresSpeaking": false
      },
      {
        "id": "cantonese.v6.content.lesson-07.d2a",
        "lessonId": "lesson-07",
        "stageId": "restaurant-ordering",
        "stepId": "lesson-07.d2a",
        "section": "04-真實對話",
        "sortOrder": 24,
        "title": "點餐 · 顧客",
        "body": "同时点食物和饮品。",
        "contentType": "DIALOGUE",
        "displayText": "我想要呢個，仲有一杯凍檸茶。",
        "jyutping": "ngo5 soeng2 jiu3 ni1 go3 zung6 jau5 jat1 bui1 dung3 ning2 caa4",
        "translation": "我要这个，还有一杯冰柠檬茶。",
        "explanation": "同时点食物和饮品。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-07.d2a",
        "requiresAudio": true,
        "requiresSpeaking": false
      },
      {
        "id": "cantonese.v6.content.lesson-07.d2b",
        "lessonId": "lesson-07",
        "stageId": "restaurant-ordering",
        "stepId": "lesson-07.d2b",
        "section": "04-真實對話",
        "sortOrder": 25,
        "title": "點餐 · 店員",
        "body": "店员确认冰量。",
        "contentType": "DIALOGUE",
        "displayText": "杯嘢飲要唔要少冰？",
        "jyutping": "bui1 je5 jam2 jiu3 m4 jiu3 siu2 bing1",
        "translation": "饮品要不要少冰？",
        "explanation": "店员确认冰量。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-07.d2b",
        "requiresAudio": true,
        "requiresSpeaking": false
      },
      {
        "id": "cantonese.v6.content.lesson-07.d2c",
        "lessonId": "lesson-07",
        "stageId": "restaurant-ordering",
        "stepId": "lesson-07.d2c",
        "section": "04-真實對話",
        "sortOrder": 26,
        "title": "點餐 · 顧客",
        "body": "选择少冰而非走冰。",
        "contentType": "DIALOGUE",
        "displayText": "少冰就得，唔該。",
        "jyutping": "siu2 bing1 zau6 dak1 m4 goi1",
        "translation": "少冰就可以，谢谢。",
        "explanation": "选择少冰而非走冰。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-07.d2c",
        "requiresAudio": true,
        "requiresSpeaking": false
      },
      {
        "id": "cantonese.v6.content.lesson-07.d2d",
        "lessonId": "lesson-07",
        "stageId": "restaurant-ordering",
        "stepId": "lesson-07.d2d",
        "section": "04-真實對話",
        "sortOrder": 27,
        "title": "點餐 · 店員",
        "body": "确认是否加单。",
        "contentType": "DIALOGUE",
        "displayText": "好，仲要唔要其他嘢？",
        "jyutping": "hou2 zung6 jiu3 m4 jiu3 kei4 taa1 je5",
        "translation": "好，还要别的吗？",
        "explanation": "确认是否加单。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-07.d2d",
        "requiresAudio": true,
        "requiresSpeaking": false
      },
      {
        "id": "cantonese.v6.content.lesson-07.d2e",
        "lessonId": "lesson-07",
        "stageId": "restaurant-ordering",
        "stepId": "lesson-07.d2e",
        "section": "04-真實對話",
        "sortOrder": 28,
        "title": "加單 · 顧客",
        "body": "顾客回应店员的加单确认；具体表达仍须审核。",
        "contentType": "DIALOGUE",
        "displayText": "唔該，我想加多一份。",
        "jyutping": "m4 goi1 ngo5 soeng2 gaa1 do1 jat1 fan6",
        "translation": "劳驾，我想再加一份。",
        "explanation": "顾客回应店员的加单确认；具体表达仍须审核。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-07.d2e",
        "requiresAudio": true,
        "requiresSpeaking": true
      },
      {
        "id": "cantonese.v6.content.lesson-07.d3a",
        "lessonId": "lesson-07",
        "stageId": "restaurant-ordering",
        "stepId": "lesson-07.d3a",
        "section": "04-真實對話",
        "sortOrder": 29,
        "title": "確認口味 · 顧客",
        "body": "先确认口味。",
        "contentType": "DIALOGUE",
        "displayText": "呢個辣唔辣？",
        "jyutping": "ni1 go3 laat6 m4 laat6",
        "translation": "这个辣不辣？",
        "explanation": "先确认口味。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-07.d3a",
        "requiresAudio": true,
        "requiresSpeaking": false
      },
      {
        "id": "cantonese.v6.content.lesson-07.d3b",
        "lessonId": "lesson-07",
        "stageId": "restaurant-ordering",
        "stepId": "lesson-07.d3b",
        "section": "04-真實對話",
        "sortOrder": 30,
        "title": "確認口味 · 店員",
        "body": "店员说明程度；示例并非任何菜品承诺。",
        "contentType": "DIALOGUE",
        "displayText": "有少少辣。",
        "jyutping": "jau5 siu2 siu2 laat6",
        "translation": "有一点辣。",
        "explanation": "店员说明程度；示例并非任何菜品承诺。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-07.d3b",
        "requiresAudio": true,
        "requiresSpeaking": false
      },
      {
        "id": "cantonese.v6.content.lesson-07.d3c",
        "lessonId": "lesson-07",
        "stageId": "restaurant-ordering",
        "stepId": "lesson-07.d3c",
        "section": "04-真實對話",
        "sortOrder": 31,
        "title": "確認口味 · 顧客",
        "body": "询问是否能调整。",
        "contentType": "DIALOGUE",
        "displayText": "可唔可以唔要辣？",
        "jyutping": "ho2 m4 ho2 ji5 m4 jiu3 laat6",
        "translation": "可以不要辣吗？",
        "explanation": "询问是否能调整。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-07.d3c",
        "requiresAudio": true,
        "requiresSpeaking": true
      },
      {
        "id": "cantonese.v6.content.lesson-07.d3d",
        "lessonId": "lesson-07",
        "stageId": "restaurant-ordering",
        "stepId": "lesson-07.d3d",
        "section": "04-真實對話",
        "sortOrder": 32,
        "title": "確認口味 · 店員",
        "body": "能否调整要向厨房确认，不应直接保证。",
        "contentType": "DIALOGUE",
        "displayText": "我幫你問下廚房。",
        "jyutping": "ngo5 bong1 nei5 man6 haa5 cyu4 fong2",
        "translation": "我帮你问一下厨房。",
        "explanation": "能否调整要向厨房确认，不应直接保证。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-07.d3d",
        "requiresAudio": true,
        "requiresSpeaking": false
      },
      {
        "id": "cantonese.v6.content.lesson-07.d4a",
        "lessonId": "lesson-07",
        "stageId": "restaurant-ordering",
        "stepId": "lesson-07.d4a",
        "section": "04-真實對話",
        "sortOrder": 33,
        "title": "埋單 · 顧客",
        "body": "提出结账。",
        "contentType": "DIALOGUE",
        "displayText": "唔該，埋單。",
        "jyutping": "m4 goi1 maai4 daan1",
        "translation": "劳驾，结账。",
        "explanation": "提出结账。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-07.d4a",
        "requiresAudio": true,
        "requiresSpeaking": false
      },
      {
        "id": "cantonese.v6.content.lesson-07.d4b",
        "lessonId": "lesson-07",
        "stageId": "restaurant-ordering",
        "stepId": "lesson-07.d4b",
        "section": "04-真實對話",
        "sortOrder": 34,
        "title": "埋單 · 店員",
        "body": "店员回应。",
        "contentType": "DIALOGUE",
        "displayText": "好，請等一陣。",
        "jyutping": "hou2 cing2 dang2 jat1 zan6",
        "translation": "好，请稍等。",
        "explanation": "店员回应。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-07.d4b",
        "requiresAudio": true,
        "requiresSpeaking": false
      },
      {
        "id": "cantonese.v6.content.lesson-07.d4c",
        "lessonId": "lesson-07",
        "stageId": "restaurant-ordering",
        "stepId": "lesson-07.d4c",
        "section": "04-真實對話",
        "sortOrder": 35,
        "title": "埋單 · 顧客",
        "body": "先确认店铺支持的支付方式。",
        "contentType": "DIALOGUE",
        "displayText": "可唔可以用八達通？",
        "jyutping": "ho2 m4 ho2 ji5 jung6 baat3 daat6 tung1",
        "translation": "可以用八达通吗？",
        "explanation": "先确认店铺支持的支付方式。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-07.d4c",
        "requiresAudio": true,
        "requiresSpeaking": true
      },
      {
        "id": "cantonese.v6.content.lesson-07.d4d",
        "lessonId": "lesson-07",
        "stageId": "restaurant-ordering",
        "stepId": "lesson-07.d4d",
        "section": "04-真實對話",
        "sortOrder": 36,
        "title": "埋單 · 店員",
        "body": "并非所有餐厅都接受同一种支付方式。",
        "contentType": "DIALOGUE",
        "displayText": "我睇下呢度收唔收。",
        "jyutping": "ngo5 tai2 haa5 ni1 dou6 sau1 m4 sau1",
        "translation": "我看一下这里收不收。",
        "explanation": "并非所有餐厅都接受同一种支付方式。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-07.d4d",
        "requiresAudio": true,
        "requiresSpeaking": false
      },
      {
        "id": "cantonese.v6.content.lesson-07.self-compare",
        "lessonId": "lesson-07",
        "stageId": "restaurant-ordering",
        "stepId": "lesson-07.self-compare",
        "section": "06-跟讀",
        "sortOrder": 37,
        "title": "自己比較：埋單",
        "body": "标准音审核就绪后，本机录音并 A/B 回听；不评分。",
        "contentType": "SPEAKING_PRACTICE",
        "displayText": "唔該，埋單。",
        "jyutping": "m4 goi1 maai4 daan1",
        "translation": "练习结账请求",
        "explanation": "标准音审核就绪后，本机录音并 A/B 回听；不评分。",
        "usageNote": null,
        "audioId": "cantonese.v6.audio.lesson-07.self-compare",
        "requiresAudio": true,
        "requiresSpeaking": true
      },
      {
        "id": "cantonese.v6.content.lesson-07.review",
        "lessonId": "lesson-07",
        "stageId": "restaurant-ordering",
        "stepId": "lesson-07.review",
        "section": "08-回顧",
        "sortOrder": 38,
        "title": "點餐回顧",
        "body": "点餐时说清数量、冷热甜辣；遇到不能更改的餐品，应接受店员实际答复。",
        "contentType": "SUMMARY",
        "displayText": null,
        "jyutping": null,
        "translation": "复习",
        "explanation": "点餐时说清数量、冷热甜辣；遇到不能更改的餐品，应接受店员实际答复。",
        "usageNote": null,
        "audioId": null,
        "requiresAudio": false,
        "requiresSpeaking": false
      }
    ],
    "questions": [
      {
        "id": "cantonese.v6.question.lesson-07.seating",
        "lessonId": "lesson-07",
        "stageId": "restaurant-ordering",
        "type": "SINGLE_SELECT",
        "prompt": "店员问「幾多位？」，两个人应怎样回答？",
        "options": [
          {
            "id": "a",
            "text": "兩位，唔該。"
          },
          {
            "id": "b",
            "text": "堂食，唔該。"
          },
          {
            "id": "c",
            "text": "外賣，唔該。"
          },
          {
            "id": "d",
            "text": "我想要呢個。"
          }
        ],
        "explanation": "先回答人数；堂食或外卖是下一步要确认的用餐方式。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-07.d1a",
          "cantonese.v6.content.lesson-07.d1b",
          "cantonese.v6.content.lesson-07.d1c",
          "cantonese.v6.content.lesson-07.want-this"
        ],
        "audioId": null,
        "speakingReferenceId": null,
        "sortOrder": 0
      },
      {
        "id": "cantonese.v6.question.lesson-07.dine-or-take",
        "lessonId": "lesson-07",
        "stageId": "restaurant-ordering",
        "type": "SINGLE_SELECT",
        "prompt": "店员问「堂食定外賣？」是什么意思？",
        "options": [
          {
            "id": "a",
            "text": "在店里吃还是外带"
          },
          {
            "id": "b",
            "text": "要不要结账"
          },
          {
            "id": "c",
            "text": "饮品要少冰还是走冰"
          },
          {
            "id": "d",
            "text": "需要几位"
          }
        ],
        "explanation": "「堂食」表示在店内用餐；「外賣」在本课点餐语境中表示外带。店员问「堂食定外賣？」是在确认顾客选择哪一种用餐方式。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-07.dine-in",
          "cantonese.v6.content.lesson-07.takeaway",
          "cantonese.v6.content.lesson-07.d1c"
        ],
        "audioId": null,
        "speakingReferenceId": null,
        "sortOrder": 1
      },
      {
        "id": "cantonese.v6.question.lesson-07.point-menu",
        "lessonId": "lesson-07",
        "stageId": "restaurant-ordering",
        "type": "SINGLE_SELECT",
        "prompt": "指着菜单想要其中一项，哪句是在点选菜品？",
        "options": [
          {
            "id": "a",
            "text": "我想要呢個。"
          },
          {
            "id": "b",
            "text": "呢個辣唔辣？"
          },
          {
            "id": "c",
            "text": "呢個可唔可以唔要辣？"
          },
          {
            "id": "d",
            "text": "唔該，埋單。"
          }
        ],
        "explanation": "「我想要呢個」明确表示点选；其他已学句子分别询问辣度、询问能否不放辣和请求结账。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-07.want-this",
          "cantonese.v6.content.lesson-07.spicy-check",
          "cantonese.v6.content.lesson-07.d3c",
          "cantonese.v6.content.lesson-07.bill-please"
        ],
        "audioId": null,
        "speakingReferenceId": null,
        "sortOrder": 2
      },
      {
        "id": "cantonese.v6.question.lesson-07.ice-difference",
        "lessonId": "lesson-07",
        "stageId": "restaurant-ordering",
        "type": "SINGLE_SELECT",
        "prompt": "想完全不加冰，应说什么？",
        "options": [
          {
            "id": "a",
            "text": "走冰"
          },
          {
            "id": "b",
            "text": "少冰"
          },
          {
            "id": "c",
            "text": "少甜"
          },
          {
            "id": "d",
            "text": "堂食"
          }
        ],
        "explanation": "「少冰」表示减少冰量；「走冰」表示不加冰。在点饮品时，可以用来说明冰量要求。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-07.no-ice",
          "cantonese.v6.content.lesson-07.ice-contrast"
        ],
        "audioId": null,
        "speakingReferenceId": null,
        "sortOrder": 3
      },
      {
        "id": "cantonese.v6.question.lesson-07.sweetness",
        "lessonId": "lesson-07",
        "stageId": "restaurant-ordering",
        "type": "SINGLE_SELECT",
        "prompt": "想表达甜度减少而不是完全不加甜味，哪一个更符合本课的对比？",
        "options": [
          {
            "id": "a",
            "text": "少甜"
          },
          {
            "id": "b",
            "text": "走甜"
          },
          {
            "id": "c",
            "text": "少冰"
          },
          {
            "id": "d",
            "text": "走冰"
          }
        ],
        "explanation": "候选课程以「少甜／走甜」区分减少甜度与不加甜味；实际点单用法需人工确认。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-07.less-sweet",
          "cantonese.v6.content.lesson-07.no-sweet",
          "cantonese.v6.content.lesson-07.sweetness-contrast"
        ],
        "audioId": null,
        "speakingReferenceId": null,
        "sortOrder": 4
      },
      {
        "id": "cantonese.v6.question.lesson-07.spice-question",
        "lessonId": "lesson-07",
        "stageId": "restaurant-ordering",
        "type": "SINGLE_SELECT",
        "prompt": "点餐前想确认辣度，选哪句？",
        "options": [
          {
            "id": "a",
            "text": "呢個辣唔辣？"
          },
          {
            "id": "b",
            "text": "可唔可以用八達通？"
          },
          {
            "id": "c",
            "text": "堂食定外賣？"
          },
          {
            "id": "d",
            "text": "幾多位？"
          }
        ],
        "explanation": "「呢個辣唔辣？」是在询问这道食物是否辣，是确认辣度的问句；它本身不表示已经确认可以调整辣度。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-07.spicy-check"
        ],
        "audioId": null,
        "speakingReferenceId": null,
        "sortOrder": 5
      },
      {
        "id": "cantonese.v6.question.lesson-07.spice-adjust",
        "lessonId": "lesson-07",
        "stageId": "restaurant-ordering",
        "type": "SINGLE_SELECT",
        "prompt": "店员说有点辣，你希望不辣，下一句较合适？",
        "options": [
          {
            "id": "a",
            "text": "可唔可以唔要辣？"
          },
          {
            "id": "b",
            "text": "唔該埋單。"
          },
          {
            "id": "c",
            "text": "少冰就得。"
          },
          {
            "id": "d",
            "text": "堂食定外賣？"
          }
        ],
        "explanation": "第一句直接询问能否不放辣；其他已学句子分别请求结账、说明冰量和确认堂食或外卖。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-07.d3a",
          "cantonese.v6.content.lesson-07.d3b",
          "cantonese.v6.content.lesson-07.d3c",
          "cantonese.v6.content.lesson-07.d4a",
          "cantonese.v6.content.lesson-07.d2c",
          "cantonese.v6.content.lesson-07.d1c"
        ],
        "audioId": null,
        "speakingReferenceId": null,
        "sortOrder": 6
      },
      {
        "id": "cantonese.v6.question.lesson-07.bill",
        "lessonId": "lesson-07",
        "stageId": "restaurant-ordering",
        "type": "SINGLE_SELECT",
        "prompt": "吃完准备付款时，应选哪句？",
        "options": [
          {
            "id": "a",
            "text": "唔該，埋單。"
          },
          {
            "id": "b",
            "text": "可唔可以用八達通？"
          },
          {
            "id": "c",
            "text": "仲要唔要其他嘢？"
          },
          {
            "id": "d",
            "text": "堂食，唔該。"
          }
        ],
        "explanation": "先提出结账，再核对支付方式；其余分别是支付询问、加单确认和用餐方式。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-07.bill",
          "cantonese.v6.content.lesson-07.bill-please",
          "cantonese.v6.content.lesson-07.d4c",
          "cantonese.v6.content.lesson-07.d2d",
          "cantonese.v6.content.lesson-07.d1d"
        ],
        "audioId": null,
        "speakingReferenceId": null,
        "sortOrder": 7
      },
      {
        "id": "cantonese.v6.question.lesson-07.pay-method",
        "lessonId": "lesson-07",
        "stageId": "restaurant-ordering",
        "type": "SINGLE_SELECT",
        "prompt": "不确定餐厅能否用八达通付款，怎样确认？",
        "options": [
          {
            "id": "a",
            "text": "可唔可以用八達通？"
          },
          {
            "id": "b",
            "text": "堂食定外賣？"
          },
          {
            "id": "c",
            "text": "呢個辣唔辣？"
          },
          {
            "id": "d",
            "text": "一杯凍檸茶。"
          }
        ],
        "explanation": "「可唔可以用八達通？」用「可唔可以」礼貌询问是否接受这种付款方式；其他已学表达询问用餐方式、辣度或点饮品。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-07.d4c",
          "cantonese.v6.content.lesson-07.d4d",
          "cantonese.v6.content.lesson-07.d1c",
          "cantonese.v6.content.lesson-07.spicy-check",
          "cantonese.v6.content.lesson-07.iced-lemon-tea"
        ],
        "audioId": null,
        "speakingReferenceId": null,
        "sortOrder": 8
      },
      {
        "id": "cantonese.v6.question.lesson-07.order-flow",
        "lessonId": "lesson-07",
        "stageId": "restaurant-ordering",
        "type": "MULTI_SELECT",
        "prompt": "哪些粤语表达分别用于确认用餐方式、点选食物或询问辣度？（多选）",
        "options": [
          {
            "id": "a",
            "text": "堂食定外賣？"
          },
          {
            "id": "b",
            "text": "我想要呢個。"
          },
          {
            "id": "c",
            "text": "呢個辣唔辣？"
          },
          {
            "id": "d",
            "text": "唔該，埋單。"
          }
        ],
        "explanation": "「堂食定外賣」确认用餐方式，「我想要呢個」点选食物，「呢個辣唔辣」询问辣度；「唔該，埋單」是请求结账。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-07.d1c",
          "cantonese.v6.content.lesson-07.want-this",
          "cantonese.v6.content.lesson-07.spicy-check",
          "cantonese.v6.content.lesson-07.bill-please"
        ],
        "audioId": null,
        "speakingReferenceId": null,
        "sortOrder": 9
      },
      {
        "id": "cantonese.v6.question.lesson-07.payment-multi",
        "lessonId": "lesson-07",
        "stageId": "restaurant-ordering",
        "type": "SINGLE_SELECT",
        "prompt": "想请店员结账，可以说哪一句？",
        "options": [
          {
            "id": "a",
            "text": "唔該，埋單。"
          },
          {
            "id": "b",
            "text": "可唔可以用八達通？"
          },
          {
            "id": "c",
            "text": "堂食，唔該。"
          },
          {
            "id": "d",
            "text": "唔該，可唔可以講多次？"
          }
        ],
        "explanation": "「埋單」在餐厅语境中表示结账；「唔該」使请求更礼貌。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-07.bill-please",
          "cantonese.v6.content.lesson-07.d4b",
          "cantonese.v6.content.lesson-07.d4c",
          "cantonese.v6.content.lesson-07.d1d"
        ],
        "audioId": null,
        "speakingReferenceId": null,
        "sortOrder": 10
      },
      {
        "id": "cantonese.v6.question.lesson-07.ice-false",
        "lessonId": "lesson-07",
        "stageId": "restaurant-ordering",
        "type": "TRUE_FALSE",
        "prompt": "「少冰」和「走冰」都表示完全不放冰。",
        "options": [
          {
            "id": "a",
            "text": "正确"
          },
          {
            "id": "b",
            "text": "错误"
          }
        ],
        "explanation": "少冰是少放，走冰是不放。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-07.ice-contrast"
        ],
        "audioId": null,
        "speakingReferenceId": null,
        "sortOrder": 11
      },
      {
        "id": "cantonese.v6.question.lesson-07.spice-true",
        "lessonId": "lesson-07",
        "stageId": "restaurant-ordering",
        "type": "TRUE_FALSE",
        "prompt": "「呢個辣唔辣？」是在询问食物的辣度。",
        "options": [
          {
            "id": "a",
            "text": "正确"
          },
          {
            "id": "b",
            "text": "错误"
          }
        ],
        "explanation": "「呢個」指这个，「辣唔辣」用肯定词与「唔」组成是非问句，询问食物是否辣。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-07.spicy-check",
          "cantonese.v6.content.lesson-07.d3a"
        ],
        "audioId": null,
        "speakingReferenceId": null,
        "sortOrder": 12
      },
      {
        "id": "cantonese.v6.question.lesson-07.listen-dine-in",
        "lessonId": "lesson-07",
        "stageId": "restaurant-ordering",
        "type": "LISTENING",
        "prompt": "听标准音，顾客选了哪种用餐方式？",
        "options": [
          {
            "id": "a",
            "text": "堂食"
          },
          {
            "id": "b",
            "text": "外賣"
          },
          {
            "id": "c",
            "text": "没有说明"
          },
          {
            "id": "d",
            "text": "打包后留在店内"
          }
        ],
        "explanation": "顾客说「堂食，唔該」；「堂食」表示在店内用餐，与「外賣」相对。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-07.d1d"
        ],
        "audioId": "cantonese.v6.audio.lesson-07.d1d",
        "speakingReferenceId": null,
        "sortOrder": 13
      },
      {
        "id": "cantonese.v6.question.lesson-07.listen-ice",
        "lessonId": "lesson-07",
        "stageId": "restaurant-ordering",
        "type": "LISTENING",
        "prompt": "听标准音，顾客选择了什么冰量？",
        "options": [
          {
            "id": "a",
            "text": "少冰"
          },
          {
            "id": "b",
            "text": "走冰"
          },
          {
            "id": "c",
            "text": "加冰"
          },
          {
            "id": "d",
            "text": "未提冰量"
          }
        ],
        "explanation": "「少冰就得，唔該」表示少放冰；「走冰」才表示不加冰，两个表达的要求不同。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-07.d2c"
        ],
        "audioId": "cantonese.v6.audio.lesson-07.d2c",
        "speakingReferenceId": null,
        "sortOrder": 14
      },
      {
        "id": "cantonese.v6.question.lesson-07.listen-spicy",
        "lessonId": "lesson-07",
        "stageId": "restaurant-ordering",
        "type": "LISTENING",
        "prompt": "听标准音，店员如何描述辣度？",
        "options": [
          {
            "id": "a",
            "text": "有少少辣"
          },
          {
            "id": "b",
            "text": "唔要辣"
          },
          {
            "id": "c",
            "text": "呢個辣唔辣？"
          },
          {
            "id": "d",
            "text": "没有回答"
          }
        ],
        "explanation": "「有少少辣」表示有一点辣；「少少」说明程度，「辣」是这里描述的味道。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-07.d3b"
        ],
        "audioId": "cantonese.v6.audio.lesson-07.d3b",
        "speakingReferenceId": null,
        "sortOrder": 15
      },
      {
        "id": "cantonese.v6.question.lesson-07.speak-order",
        "lessonId": "lesson-07",
        "stageId": "restaurant-ordering",
        "type": "SPEAKING",
        "prompt": "情景：指着菜单点一个菜。听标准音、录音并 A/B 回听。",
        "options": [],
        "explanation": "本地录音自主对比，不上传、不评分。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-07.want-this"
        ],
        "audioId": "cantonese.v6.audio.lesson-07.want-this",
        "speakingReferenceId": "cantonese.v6.content.lesson-07.want-this",
        "sortOrder": 16
      },
      {
        "id": "cantonese.v6.question.lesson-07.speak-bill",
        "lessonId": "lesson-07",
        "stageId": "restaurant-ordering",
        "type": "SPEAKING",
        "prompt": "情景：吃完想结账。听标准音、录音并 A/B 回听。",
        "options": [],
        "explanation": "练习礼貌结账请求。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-07.bill-please"
        ],
        "audioId": "cantonese.v6.audio.lesson-07.bill-please",
        "speakingReferenceId": "cantonese.v6.content.lesson-07.bill-please",
        "sortOrder": 17
      },
      {
        "id": "cantonese.v6.question.lesson-07.challenge-sequence",
        "lessonId": "lesson-07",
        "stageId": "restaurant-ordering",
        "type": "SINGLE_SELECT",
        "prompt": "听到「堂食定外賣？」后，哪句回答表示在店内用餐？",
        "options": [
          {
            "id": "a",
            "text": "堂食，唔該。"
          },
          {
            "id": "b",
            "text": "外賣，唔該。"
          },
          {
            "id": "c",
            "text": "唔該，埋單。"
          },
          {
            "id": "d",
            "text": "呢個辣唔辣？"
          }
        ],
        "explanation": "「堂食」表示在店内用餐，「外賣」表示外带；听懂店员的问题后，可以用对应短句回答。",
        "prerequisiteContentIds": [
          "cantonese.v6.content.lesson-07.d1c",
          "cantonese.v6.content.lesson-07.d1d",
          "cantonese.v6.content.lesson-07.d4a",
          "cantonese.v6.content.lesson-07.d3a"
        ],
        "audioId": null,
        "speakingReferenceId": null,
        "sortOrder": 18
      }
    ],
    "audio": [
      {
        "id": "cantonese.v6.audio.lesson-07.dine-in",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "9e020e77888c42c3b72f353d9d82115ed60dcec79fcaaedca25448f400acb009",
        "fileSize": 4896
      },
      {
        "id": "cantonese.v6.audio.lesson-07.takeaway",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "68ea6176c3166ee88b59c44b39aec068b765c6d134b094382e9946a43e8801d6",
        "fileSize": 4752
      },
      {
        "id": "cantonese.v6.audio.lesson-07.take-away-action",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "ca97cb2cf17ef1a65cb6a84c77fe0ba3c1012b4d8cc48349b84a95b3f52fde95",
        "fileSize": 4752
      },
      {
        "id": "cantonese.v6.audio.lesson-07.order",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "92056d20d527c57c9549ccc894820a39c8347a470d0ec7b1ccb86dd13f3d045a",
        "fileSize": 4752
      },
      {
        "id": "cantonese.v6.audio.lesson-07.bill",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "d86419bb3461874ab36d94b8716e69d6960b6a022563c017fb4db1cc6d68f7a6",
        "fileSize": 4752
      },
      {
        "id": "cantonese.v6.audio.lesson-07.less-ice",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "b4d4e09c84eb381d0771a09ece0741fb156964324fbcf5a70c3591cae63ef048",
        "fileSize": 4896
      },
      {
        "id": "cantonese.v6.audio.lesson-07.no-ice",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "0f7357c1aa0f090d019a0e0412dc590821e746a1bc84cd5b5889c2f61c333bf7",
        "fileSize": 4752
      },
      {
        "id": "cantonese.v6.audio.lesson-07.less-sweet",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "bd9292b7c62bfef2027221846b29e1abe33d80d341ac20490ddf4fe7f8492c79",
        "fileSize": 5328
      },
      {
        "id": "cantonese.v6.audio.lesson-07.no-sweet",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "af0860cca07d229bb4324ccbac9275e9fdb9a24ea6985b83e0502959c8bb6ed7",
        "fileSize": 4896
      },
      {
        "id": "cantonese.v6.audio.lesson-07.sweetness-contrast",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "ac52d4f85d01b2ab4c941e5b85d0b7eb1da95df4bb7003d3ebcf20f0d9547f5d",
        "fileSize": 6768
      },
      {
        "id": "cantonese.v6.audio.lesson-07.not-spicy",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "5e1d95a03dea5da1c0f7f2b4e9bc4008ea4ab09e2233eaace0337f5fb811d02f",
        "fileSize": 5184
      },
      {
        "id": "cantonese.v6.audio.lesson-07.iced-lemon-tea",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "6d6b7cd4d4fe4bcbcf5bfde4018f1b1e0def9db077b19a325083e04655ab801a",
        "fileSize": 5472
      },
      {
        "id": "cantonese.v6.audio.lesson-07.two-people",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "c32c1cac728fa50a4f73b5ab023a517eea94343145eb843cab882eeba2ac23a5",
        "fileSize": 7056
      },
      {
        "id": "cantonese.v6.audio.lesson-07.want-this",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "70d552ff60cb7ee6b2b85857d090c6df4d0fb8ccf3870d046d39f7c238a9cdd6",
        "fileSize": 6912
      },
      {
        "id": "cantonese.v6.audio.lesson-07.order-drink",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "fdb76051a8f037cf0c2aafa5b4080f6f7968eb5fcfadfe5b92d964346bed4337",
        "fileSize": 11088
      },
      {
        "id": "cantonese.v6.audio.lesson-07.spicy-check",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "097656458e0d916f87b47c4c66d355d9639b7ba511878254a00a6960bcb97432",
        "fileSize": 6192
      },
      {
        "id": "cantonese.v6.audio.lesson-07.bill-please",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "6aec9ab2b62221add0b032aa45ee5a0d829f518fbd53ba14076792f4a6994d50",
        "fileSize": 7056
      },
      {
        "id": "cantonese.v6.audio.lesson-07.ice-contrast",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "fe65af589f6a645c381a850a1cfe3f4a6dc9b9669d162ccdd635340cbd087028",
        "fileSize": 6624
      },
      {
        "id": "cantonese.v6.audio.lesson-07.less-ice-phrase",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "ca3c70a7ff80f341ccf16f6e0e9373b7d31921cbf1edf5c610cc1f8af14f21cc",
        "fileSize": 7056
      },
      {
        "id": "cantonese.v6.audio.lesson-07.d1a",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "1f643d7aeb533dffd474868d465d2a7a4a17218e2cc2b1b9b2cc900e1e55af34",
        "fileSize": 5328
      },
      {
        "id": "cantonese.v6.audio.lesson-07.d1b",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "c32c1cac728fa50a4f73b5ab023a517eea94343145eb843cab882eeba2ac23a5",
        "fileSize": 7056
      },
      {
        "id": "cantonese.v6.audio.lesson-07.d1c",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "d71c89ebb27bdeb889943a9587437d2df5b6cd5dcc2ce998b9d9a25aeb2e873d",
        "fileSize": 7344
      },
      {
        "id": "cantonese.v6.audio.lesson-07.d1d",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "e075987c1218e6908b24acbfe62cc18e5027b04d56d13422b9de2dd3843e41b5",
        "fileSize": 6768
      },
      {
        "id": "cantonese.v6.audio.lesson-07.d2a",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "f2f7e533b78a68dca0504d904a868c94b9f1189286949a89d713b9d8807612a5",
        "fileSize": 12960
      },
      {
        "id": "cantonese.v6.audio.lesson-07.d2b",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "d5b0a263ea5c0b7b3d0964af38abbfcf66078f40844da9cfe4c835760407662b",
        "fileSize": 9072
      },
      {
        "id": "cantonese.v6.audio.lesson-07.d2c",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "a528ad4e6826e0743606bcc686aab11a9c8895267a372047d68ddcb4d4e182b4",
        "fileSize": 8352
      },
      {
        "id": "cantonese.v6.audio.lesson-07.d2d",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "2ca690514c5c6050f204dad7a5d08f51fb2c2453b8a39da7b9c1a104d8dfac4a",
        "fileSize": 8928
      },
      {
        "id": "cantonese.v6.audio.lesson-07.d2e",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "b1a94ad579d52d9ce61949b7216e4521d23151b046eef389679b2c272e6d3e39",
        "fileSize": 9648
      },
      {
        "id": "cantonese.v6.audio.lesson-07.d3a",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "097656458e0d916f87b47c4c66d355d9639b7ba511878254a00a6960bcb97432",
        "fileSize": 6192
      },
      {
        "id": "cantonese.v6.audio.lesson-07.d3b",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "dd2afa25500c651b36e624eca1aee9dee9bfa34f5adb7df06f4cf094a6e6f117",
        "fileSize": 6192
      },
      {
        "id": "cantonese.v6.audio.lesson-07.d3c",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "3513053fd7aff363596323c649236fa645c4192f6fc079575a161acdc982efe3",
        "fileSize": 7488
      },
      {
        "id": "cantonese.v6.audio.lesson-07.d3d",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "f1643d4087266d7656af5a678e9dc70a3ef9bc460806358b584c294190aa969b",
        "fileSize": 8784
      },
      {
        "id": "cantonese.v6.audio.lesson-07.d4a",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "6aec9ab2b62221add0b032aa45ee5a0d829f518fbd53ba14076792f4a6994d50",
        "fileSize": 7056
      },
      {
        "id": "cantonese.v6.audio.lesson-07.d4b",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "8110689d437fa5df9dff6f25ed1a106fb8f85706af108ef069a9a1f4bf794a57",
        "fileSize": 7632
      },
      {
        "id": "cantonese.v6.audio.lesson-07.d4c",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "bd5ab4f053e665cc188aa4900678fcc0cb6faa32ff1ad79c99c54a9ea1a63a63",
        "fileSize": 9072
      },
      {
        "id": "cantonese.v6.audio.lesson-07.d4d",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "922dcc18eae6eed6f5a35f0b1c910b98337130e7266a04381b9cea5de42f80f2",
        "fileSize": 8928
      },
      {
        "id": "cantonese.v6.audio.lesson-07.self-compare",
        "status": "READY",
        "audioKey": null,
        "audioVersion": null,
        "checksum": "6aec9ab2b62221add0b032aa45ee5a0d829f518fbd53ba14076792f4a6994d50",
        "fileSize": 7056
      }
    ]
  }
],
}

/** Client-only answer keys for the offline Beta fallback; Server grading remains authoritative when available. */
export const LOCAL_CANTONESE_V2_ANSWER_KEY: Readonly<Record<string, readonly string[]>> = {
  "cantonese.v6.question.lesson-01.morning-meaning": [
    "a"
  ],
  "cantonese.v6.question.lesson-01.greeting-situation": [
    "a"
  ],
  "cantonese.v6.question.lesson-01.match-hello-jyutping": [
    "a"
  ],
  "cantonese.v6.question.lesson-01.match-morning-jyutping": [
    "b"
  ],
  "cantonese.v6.question.lesson-01.match-bye-jyutping": [
    "c"
  ],
  "cantonese.v6.question.lesson-01.order-hello": [
    "b"
  ],
  "cantonese.v6.question.lesson-02.pronoun-he": [
    "c"
  ],
  "cantonese.v6.question.lesson-02.match-i-jyutping": [
    "a"
  ],
  "cantonese.v6.question.lesson-02.match-you-jyutping": [
    "b"
  ],
  "cantonese.v6.question.lesson-02.match-he-jyutping": [
    "c"
  ],
  "cantonese.v6.question.lesson-02.you-plural-meaning": [
    "b"
  ],
  "cantonese.v6.question.lesson-03.ask-name-meaning": [
    "b"
  ],
  "cantonese.v6.question.lesson-03.what-meaning": [
    "b"
  ],
  "cantonese.v6.question.lesson-03.name-meaning": [
    "a"
  ],
  "cantonese.v6.question.lesson-03.order-my-name": [
    "b"
  ],
  "cantonese.v6.question.lesson-03.answer-introduction": [
    "a"
  ],
  "cantonese.v6.question.lesson-04.not-meaning": [
    "b"
  ],
  "cantonese.v6.question.lesson-04.match-is-meaning": [
    "a"
  ],
  "cantonese.v6.question.lesson-04.match-is-not-meaning": [
    "b"
  ],
  "cantonese.v6.question.lesson-04.match-is-question-meaning": [
    "c"
  ],
  "cantonese.v6.question.lesson-04.order-negative": [
    "b"
  ],
  "cantonese.v6.question.lesson-04.affirmative-answer": [
    "a"
  ],
  "cantonese.v6.question.lesson-05.greet-morning": [
    "a"
  ],
  "cantonese.v6.question.lesson-05.long-time": [
    "a"
  ],
  "cantonese.v6.question.lesson-05.ask-help": [
    "a"
  ],
  "cantonese.v6.question.lesson-05.gift": [
    "a"
  ],
  "cantonese.v6.question.lesson-05.service": [
    "a"
  ],
  "cantonese.v6.question.lesson-05.sorry-response": [
    "a"
  ],
  "cantonese.v6.question.lesson-05.reply-how": [
    "a"
  ],
  "cantonese.v6.question.lesson-05.bye-context": [
    "a"
  ],
  "cantonese.v6.question.lesson-05.thanks-multi": [
    "a"
  ],
  "cantonese.v6.question.lesson-05.apology-multi": [
    "a",
    "b",
    "d"
  ],
  "cantonese.v6.question.lesson-05.thanks-false": [
    "b"
  ],
  "cantonese.v6.question.lesson-05.review-true": [
    "a"
  ],
  "cantonese.v6.question.lesson-05.listen-morning": [
    "a"
  ],
  "cantonese.v6.question.lesson-05.listen-thanks": [
    "a"
  ],
  "cantonese.v6.question.lesson-05.listen-apology": [
    "a"
  ],
  "cantonese.v6.question.lesson-05.challenge-open": [
    "a"
  ],
  "cantonese.v6.question.lesson-06.where-vs-how": [
    "a"
  ],
  "cantonese.v6.question.lesson-06.how-route": [
    "a"
  ],
  "cantonese.v6.question.lesson-06.left": [
    "a"
  ],
  "cantonese.v6.question.lesson-06.right": [
    "a"
  ],
  "cantonese.v6.question.lesson-06.duration": [
    "a"
  ],
  "cantonese.v6.question.lesson-06.bus-check": [
    "a"
  ],
  "cantonese.v6.question.lesson-06.repeat": [
    "a"
  ],
  "cantonese.v6.question.lesson-06.verify-left": [
    "a"
  ],
  "cantonese.v6.question.lesson-06.unknown-route": [
    "a"
  ],
  "cantonese.v6.question.lesson-06.direction-multi": [
    "a",
    "b",
    "c"
  ],
  "cantonese.v6.question.lesson-06.safety-multi": [
    "a",
    "b"
  ],
  "cantonese.v6.question.lesson-06.where-true": [
    "a"
  ],
  "cantonese.v6.question.lesson-06.route-false": [
    "a"
  ],
  "cantonese.v6.question.lesson-06.listen-left": [
    "a"
  ],
  "cantonese.v6.question.lesson-06.listen-right": [
    "a"
  ],
  "cantonese.v6.question.lesson-06.listen-time": [
    "a"
  ],
  "cantonese.v6.question.lesson-06.challenge-start": [
    "a"
  ],
  "cantonese.v6.question.lesson-06.challenge-understand": [
    "a"
  ],
  "cantonese.v6.question.lesson-07.seating": [
    "a"
  ],
  "cantonese.v6.question.lesson-07.dine-or-take": [
    "a"
  ],
  "cantonese.v6.question.lesson-07.point-menu": [
    "a"
  ],
  "cantonese.v6.question.lesson-07.ice-difference": [
    "a"
  ],
  "cantonese.v6.question.lesson-07.sweetness": [
    "a"
  ],
  "cantonese.v6.question.lesson-07.spice-question": [
    "a"
  ],
  "cantonese.v6.question.lesson-07.spice-adjust": [
    "a"
  ],
  "cantonese.v6.question.lesson-07.bill": [
    "a"
  ],
  "cantonese.v6.question.lesson-07.pay-method": [
    "a"
  ],
  "cantonese.v6.question.lesson-07.order-flow": [
    "a",
    "b",
    "c"
  ],
  "cantonese.v6.question.lesson-07.payment-multi": [
    "a"
  ],
  "cantonese.v6.question.lesson-07.ice-false": [
    "b"
  ],
  "cantonese.v6.question.lesson-07.spice-true": [
    "a"
  ],
  "cantonese.v6.question.lesson-07.listen-dine-in": [
    "a"
  ],
  "cantonese.v6.question.lesson-07.listen-ice": [
    "a"
  ],
  "cantonese.v6.question.lesson-07.listen-spicy": [
    "a"
  ],
  "cantonese.v6.question.lesson-07.challenge-sequence": [
    "a"
  ]
}
