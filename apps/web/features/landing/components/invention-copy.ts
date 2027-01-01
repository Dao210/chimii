import type { Locale } from "../i18n";

export const activities = ["hanzi", "bricks", "circuit"] as const;
export type Activity = (typeof activities)[number];

type ActivityCopy = {
  title: string;
  action: string;
  question: string;
  prompt: string;
  panel: string;
  subject: string;
  skill: string;
  practice: string;
  tryIt: string;
  guide: { question: string; answer: string }[];
};

export type InventionCopy = {
  navigation: string;
  language: string;
  start: string;
  dashboard: string;
  back: string;
  headline: string;
  intro: string;
  heroAlt: string;
  tryCharacter: string;
  seeLearning: string;
  examples: string;
  reset: string;
  learn: string;
  learningTitle: string;
  parents: string;
  familyTitle: string;
  familyAlt: string;
  materials: string;
  preparation: string;
  closing: string;
  top: string;
  activities: Record<Activity, ActivityCopy>;
  puzzle: { missing: string; add: string; extra: string; done: string };
  car: {
    previous: string;
    next: string;
    turn: string;
    hints: [string, string, string, string];
  };
  lamp: {
    switchOff: string;
    switchOn: string;
    release: string;
    press: string;
    on: string;
    off: string;
    noPower: string;
  };
};

const zh: InventionCopy = {
  navigation: "首页导航",
  language: "选择语言",
  start: "开始体验",
  dashboard: "进入奇觅",
  back: "返回首页",
  headline: "拼个字，搭辆车，\n点亮一盏灯。",
  intro:
    "把听写里总写错的字，变成好玩的拼图。\n用积木搭出自己的小车，亲手探索电路的奥秘。",
  heroAlt: "翻开的书上立着「奇」字卡、积木小车和带按钮的小灯",
  tryCharacter: "体验趣味拼字",
  seeLearning: "看看孩子能学什么",
  examples: "动手试一试",
  reset: "重来",
  learn: "孩子学什么",
  learningTitle: "孩子动手时，在学什么？",
  parents: "家长指南",
  familyTitle: "家长可以怎样陪孩子练习？",
  familyAlt: "孩子和妈妈一起观察按下按钮后亮起的小灯",
  materials: "需要准备哪些材料？",
  preparation:
    "这三个示例可以直接在屏幕上试。半字练习可以打印到纸上。实物搭建需要自备积木或适配的电子套件。分步图和电路模拟仅供参考，请大人陪同孩子按套件说明核对元件和试搭。",
  closing: "今天，孩子想试哪一个？",
  top: "回到顶部",
  activities: {
    hanzi: {
      title: "趣味拼字",
      action: "拼汉字",
      question: "会认的字，\n怎么又写错了？",
      prompt: "少一横、多一竖，字就变了样。\n像玩拼图一样，试试把「奇」字拼回来。",
      panel: "汉字拼图",
      subject: "qí",
      skill: "总写错的字，拼着记",
      practice:
        "字词练了好几遍，听写还是容易写错？让孩子像玩拼图一样拆开汉字、重新拼好，记住每个偏旁和部件的位置。容易写错的字词，隔几天再练一练，让记忆更牢固。",
      tryIt: "试试拼字记忆",
      guide: [
        {
          question: "孩子反复抄写，听写还是写错，怎么办？",
          answer:
            "试试把这个字拆开来记。比如孩子总把「干燥」写成「干躁」，就让他观察「燥」字的左边，再想想，火可以把东西烘干。让孩子自己选出火字旁，亲手拼出正确的字，再试着写一遍。",
        },
        {
          question: "学校听写和作业里的错字，可以单独练习吗？",
          answer:
            "可以。家长选好孩子档案，把孩子写错的字词按正确写法录入「错字复习」，奇觅就会安排后续练习。哪些字经常出错、哪些字今天需要复习，都可以直接查看。",
        },
        {
          question: "孩子在屏幕上会拼，到了纸上也会写吗？",
          answer:
            "拼字之后，还可以打印半字填空练习。比如写「骏马」，让孩子补上「骏」缺少的部件，再看拼音把「马」完整写出来。收起练习纸后，再试着独立默写整个词。",
        },
      ],
    },
    bricks: {
      title: "积木创作",
      action: "搭积木",
      question: "小车的车顶，\n哪一步装？",
      prompt:
        "从装好车轮的底盘开始，一步步往上搭。\n把小车转个方向，找找车头在哪里。",
      panel: "搭建步骤",
      subject: "积木小车",
      skill: "搭积木，看懂空间位置",
      practice:
        "写下想搭的东西，AI 生成积木方案。转一转模型，对照零件清单，跟着分步图一层层搭。",
      tryIt: "搭一搭",
      guide: [
        {
          question: "小车转个方向，车头在哪儿？",
          answer:
            "让孩子指给你看，再问问是怎么判断的。试着用车灯作参照，看看转过来以后，左右和前后有什么变化。",
        },
      ],
    },
    circuit: {
      title: "电子搭建",
      action: "试电路",
      question: "松开按钮，\n灯还会亮吗？",
      prompt: "先猜一猜，再松开按钮试试。\n关掉电源后，按下按钮会怎样？",
      panel: "逻辑预览",
      subject: "按钮和灯",
      skill: "试电路，发现因果关系",
      practice:
        "在屏幕上试试按钮和电源的不同组合，观察小灯什么时候亮。有适配套件时，再和大人一起对照步骤连接。",
      tryIt: "试一试",
      guide: [
        {
          question: "按下按钮，灯为什么没亮？",
          answer:
            "请孩子演示两种让灯熄灭的办法。保持按钮按下，只改变电源的开关状态，再听孩子说说有什么发现。",
        },
      ],
    },
  },
  puzzle: {
    missing: "「可」的上面，应该放哪一块？",
    add: "差一点！「人」还少了一横。",
    extra: "仔细看看，「木」多了一竖哦。",
    done: "拼对了！上面是「大」，下面是「可」，合起来就是「奇」。",
  },
  car: {
    previous: "上一步",
    next: "下一步",
    turn: "转个方向",
    hints: [
      "从底盘和车轮开始。",
      "加上车身和车窗，车头朝哪边？",
      "第 3 步装车顶。找找左边的黄色车灯。",
      "现在黄色车灯朝右，车顶还是在上面。",
    ],
  },
  lamp: {
    switchOff: "关掉电源",
    switchOn: "打开电源",
    release: "松开按钮",
    press: "按下按钮",
    on: "灯亮了！现在松开按钮试试。",
    off: "灯灭了。电源开着，试试按下按钮。",
    noPower: "电源关着，按下按钮灯也不亮。",
  },
};

const en: InventionCopy = {
  navigation: "Main navigation",
  language: "Choose language",
  start: "Get started",
  dashboard: "Open CHIMII",
  back: "Home",
  headline: "Piece together a character. Build a car. Light a lamp.",
  intro:
    "Turn the Chinese characters your child finds tricky in dictation into puzzles. Build a car with bricks and discover how circuits work.",
  heroAlt:
    "A Chinese character card, a brick car and a push-button lamp on an open book",
  tryCharacter: "Try a puzzle",
  seeLearning: "What kids learn",
  examples: "Try it here",
  reset: "Reset",
  learn: "Learning",
  learningTitle: "What are kids learning as they play?",
  parents: "For parents",
  familyTitle: "How can I help my child practice?",
  familyAlt:
    "A child and her mother watch the lamp light up when she presses a button",
  materials: "What do we need?",
  preparation:
    "Try all three examples on screen. You can print practice sheets. Physical builds require your own bricks or a compatible electronics kit. The plans and simulation are guides. An adult should check the parts with the child and follow the kit instructions.",
  closing: "What would you like to try today?",
  top: "Back to top",
  activities: {
    hanzi: {
      title: "Character puzzles",
      action: "Puzzles",
      question: "Easy to read,\nhard to write?",
      prompt:
        "One extra stroke can change a character. Which piece completes 奇?",
      panel: "Character puzzle",
      subject: "qí",
      skill: "Remember tricky characters",
      practice:
        "Still mixing up characters in dictation? Children take each one apart and put it back together like a puzzle, learning where each piece goes. The tricky ones come back for more practice a few days later.",
      tryIt: "Try a puzzle",
      guide: [
        {
          question:
            "Why does my child still make mistakes after copying a word many times?",
          answer:
            "Try taking the character apart. If your child writes 干躁 instead of 干燥 (dry), look at the left of 燥 together. What can dry things out? Heat! Have your child find 火 (fire), finish the puzzle and write the word from memory.",
        },
        {
          question:
            "Can we practice words from school dictation and homework?",
          answer:
            "Yes. Choose your child’s profile and enter the correct forms of the words they missed under Review. Chimii schedules practice and shows which words trip them up most often and which are due today.",
        },
        {
          question:
            "How do we go from solving puzzles to writing on paper?",
          answer:
            "Print a worksheet after a puzzle. In 骏马, for example, your child fills in the missing part of 骏 and uses the pinyin to write all of 马. Then put the sheet aside and try writing the whole word from memory.",
        },
      ],
    },
    bricks: {
      title: "Brick building",
      action: "Bricks",
      question: "When does the roof go on?",
      prompt:
        "Start with the wheels and chassis. Build up one layer at a time, then turn the car and find the front.",
      panel: "Build steps",
      subject: "Brick car",
      skill: "Explore position and direction",
      practice:
        "Describe a model and AI makes a brick plan. Rotate the model, check the parts list and follow each step.",
      tryIt: "Build a car",
      guide: [
        {
          question: "Which end is the front now?",
          answer:
            "Turn the car. Ask your child to point to the front and explain how they know. The headlights are a good clue.",
        },
      ],
    },
    circuit: {
      title: "Circuits",
      action: "Circuits",
      question: "Will the lamp stay on?",
      prompt:
        "Predict what happens when you release the button. Now turn off the power and try pressing it again.",
      panel: "Simulation",
      subject: "Lamp",
      skill: "Discover cause and effect",
      practice:
        "Change the power and button settings to see when the lamp lights up. With a compatible kit, follow the steps with an adult.",
      tryIt: "Test the lamp",
      guide: [
        {
          question: "Why is the lamp off when I press?",
          answer:
            "Find two ways to turn off the lamp. Keep the button pressed and change only the power. Ask your child what changed.",
        },
      ],
    },
  },
  puzzle: {
    missing: "Which piece goes above 可?",
    add: "Almost! 人 needs a horizontal stroke.",
    extra: "Look closely. 木 has an extra vertical stroke.",
    done: "You got it! 大 above 可 makes 奇.",
  },
  car: {
    previous: "Back",
    next: "Next",
    turn: "Turn car",
    hints: [
      "Start with the chassis and wheels.",
      "Add the body and windows. Find the front.",
      "The roof goes on in step 3. The headlight points left.",
      "The light points right. The roof is still on top.",
    ],
  },
  lamp: {
    switchOff: "Power off",
    switchOn: "Power on",
    release: "Release",
    press: "Press",
    on: "The lamp is on. Try releasing the button.",
    off: "The lamp is off. Try pressing the button.",
    noPower: "Without power, pressing the button won’t light the lamp.",
  },
};

const ja: InventionCopy = {
  navigation: "メインナビゲーション",
  language: "言語を選択",
  start: "はじめる",
  dashboard: "奇觅を開く",
  back: "ホームへ",
  headline: "漢字を組み立て、\n車を作り、\n明かりをつけよう。",
  intro:
    "書き取りで何度も間違える漢字を、楽しいパズルに。ブロックで車を作って、回路の仕組みも試せます。",
  heroAlt: "本の上に漢字カードとブロックの車、ボタンで光るランプ",
  tryCharacter: "パズルに挑戦",
  seeLearning: "何が学べる？",
  examples: "試してみよう",
  reset: "やり直す",
  learn: "学べること",
  learningTitle: "手を動かしながら、何を学ぶ？",
  parents: "保護者の方へ",
  familyTitle: "親子でどう練習すればいい？",
  familyAlt: "親子でボタンを押してランプの変化を見ている様子",
  materials: "何を用意すればいい？",
  preparation:
    "ここにある例は画面だけで試せます。書き込み用の練習問題は印刷できます。実際に作るときはブロックや対応キットをご用意ください。図とシミュレーションは参考です。大人と一緒に部品を確認し、キットの説明書に沿って作りましょう。",
  closing: "今日はどれを試してみる？",
  top: "上に戻る",
  activities: {
    hanzi: {
      title: "漢字パズル",
      action: "漢字",
      question: "読めるのに、\n書くと迷う？",
      prompt: "線が一本違うと、別の字に。\nパーツを選んで「奇」を完成させよう。",
      panel: "漢字パズル",
      subject: "qí",
      skill: "苦手な漢字をパズルで覚える",
      practice:
        "何度練習しても書き取りで間違える字はありませんか？ 漢字をパーツに分けて自分の手で組み立てると、どこに何が入るかが見えてきます。苦手な字は数日後にもう一度練習できます。",
      tryIt: "漢字を組み立てる",
      guide: [
        {
          question: "何度書き写しても書き取りで間違えるときは？",
          answer:
            "漢字を分けて見てみましょう。例えば「干燥」を「干躁」と書いたら、「燥」の左側に注目。「火で温めると乾くね」と声をかけてみてください。お子さんが火へんを選んで組み立てたら、今度は自分で書いてみましょう。",
        },
        {
          question: "学校の書き取りや宿題で間違えた字を練習できますか？",
          answer:
            "はい。お子さんのプロフィールを選び、「復習」に間違えた漢字や単語を正しい表記で登録すると、復習の予定が組まれます。よく間違える字や今日の復習内容も確認できます。",
        },
        {
          question: "画面で組み立てた字を、紙にも書けるようにするには？",
          answer:
            "パズルの後は穴埋めプリントで練習できます。たとえば「骏马」なら、「骏」の足りない部分を書き足し、「马」はピンインを見て一字まるごと書きます。最後にプリントを伏せて、単語全体を書いてみましょう。",
        },
      ],
    },
    bricks: {
      title: "ブロック工作",
      action: "ブロック",
      question: "車の屋根は\nいつのせる？",
      prompt:
        "車輪のついた土台から順に組み立てよう。向きを変えたら、車の前はどっち？",
      panel: "組み立て手順",
      subject: "車",
      skill: "位置と向きをつかむ",
      practice:
        "作りたいものを入力すると、AI が組み立て図を作成。模型を回し、部品を確かめながら一段ずつ組み立てます。",
      tryIt: "車を組み立てる",
      guide: [
        {
          question: "向きを変えたら車の前はどっち？",
          answer:
            "前を指さして、どうして分かったのか話してもらいましょう。ヘッドライトが手がかりです。",
        },
      ],
    },
    circuit: {
      title: "電子工作",
      action: "回路",
      question: "ボタンを離すと\nどうなる？",
      prompt:
        "予想してからボタンを離してみよう。電源を切ってから押すとどうなるかな？",
      panel: "動作の予想",
      subject: "ランプ",
      skill: "原因と結果を考える",
      practice:
        "画面で電源とボタンの組み合わせを変え、ランプがつく条件を調べます。対応キットがあれば大人と一緒に接続してみましょう。",
      tryIt: "ランプを試す",
      guide: [
        {
          question: "ボタンを押しても光らないのはなぜ？",
          answer:
            "ランプを消す方法を二つ探します。ボタンを押したまま電源だけを切り替え、気づいたことを聞いてみましょう。",
        },
      ],
    },
  },
  puzzle: {
    missing: "「可」の上に置くのはどれかな？",
    add: "おしい！「人」には横線が一本足りないよ。",
    extra: "よく見てみよう。「木」は縦線が一本多いよ。",
    done: "正解！上に「大」、下に「可」で「奇」だよ。",
  },
  car: {
    previous: "戻る",
    next: "次へ",
    turn: "向きを変える",
    hints: [
      "土台と車輪から始めよう。",
      "車体と窓をつけよう。前はどっち？",
      "屋根は3番目。黄色いライトは左側だよ。",
      "ライトは右側。屋根は上のままだね。",
    ],
  },
  lamp: {
    switchOff: "電源を切る",
    switchOn: "電源を入れる",
    release: "離す",
    press: "押す",
    on: "光った！ボタンを離してみよう。",
    off: "消えたね。もう一度押してみよう。",
    noPower: "電源が切れているとボタンを押しても光らないよ。",
  },
};

const ko: InventionCopy = {
  navigation: "주 메뉴",
  language: "언어 선택",
  start: "시작하기",
  dashboard: "CHIMII 열기",
  back: "홈으로",
  headline: "한자를 맞추고\n자동차를 만들고\n불을 켜 봐요.",
  intro:
    "받아쓰기에서 자꾸 틀리는 한자를 재미있는 퍼즐로 익혀요. 블록으로 자동차를 만들고 회로가 어떻게 작동하는지도 알아봐요.",
  heroAlt: "펼친 책 위의 한자 카드, 블록 자동차와 버튼이 달린 전구",
  tryCharacter: "한자 퍼즐 해 보기",
  seeLearning: "무엇을 배울까요?",
  examples: "직접 해 보기",
  reset: "다시",
  learn: "배우는 내용",
  learningTitle: "만들며 무엇을 배울까요?",
  parents: "부모님께",
  familyTitle: "아이와 함께 어떻게 연습할까요?",
  familyAlt: "버튼을 눌러 불이 켜지는 모습을 관찰하는 아이와 엄마",
  materials: "무엇을 준비해야 하나요?",
  preparation:
    "세 예시는 화면에서 바로 체험할 수 있어요. 한자 연습지는 인쇄할 수 있습니다. 실제로 만들려면 블록이나 호환 전자 키트가 필요합니다. 단계별 그림과 시뮬레이션은 참고용입니다. 어른과 함께 부품을 확인하고 키트 설명서를 따라 주세요.",
  closing: "오늘은 무엇을 해 볼까요?",
  top: "맨 위로",
  activities: {
    hanzi: {
      title: "한자 퍼즐",
      action: "한자",
      question: "읽을 수 있는데\n쓰려면 헷갈려요?",
      prompt: "획 하나만 달라도 다른 글자가 돼요.\n알맞은 조각을 골라 ‘奇’를 완성해 보세요.",
      panel: "한자 퍼즐",
      subject: "qí",
      skill: "헷갈리는 한자를 퍼즐로 기억해요",
      practice:
        "여러 번 연습해도 받아쓰기에서 자꾸 틀리나요? 한자를 조각으로 나누고 퍼즐처럼 다시 맞추며 각 부분의 자리를 익혀요. 헷갈리는 글자는 며칠 뒤에 다시 연습해요.",
      tryIt: "한자 맞춰 보기",
      guide: [
        {
          question: "여러 번 따라 써도 받아쓰기에서 틀리면 어떻게 하나요?",
          answer:
            "한자를 나눠서 살펴보세요. ‘干燥’를 ‘干躁’로 썼다면 ‘燥’의 왼쪽을 보며 불로 물건을 말릴 수 있다는 걸 떠올려 보세요. 아이가 직접 ‘火’를 골라 글자를 완성한 다음 종이에 써 보게 해 주세요.",
        },
        {
          question: "학교 받아쓰기나 숙제에서 틀린 글자만 따로 연습할 수 있나요?",
          answer:
            "네. 아이 프로필을 선택하고 ‘복습’에서 틀린 글자나 단어를 올바른 표기로 등록하세요. 복습 일정이 자동으로 정해지고 자주 틀리는 글자와 오늘 복습할 단어를 확인할 수 있어요.",
        },
        {
          question: "화면에서 맞춘 한자를 종이에도 쓰려면 어떻게 연습하나요?",
          answer:
            "퍼즐을 맞춘 뒤 빈칸 채우기 학습지를 인쇄해 보세요. 예를 들어 ‘骏马’에서는 ‘骏’의 빠진 부분을 채우고, ‘马’는 병음을 보고 글자 전체를 써요. 마지막에는 학습지를 덮고 단어 전체를 써 보세요.",
        },
      ],
    },
    bricks: {
      title: "블록 만들기",
      action: "블록",
      question: "자동차 지붕은\n언제 올릴까요?",
      prompt:
        "바퀴가 달린 밑판부터 차례대로 조립해요. 방향을 바꾸면 어디가 앞일까요?",
      panel: "조립 순서",
      subject: "자동차",
      skill: "위치와 방향 파악하기",
      practice:
        "만들고 싶은 것을 입력하면 AI가 조립 방법을 제안해요. 모형을 돌려 보고 부품을 확인하며 차근차근 조립해요.",
      tryIt: "자동차 만들기",
      guide: [
        {
          question: "방향을 바꾸면 어느 쪽이 앞일까요?",
          answer:
            "아이에게 앞쪽을 가리키고 그 이유를 설명해 달라고 해 보세요. 전조등이 힌트가 돼요.",
        },
      ],
    },
    circuit: {
      title: "전자 회로",
      action: "회로",
      question: "버튼에서 손을 떼도\n불이 켜질까요?",
      prompt:
        "먼저 예상해 보고 버튼에서 손을 떼 보세요. 전원을 끄고 다시 누르면 어떻게 될까요?",
      panel: "동작 미리보기",
      subject: "전구",
      skill: "원인과 결과 알아보기",
      practice:
        "화면에서 전원과 버튼 상태를 바꾸며 전구가 켜지는 조건을 찾아요. 호환 키트가 있으면 어른과 함께 연결해 보세요.",
      tryIt: "전구 켜 보기",
      guide: [
        {
          question: "버튼을 눌러도 왜 불이 안 켜질까요?",
          answer:
            "불을 끄는 두 가지 방법을 찾아보세요. 버튼을 누른 채 전원만 바꿔 보고 무엇이 달라졌는지 물어보세요.",
        },
      ],
    },
  },
  puzzle: {
    missing: "‘可’ 위에는 어떤 조각이 들어갈까요?",
    add: "아까워요! ‘人’에는 가로획이 하나 부족해요.",
    extra: "잘 살펴보세요. ‘木’에는 세로획이 하나 더 있어요.",
    done: "정답이에요! 위에 ‘大’, 아래에 ‘可’를 놓으면 ‘奇’가 돼요.",
  },
  car: {
    previous: "이전",
    next: "다음",
    turn: "방향 바꾸기",
    hints: [
      "밑판과 바퀴부터 시작해요.",
      "차체와 창문을 달아요. 앞은 어디일까요?",
      "3단계에서 지붕을 올려요. 전조등은 왼쪽에 있어요.",
      "전조등은 오른쪽, 지붕은 그대로 위에 있어요.",
    ],
  },
  lamp: {
    switchOff: "전원 끄기",
    switchOn: "전원 켜기",
    release: "손 떼기",
    press: "누르기",
    on: "불이 켜졌어요! 손을 떼 보세요.",
    off: "불이 꺼졌어요. 버튼을 눌러 보세요.",
    noPower: "전원을 끄면 버튼을 눌러도 불이 안 켜져요.",
  },
};

export const inventionCopy: Record<Locale, InventionCopy> = {
  "zh-Hans": zh,
  en,
  ja,
  ko,
};
