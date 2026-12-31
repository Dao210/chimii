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
  ask: string;
  observe: string;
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
    "孩子在奇觅拆拼汉字、照图搭积木、试电路。\n认清部件的位置，弄懂小灯为什么会亮。",
  heroAlt: "翻开的书上立着「奇」字卡、积木小车和带按钮的小灯",
  tryCharacter: "试着拼个字",
  seeLearning: "看看学什么",
  examples: "动手试一试",
  reset: "重来",
  learn: "孩子学什么",
  learningTitle: "孩子动手时，在学什么？",
  parents: "家长指南",
  familyTitle: "做完以后，可以这样问。",
  familyAlt: "孩子和妈妈一起观察按下按钮后亮起的小灯",
  materials: "需要准备哪些材料？",
  preparation:
    "这三个示例可以直接在屏幕上试。半字练习可以打印到纸上。实物搭建需要自备积木或适配的电子套件。分步图和电路模拟仅供参考，请大人陪同孩子按套件说明核对元件和试搭。",
  closing: "今天，孩子想试哪一个？",
  top: "回到顶部",
  activities: {
    hanzi: {
      title: "文字互动",
      action: "拼汉字",
      question: "拼个「奇」字，\n还缺哪一块？",
      prompt: "下面已经有一个「可」了。\n选一块放到上面，拼出奇觅的「奇」。",
      panel: "部件配对",
      subject: "qí",
      skill: "拼汉字，认清字形结构",
      practice:
        "看拆字动画，再自己拼回去。拼错的字可以隔几天再练，也可以打印半字练习，在纸上补全。",
      tryIt: "拼一拼",
      ask: "「奇」上面是「大」，下面是什么？",
      observe:
        "在田字格的上半格写一个「大」，请孩子在下半格补出「可」，再把整个字读一遍。",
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
      ask: "小车转个方向，车头在哪儿？",
      observe:
        "让孩子指给你看，再问问是怎么判断的。试着用车灯作参照，看看转过来以后，左右和前后有什么变化。",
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
      ask: "按下按钮，灯为什么没亮？",
      observe:
        "请孩子演示两种让灯熄灭的办法。保持按钮按下，只改变电源的开关状态，再听孩子说说有什么发现。",
    },
  },
  puzzle: {
    missing: "选一个部件，补全上半边。",
    add: "「人」还少了一横，再试试。",
    extra: "「木」多了一竖，再试试。",
    done: "拼好了！上面是「大」，下面是「可」。",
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
    "Kids explore Chinese characters, build with bricks and test circuits. Each small experiment gives them a question they can answer for themselves.",
  heroAlt:
    "A Chinese character card, a brick car and a push-button lamp on an open book",
  tryCharacter: "Try a character",
  seeLearning: "What kids learn",
  examples: "Try it here",
  reset: "Reset",
  learn: "Learning",
  learningTitle: "What are kids learning as they play?",
  parents: "For parents",
  familyTitle: "Questions to ask together",
  familyAlt:
    "A child and her mother watch the lamp light up when she presses a button",
  materials: "What do we need?",
  preparation:
    "Try all three examples on screen. You can print practice sheets. Physical builds require your own bricks or a compatible electronics kit. The plans and simulation are guides. An adult should check the parts with the child and follow the kit instructions.",
  closing: "What would you like to try today?",
  top: "Back to top",
  activities: {
    hanzi: {
      title: "Characters",
      action: "Characters",
      question: "What’s missing from 奇?",
      prompt:
        "The bottom part, 可, is in place. Pick the piece that goes above it to make 奇.",
      panel: "Match the parts",
      subject: "qí",
      skill: "See how characters fit together",
      practice:
        "Watch a character come apart, then put it back together. Revisit mistakes later or print a sheet and write in the missing parts.",
      tryIt: "Try a character",
      ask: "What goes below 大 in 奇?",
      observe:
        "Write 大 at the top of a square. Invite your child to add 可 below it, then read the whole character aloud.",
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
      ask: "Which end is the front now?",
      observe:
        "Turn the car. Ask your child to point to the front and explain how they know. The headlights are a good clue.",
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
      ask: "Why is the lamp off when I press?",
      observe:
        "Find two ways to turn off the lamp. Keep the button pressed and change only the power. Ask your child what changed.",
    },
  },
  puzzle: {
    missing: "Pick the missing top piece.",
    add: "人 needs a horizontal stroke. Try again.",
    extra: "木 has an extra vertical stroke. Try again.",
    done: "You made 奇! 大 goes above 可.",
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
    "漢字のパーツを組み合わせたり、図を見ながらブロックを積んだり、回路を試したり。自分の手で答えを見つけよう。",
  heroAlt: "本の上に漢字カードとブロックの車、ボタンで光るランプ",
  tryCharacter: "漢字に挑戦",
  seeLearning: "学べること",
  examples: "試してみよう",
  reset: "やり直す",
  learn: "学べること",
  learningTitle: "手を動かしながら、何を学ぶ？",
  parents: "保護者の方へ",
  familyTitle: "親子で話してみよう",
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
      question: "「奇」の上には\n何が入る？",
      prompt: "下には「可」があります。上に入るパーツを選んで「奇」を作ろう。",
      panel: "パーツ合わせ",
      subject: "qí",
      skill: "漢字の組み立てを知る",
      practice:
        "漢字が分かれる様子を見て、自分で組み立てます。間違えた字を後で復習したり、印刷して足りない部分を書き込んだりできます。",
      tryIt: "漢字を作る",
      ask: "「奇」の「大」の下にあるのは？",
      observe:
        "マスの上半分に「大」を書いてください。お子さんに下半分の「可」を書き足してもらい、一緒に読みましょう。",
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
      ask: "向きを変えたら車の前はどっち？",
      observe:
        "前を指さして、どうして分かったのか話してもらいましょう。ヘッドライトが手がかりです。",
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
      ask: "ボタンを押しても光らないのはなぜ？",
      observe:
        "ランプを消す方法を二つ探します。ボタンを押したまま電源だけを切り替え、気づいたことを聞いてみましょう。",
    },
  },
  puzzle: {
    missing: "上に入るパーツを選ぼう。",
    add: "「人」には横棒が一本足りないよ。",
    extra: "「木」は縦棒が一本多いよ。",
    done: "正解！「大」の下に「可」で「奇」だよ。",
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
    "한자를 나누어 맞추고, 그림을 보며 블록을 쌓고, 회로를 시험해요. 직접 손을 움직이며 답을 찾아보세요.",
  heroAlt: "펼친 책 위의 한자 카드, 블록 자동차와 버튼이 달린 전구",
  tryCharacter: "한자 맞추기",
  seeLearning: "배우는 내용",
  examples: "직접 해 보기",
  reset: "다시",
  learn: "배우는 내용",
  learningTitle: "만들며 무엇을 배울까요?",
  parents: "부모님께",
  familyTitle: "함께 이야기를 나눠 보세요.",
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
      question: "奇의 위쪽에\n무엇이 올까요?",
      prompt: "아래에 可가 있어요. 위에 놓을 조각을 골라 奇를 완성해요.",
      panel: "조각 맞추기",
      subject: "qí",
      skill: "한자의 구조 익히기",
      practice:
        "한자가 나뉘는 모습을 보고 직접 맞춰요. 틀린 글자는 나중에 다시 연습하거나 연습지를 인쇄해 빈 부분을 써넣을 수 있어요.",
      tryIt: "한자 맞추기",
      ask: "奇에서 大 아래에는 무엇이 있나요?",
      observe:
        "칸 위쪽에 大를 쓰고 아이가 아래쪽에 可를 쓰게 해 보세요. 완성된 글자를 소리 내어 읽어 보세요.",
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
      ask: "방향을 바꾸면 어느 쪽이 앞일까요?",
      observe:
        "아이에게 앞쪽을 가리키고 그 이유를 설명해 달라고 해 보세요. 전조등이 힌트가 돼요.",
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
      ask: "버튼을 눌러도 왜 불이 안 켜질까요?",
      observe:
        "불을 끄는 두 가지 방법을 찾아보세요. 버튼을 누른 채 전원만 바꿔 보고 무엇이 달라졌는지 물어보세요.",
    },
  },
  puzzle: {
    missing: "윗부분에 맞는 조각을 고르세요.",
    add: "人에는 가로획이 하나 부족해요.",
    extra: "木에는 세로획이 하나 더 있어요.",
    done: "정답! 大 아래에 可를 놓으면 奇가 돼요.",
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
