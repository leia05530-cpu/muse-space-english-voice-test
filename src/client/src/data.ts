export type Level = "A1" | "A2" | "B1" | "B2" | "C1";
export const LEVELS: Level[] = ["A1", "A2", "B1", "B2", "C1"];
export const LEVEL_INFO: Record<Level, { name: string; desc: string }> = {
  A1: { name: "入门", desc: "能自我介绍，理解日常简单句" },
  A2: { name: "基础", desc: "能处理购物、问路等日常事务" },
  B1: { name: "进阶", desc: "能旅行交流，讲述经历与计划" },
  B2: { name: "流利", desc: "能讨论观点，理解较复杂文本" },
  C1: { name: "熟练", desc: "能自如表达，处理学术与职场话题" },
};

export interface Lesson {
  id: string;
  level: Level;
  category: "跟读" | "听力" | "口语" | "情景";
  title: string;
  sentence: string;
  translation: string;
  tip: string;
  prompt?: string;
  keywords: string[];
}

export const LESSONS: Lesson[] = [
  { id: "a1-1", level: "A1", category: "跟读", title: "自我介绍", sentence: "Hello, my name is Anna. I am from China.", translation: "你好，我叫安娜，我来自中国。", tip: "name is 连读，China 重音在第一个音节。", keywords: ["my name is 我叫", "be from 来自"] },
  { id: "a1-2", level: "A1", category: "听力", title: "问时间", sentence: "Excuse me, what time is it now?", translation: "打扰一下，现在几点了？", tip: "Excuse me 中 cuse 读 /skjuːz/，注意升调。", keywords: ["excuse me 打扰一下", "what time 几 点"] },
  { id: "a1-3", level: "A1", category: "口语", title: "点一杯水", sentence: "Can I have a glass of water, please?", translation: "可以给我一杯水吗？", tip: "glass of 连读，please 语调上扬更礼貌。", prompt: "你在餐厅想点一杯水，怎么说？", keywords: ["a glass of 一杯"] },
  { id: "a1-4", level: "A1", category: "情景", title: "问路", sentence: "Where is the nearest bus stop?", translation: "最近的公交站在哪里？", tip: "nearest 中 ea 读 /ɪə/，bus stop 重音在 bus。", keywords: ["nearest 最近的", "bus stop 公交站"] },

  { id: "a2-1", level: "A2", category: "跟读", title: "日常安排", sentence: "I usually get up at seven and have breakfast with my family.", translation: "我通常七点起床，和家人一起吃早餐。", tip: "usually 读 /ˈjuːʒuəli/，get up 连读。", keywords: ["usually 通常", "get up 起床"] },
  { id: "a2-2", level: "A2", category: "听力", title: "购物询价", sentence: "How much is this jacket? Can I try it on?", translation: "这件夹克多少钱？我可以试穿吗？", tip: "try it on 三个词连读，it 的 t 弱读。", keywords: ["how much 多少钱", "try on 试穿"] },
  { id: "a2-3", level: "A2", category: "口语", title: "谈周末", sentence: "Last weekend, I went hiking with my friends in the mountains.", translation: "上周末我和朋友去山里徒步了。", tip: "went 是 go 的过去式，hiking 中 i 读 /aɪ/。", prompt: "用过去时说说你上周末做了什么。", keywords: ["last weekend 上周末", "go hiking 去徒步"] },
  { id: "a2-4", level: "A2", category: "情景", title: "订酒店", sentence: "I would like to book a double room for two nights.", translation: "我想订一间双人房，住两晚。", tip: "would like to 是礼貌说法，double 读 /ˈdʌbl/。", keywords: ["book 预订", "double room 双人房"] },

  { id: "b1-1", level: "B1", category: "跟读", title: "学习计划", sentence: "I have been learning English for two years, and I practice speaking every day.", translation: "我学英语已经两年了，每天都练习口语。", tip: "have been learning 是现在完成进行时，for 接时间段。", keywords: ["have been doing 一直在做", "practice speaking 练习口语"] },
  { id: "b1-2", level: "B1", category: "听力", title: "机场广播", sentence: "Passengers for flight CA183 should proceed to gate twenty-six.", translation: "乘坐 CA183 航班的乘客请前往 26 号登机口。", tip: "passengers 重音在首音节，proceed to 连读。", keywords: ["passenger 乘客", "proceed to 前往", "gate 登机口"] },
  { id: "b1-3", level: "B1", category: "口语", title: "表达看法", sentence: "In my opinion, learning a language is easier when you enjoy the process.", translation: "在我看来，当你享受过程时，学语言会更容易。", tip: "In my opinion 是观点表达的经典开头。", prompt: "你觉得学英语最重要的是什么？用 In my opinion 开头说一句。", keywords: ["in my opinion 在我看来", "process 过程"] },
  { id: "b1-4", level: "B1", category: "情景", title: "看医生", sentence: "I have had a sore throat and a slight fever since yesterday.", translation: "我从昨天开始喉咙痛，还有点发烧。", tip: "since 接时间点，sore throat 读 /sɔː θrəʊt/。", keywords: ["sore throat 喉咙痛", "fever 发烧", "since 自从"] },

  { id: "b2-1", level: "B2", category: "跟读", title: "科技影响", sentence: "Artificial intelligence is transforming the way we work, learn, and communicate.", translation: "人工智能正在改变我们工作、学习和沟通的方式。", tip: "transforming 重音在 form，三个动词并列注意停顿。", keywords: ["artificial intelligence 人工智能", "transform 改变"] },
  { id: "b2-2", level: "B2", category: "听力", title: "会议安排", sentence: "The meeting has been postponed until Thursday due to scheduling conflicts.", translation: "由于日程冲突，会议已推迟到周四。", tip: "postponed 读 /pəˈspəʊnd/，due to 表示由于。", keywords: ["postpone 推迟", "due to 由于", "conflict 冲突"] },
  { id: "b2-3", level: "B2", category: "口语", title: "权衡利弊", sentence: "Working from home saves commuting time, although it can blur the boundary between work and life.", translation: "居家办公节省通勤时间，尽管它会模糊工作与生活的界限。", tip: "although 引导让步，boundary 读 /ˈbaʊndri/。", prompt: "谈谈居家办公的一个优点和一个缺点。", keywords: ["commuting 通勤", "blur 模糊", "boundary 界限"] },
  { id: "b2-4", level: "B2", category: "情景", title: "面试回答", sentence: "One of my strengths is that I can stay calm and solve problems under pressure.", translation: "我的优势之一是能在压力下保持冷静并解决问题。", tip: "under pressure 是固定搭配，strengths 中 ths 连读。", keywords: ["strength 优势", "under pressure 在压力下"] },

  { id: "c1-1", level: "C1", category: "跟读", title: "学术表达", sentence: "The findings suggest that early exposure to a second language significantly enhances cognitive flexibility.", translation: "研究结果表明，早期接触第二语言能显著增强认知灵活性。", tip: "significantly 重音在 nif，exposure to 是搭配。", keywords: ["findings 研究结果", "exposure to 接触", "enhance 增强"] },
  { id: "c1-2", level: "C1", category: "听力", title: "新闻播报", sentence: "Economists warn that persistent inflation could undermine consumer confidence in the coming quarters.", translation: "经济学家警告，持续的通胀可能在未来几个季度削弱消费者信心。", tip: "persistent 重音在 sis，undermine 读 /ˌʌndəˈmaɪn/。", keywords: ["persistent 持续的", "inflation 通胀", "undermine 削弱"] },
  { id: "c1-3", level: "C1", category: "口语", title: "深度讨论", sentence: "It could be argued that social media has reshaped public discourse in ways we are only beginning to understand.", translation: "可以说，社交媒体以我们才刚开始理解的方式重塑了公共话语。", tip: "It could be argued that 是学术讨论的委婉表达。", prompt: "社交媒体如何改变了公共讨论？发表你的看法。", keywords: ["it could be argued that 可以说", "discourse 话语", "reshape 重塑"] },
  { id: "c1-4", level: "C1", category: "情景", title: "谈判协商", sentence: "We are prepared to make concessions on the timeline, provided that quality standards are not compromised.", translation: "只要质量标准不受影响，我们愿意在时间安排上做出让步。", tip: "provided that 表示只要，concessions 读 /kənˈseʃnz/。", keywords: ["make concessions 做出让步", "provided that 只要", "compromise 妥协/损害"] },
];

export interface TestQuestion {
  id: string;
  skill: "词汇" | "语法" | "听力" | "阅读";
  level: Level;
  question: string;
  listenText?: string;
  options: string[];
  answer: number;
  explanation: string;
}

export const TEST_QUESTIONS: TestQuestion[] = [
  { id: "q1", skill: "词汇", level: "A1", question: "“苹果”用英语怎么说？", options: ["banana", "apple", "orange", "grape"], answer: 1, explanation: "apple 是苹果，banana 香蕉，orange 橙子，grape 葡萄。" },
  { id: "q2", skill: "语法", level: "A1", question: "She ___ a student.", options: ["am", "is", "are", "be"], answer: 1, explanation: "主语 she 是第三人称单数，be 动词用 is。" },
  { id: "q3", skill: "听力", level: "A1", question: "听录音，选出你听到的句子意思。", listenText: "I have two brothers.", options: ["我有两个哥哥/弟弟。", "我有两本书。", "我今年二十岁。", "我有两个朋友。"], answer: 0, explanation: "brothers 是兄弟，two brothers 两个兄弟。" },
  { id: "q4", skill: "词汇", level: "A2", question: "Which word means “便宜的”?", options: ["expensive", "cheap", "heavy", "bright"], answer: 1, explanation: "cheap 便宜的，expensive 昂贵的。" },
  { id: "q5", skill: "语法", level: "A2", question: "We ___ to the park yesterday.", options: ["go", "goes", "went", "going"], answer: 2, explanation: "yesterday 表示过去，go 的过去式是 went。" },
  { id: "q6", skill: "听力", level: "A2", question: "听录音，说话人想做什么？", listenText: "Could you tell me how to get to the station?", options: ["买一张车票", "问去车站的路", "预订一间房", "借一支笔"], answer: 1, explanation: "how to get to the station 是问如何到达车站。" },
  { id: "q7", skill: "阅读", level: "A2", question: "“The library opens at nine and closes at six.” 图书馆几点关门？", options: ["九点", "五点", "六点", "七点"], answer: 2, explanation: "closes at six，六点关门。" },
  { id: "q8", skill: "语法", level: "B1", question: "I have lived here ___ 2019.", options: ["for", "since", "from", "at"], answer: 1, explanation: "since 接时间点（2019），for 接时间段。" },
  { id: "q9", skill: "词汇", level: "B1", question: "The movie was so ___ that I fell asleep.", options: ["exciting", "boring", "amazing", "funny"], answer: 1, explanation: "睡着了说明电影无聊，boring。" },
  { id: "q10", skill: "听力", level: "B1", question: "听录音，为什么会议改期？", listenText: "The meeting was moved to Friday because the manager is traveling this week.", options: ["经理出差", "会议室被占用", "资料没准备好", "天气不好"], answer: 0, explanation: "because the manager is traveling，经理在出差。" },
  { id: "q11", skill: "语法", level: "B2", question: "If I ___ more time, I would travel around the world.", options: ["have", "had", "will have", "has"], answer: 1, explanation: "虚拟语气：与现在事实相反，if 从句用过去式 had。" },
  { id: "q12", skill: "阅读", level: "B2", question: "“Despite the heavy rain, the outdoor concert attracted thousands of fans.” 这句话的意思是？", options: ["因为下大雨，音乐会取消了", "尽管下大雨，音乐会仍吸引了数千粉丝", "音乐会改到了室内举行", "粉丝们冒雨排队退票"], answer: 1, explanation: "despite 表示尽管，attracted thousands 吸引了数千人。" },
  { id: "q13", skill: "词汇", level: "B2", question: "“Reluctant” is closest in meaning to:", options: ["eager", "unwilling", "confident", "careless"], answer: 1, explanation: "reluctant 是不情愿的，近义 unwilling。" },
  { id: "q14", skill: "语法", level: "C1", question: "___ the report twice, she finally understood the main argument.", options: ["Read", "Having read", "To reading", "Reads"], answer: 1, explanation: "动作先于主句发生，用现在分词完成式 Having read。" },
  { id: "q15", skill: "阅读", level: "C1", question: "“The author's argument rests on the assumption that readers value brevity over depth.” 作者的论点建立在什么假设上？", options: ["读者更看重深度", "读者更看重简洁", "读者不喜欢阅读", "简洁与深度同样重要"], answer: 1, explanation: "value brevity over depth，重视简洁胜过深度。" },
];

export const TOPICS = ["旅行出行", "职场沟通", "日常社交", "美食餐厅", "科技产品", "健康生活", "学习成长", "影视娱乐"];
export const GOALS = ["日常交流", "出国旅行", "职场提升", "考试备考", "兴趣爱好"];
