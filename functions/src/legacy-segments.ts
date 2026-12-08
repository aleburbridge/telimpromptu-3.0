import { PromptObject, Segment } from "./types";
import { legacyAwardsShowSegments } from "./legacy-awards-show";

const segmentTags = {
  introduction: "introduction",
  segment: "segment",
  closing: "closing",
};

// {!prompt} in dialogue inserts a player's answer. In a prompt description it
// also makes the prompt wait for that answer, so use it for deliberate setups.
// {@role} and {#variable} insert names and room details. Use ___ for the blank
// the player is filling in, and show only as much of the line as they need.

const anchorExclamation = {
  id: 'host-exclamation',
  description: 'Give us a short exclamation of surprise, like “Holy moly”. Leave off the exclamation mark.',
};

type SegmentDraft = Segment & {
  additionalDialogue: [afterTurn: number, speaker: string, content: string][];
};

const hostOpinionOpening: Segment = {
  tag: segmentTags.introduction,
  id: 'intro-host-opinion',
  name: 'The Host’s Personal Opinion',
  topic: 'any',
  lines: [
    { speaker: 'Host', content: `I'm {@host} {@host-lastname}, and you're watching Telimpromptu News.` },
    { speaker: 'Cohost', content: `I'm {@cohost} {@cohost-lastname}. Our top story tonight: {#headline}.` },
    { speaker: 'Host', content: 'And if I can drop the unbiased newsreporter decorum for a moment and give my personal opinion' },
    { speaker: 'Host', content: '{!host-opinion}' },
    { speaker: 'Cohost', content: 'And now back to the part of the news we can verify.' },
  ],
  prompts: [
    { id: 'host-opinion', description: 'Give the host a funny personal opinion about “{#headline}”. Write one sentence in the first person.' },
  ],
};

// The original turns and IDs are kept for rooms created before the longer scripts.
const drafts: SegmentDraft[] = [
  {
    tag: segmentTags.introduction,
    id: 'intro-2',
    name: 'Top Story and Two Updates',
    topic: 'any',
    lines: [
      { speaker: 'Host', content: `Good evening. I'm {@host} {@host-lastname}, and this is Telimpromptu News.` },
      { speaker: 'Cohost', content: `I'm {@cohost} {@cohost-lastname}. Our top story tonight: {#headline}.` },
      { speaker: 'Host', content: `We've confirmed one detail so far. {!story-info-1}` },
      { speaker: 'Cohost', content: `And we've just learned one more thing. {!story-info-2}` },
    ],
    additionalDialogue: [
      [1, 'Host', `Our reporters have been on this since the first call came in.`],
      [3, 'Host', `Here's what we know now.`],
    ],
    prompts: [
      { id: 'story-info-1', description: `Give the anchors one new detail about “{#headline}”. Write one sentence they can read as a straight news update.` },
      { id: 'story-info-2', description: `For “{#headline}”, the first update is “{!story-info-1}” Write one sentence that adds an unexpected second detail.` },
    ],
  },
  {
    tag: segmentTags.introduction,
    id: 'intro-3',
    name: 'The Hot Mic',
    topic: 'any',
    lines: [
      { speaker: 'Host', content: `You're watching Telimpromptu News. I'm {@host} {@host-lastname}.` },
      { speaker: 'Cohost', content: `And I'm {@cohost} {@cohost-lastname}. {!outburst-1}` },
      { speaker: 'Host', content: `Right. Let's get to our top story: {#headline}. {!story-info-1}` },
      { speaker: 'Cohost', content: `There's one detail we should add. {!story-info-2}` },
    ],
    additionalDialogue: [
      [1, 'Host', `You said that into the microphone this time.`],
      [3, 'Host', `Let's hear from the people involved.`],
    ],
    prompts: [
      { id: 'outburst-1', description: `Write one short thing someone could blurt out before their filter kicks in. Give them the whole line, with punctuation.` },
      { id: 'story-info-1', description: `The anchors just read “{#headline}”. Give them one sentence that tells the audience something new about it.` },
      { id: 'story-info-2', description: `The headline is “{#headline}” and the first update is “{!story-info-1}” Add one sentence that makes the situation stranger.` },
    ],
  },
  {
    tag: segmentTags.introduction,
    id: 'intro-4',
    name: 'The Anchor’s Catchphrase',
    topic: 'any',
    lines: [
      { speaker: 'Host', content: `{!catchphrase}! I'm {@host} {@host-lastname}. This is Telimpromptu News.` },
      { speaker: 'Cohost', content: `And I'm {@cohost} {@cohost-lastname}. Our top story: {#headline}.` },
      { speaker: 'Host', content: `Our crew has been looking into it. {!story-info-1}` },
      { speaker: 'Cohost', content: `We've also been able to confirm one other detail. {!story-info-2}` },
      { speaker: 'Host', content: `{!catchphrase}! Let's get into it.` },
    ],
    additionalDialogue: [
      [1, 'Host', `When that came across our desk, we sent the nearest available camera crew.`],
      [3, 'Cohost', `They're ready to go live with us.`],
    ],
    prompts: [
      { id: 'catchphrase', description: `Invent a short catchphrase someone could say with way too much confidence. Leave off the exclamation mark.` },
      { id: 'story-info-1', description: `What has the news crew found out about “{#headline}”? Write one sentence reporting a specific detail.` },
      { id: 'story-info-2', description: `The crew is reporting on “{#headline}”. They've already said “{!story-info-1}” Write one sentence with a follow-up detail worth putting on air.` },
    ],
  },

  // ----------------- ANY -------------------------
  {
    tag: segmentTags.segment,
    id: 'crime-mother',
    name: 'Mom Calls the News Desk',
    topic: 'any',
    lines: [
      { speaker: 'Cohost', content: `We've opened the phone lines. If you've got thoughts on tonight's story, we want to hear them.` },
      { speaker: 'Host', content: `We've got our first caller. You're live. Where are you calling from?` },
      { speaker: 'mother', content: `Hi, sweetie. It's {#mother-of}'s mom. I'm calling from {!mother-location}.` },
      { speaker: 'Cohost', content: `Well, hello! What do you make of the story tonight?` },
      { speaker: 'mother', content: `{!mother-reaction}` },
      { speaker: 'Host', content: `Thanks for calling in.` },
      { speaker: 'mother', content: `Oh, before you go. {#mother-of}? {!mothers-plea-to-child}` },
      { speaker: 'Cohost', content: `I think they heard you. So did everyone else. Good night, ma'am.` },
      { speaker: 'mother', content: `{!mother-goodbye}` },
    ],
    additionalDialogue: [
      [0, 'Host', `Our producer screened one call. That's the call we're taking.`],
      [2, 'mother-child', `You're live. Everyone can hear you.`],
      [4, 'Cohost', `We asked for a viewer's perspective. This is certainly the most personal one we've had.`],
      [8, 'Host', `I think she hung up.`],
    ],
    prompts: [
      { id: 'mother-location', description: `Name an oddly specific place someone could be calling from. It should fit “I'm calling from ___.”` },
      { id: 'mother-reaction', description: `{#mother-of}'s mom just called the news. Write her reaction to “{#headline}” in one or two sentences, in her voice.` },
      { id: 'mothers-plea-to-child', description: `Write a short, embarrassingly specific reminder a parent would give {#mother-of}. Start with the reminder itself, like “Don't forget your sweater.”` },
      { id: 'mother-goodbye', description: `Write the last thing {#mother-of}'s mom says before hanging up on the anchors. Give her one short line.` },
    ],
  },
  {
    tag: segmentTags.segment,
    id: 'guestexpert-1',
    name: 'Expert Q&A and Demonstration',
    topic: 'any',
    lines: [
      { speaker: 'Host', content: `Joining us is {@guestexpert} {@guestexpert-lastname}, who holds a {!expert-credentials}. Let's get right to it. {!expert-question-1}?` },
      { speaker: 'guestexpert', content: `{!expert-initial-answer-1}, {@host}. {!expert-full-answer-1}` },
      { speaker: 'Cohost', content: `I want to try a follow-up. {!expert-question-2}?` },
      { speaker: 'guestexpert', content: `{!expert-initial-answer-2}, {@cohost}. It's easier if I show you. {!guestexpert-detail}\n[Demonstrate.]` },
      { speaker: 'Cohost', content: `All right. One more. {!expert-question-3}?` },
      { speaker: 'guestexpert', content: `I can't answer that. When I earned my {!expert-credentials}, I took an oath.\n[Place a hand on your heart.]\n{!expert-oath}` },
      { speaker: 'Host', content: `That's as far as we're getting tonight. {@guestexpert}, thanks for coming in.` },
    ],
    additionalDialogue: [
      [1, 'Host', `For anyone just tuning in, that answer comes from someone with a framed certificate and everything.`],
      [3, 'Cohost', `If you're following along at home, give yourself a little room. I didn't realize that was part of the demonstration.`],
    ],
    prompts: [
      { id: 'expert-credentials', description: `Invent a qualification that fits “holds a ___”, like “doctorate in snack acoustics”. Leave off “a” and the final punctuation.` },
      { id: 'expert-oath', description: `Someone with a {!expert-credentials} has to swear a solemn oath. Write one short sentence they could recite, starting with “I swear” or “I promise”.` },
      {
        groupId: 'expert_initialanswers',
        subPrompts: [
          { id: 'expert-initial-answer-1', description: `Give a short reply to a mystery question, like “Absolutely” or “Only on Tuesdays”. Leave off the punctuation.` },
          { id: 'expert-initial-answer-2', description: `Give a short reply to a different mystery question. Try a different tone, like “Against my better judgment”. Leave off the punctuation.` },
        ],
      },
      {
        groupId: 'expert_questions',
        subPrompts: [
          { id: 'expert-question-1', description: `For a news interview about “{#headline}”, write a question that makes “{!expert-initial-answer-1}” a funny answer. The script adds the question mark.` },
          { id: 'expert-question-2', description: `Write a question about “{#headline}” that a guest could answer with “{!expert-initial-answer-2}” and follow up with a demonstration. The script adds the question mark.` },
          { id: 'expert-question-3', description: `Write a nosy question for {@guestexpert}, who holds a {!expert-credentials}. Make it the sort of thing an expert might refuse to discuss. The script adds the question mark.` },
        ],
      },
      {
        groupId: 'expert_full_answers',
        subPrompts: [
          { id: 'expert-full-answer-1', description: `The question is “{!expert-question-1}?” and the expert begins “{!expert-initial-answer-1}, {@host}.” Add one sentence explaining that answer in the expert's voice.` },
          { id: 'guestexpert-detail', description: `The question is “{!expert-question-2}?” and the expert replies “{!expert-initial-answer-2}, {@cohost}. It's easier if I show you.” Write one line explaining what they'll demonstrate. Pick something they can safely mime on the spot.` },
        ],
      },
    ],
  },
  {
    tag: segmentTags.segment,
    id: 'guestexpert-2',
    name: 'The Expert with Fake Credentials',
    topic: 'any',
    lines: [
      { speaker: 'Cohost', content: `With us now is {@guestexpert} {@guestexpert-lastname}, who holds a {!expert-credentials}. What's your take on tonight's story?` },
      { speaker: 'guestexpert', content: `Well, {!phony-expert-answer1}.` },
      { speaker: 'Cohost', content: `[Listen to your earpiece.] Give me a second. Our producer is telling me that {!cohost-contradiction1}. How do you explain that?` },
      { speaker: 'guestexpert', content: `Well, with respect to your producer, how many people in that control room hold a {!expert-credentials}?` },
      { speaker: 'Cohost', content: `[Listen again.] Interesting you should ask. We just found out that {!cohost-contradiction2}. {@guestexpert}, why did you really want to come on the show?` },
      { speaker: 'guestexpert', content: `{!guestexpert-plea}` },
      { speaker: 'Cohost', content: `We're going to leave it there.` },
    ],
    additionalDialogue: [
      [1, 'Cohost', `That's a big claim. While our producer checks it, could you hold that certificate up to the camera for us?`],
      [3, 'guestexpert', `Mine is right here. I brought a frame in case you needed a close-up.`],
      [5, 'Cohost', `Well, you did get your answer on television.`],
    ],
    prompts: [
      { id: 'expert-credentials', description: `Invent a qualification that fits “holds a ___”, like “doctorate in snack acoustics”. Leave off “a” and the final punctuation.` },
      { id: 'phony-expert-answer1', description: `A guest with a {!expert-credentials} is weighing in on “{#headline}”. Give them a shaky claim delivered with total confidence.\n\nFinish “Well, ___.”` },
      { id: 'cohost-contradiction1', description: `The expert claims “{!phony-expert-answer1}”. Give the producer a specific fact that undercuts that claim.\n\nFinish “Our producer is telling me that ___.”` },
      { id: 'cohost-contradiction2', description: `The guest claims to hold a {!expert-credentials}. Give the producer one detail that exposes the fake credential.\n\nFinish “We just found out that ___.”` },
      { id: 'guestexpert-plea', description: `Someone asks, “Why did you really want to come on the show?” Write one desperate, honest sentence in response.` },
    ],
  },
  {
    tag: segmentTags.segment,
    id: 'fieldreporter-1',
    name: 'Live at the Scene',
    topic: 'any',
    lines: [
      { speaker: 'Host', content: `Let's go to {@fieldreporter} {@fieldreporter-lastname} at the scene. What are you seeing out there?` },
      { speaker: 'fieldreporter', content: `{!fieldreporter-fieldreport1}` },
      { speaker: 'Host', content: `Has anyone there talked to you about what happened?` },
      { speaker: 'fieldreporter', content: `I spoke to someone who saw the whole thing. In their words: “{!fieldreporter-quote}”` },
      { speaker: 'Cohost', content: `{!host-exclamation}!` },
      { speaker: 'Host', content: `I was about to say the same thing.` },
      { speaker: 'Cohost', content: `Before we let you go, anything the folks watching at home should know?` },
      { speaker: 'fieldreporter', content: `{!fieldreporter-familyanswer}` },
      { speaker: 'Host', content: `That's {@fieldreporter} {@fieldreporter-lastname}, reporting live.` },
    ],
    additionalDialogue: [
      [0, 'Cohost', `We've got a camera there. If it pans away, our operator is trying a better angle.`],
      [3, 'fieldreporter', `I asked if I could use their full name. They asked whether anyone could recognize their voice.`],
    ],
    prompts: [
      { id: 'fieldreporter-fieldreport1', description: `{@fieldreporter} is live at the scene of “{#headline}”. In one or two sentences, describe something specific they can see right now.` },
      { id: 'fieldreporter-quote', description: `Here's what the reporter can see at the scene of “{#headline}”: “{!fieldreporter-fieldreport1}” Write one line from a witness that adds something the camera couldn't show. The script supplies quotation marks.` },
      anchorExclamation,
      { id: 'fieldreporter-familyanswer', description: `What would a live reporter covering “{#headline}” tell viewers at home to do? Write one sentence addressing the viewers directly.` },
    ],
  },

  // ----------------- CRIME -------------------------
  {
    tag: segmentTags.segment,
    id: 'crime-1',
    name: 'Eyewitness in a Silly Voice',
    topic: 'crime',
    lines: [
      { speaker: 'Host', content: `We've reached someone who was there when it happened. {@witness}, take us back to the moment you realized something was off.` },
      { speaker: 'Witness', content: `[Use a {!witness-voice} voice.]\n{!witness-account1}\n{!witness-account2}` },
      { speaker: 'Cohost', content: `We'll let that speak for itself.` },
    ],
    additionalDialogue: [
      [0, 'Cohost', `Take your time. The viewers are hearing this account for the first time.`],
      [1, 'Host', `Thank you for calling.`],
    ],
    prompts: [
      { id: 'witness-voice', description: `Give someone a silly voice they can do on the spot, like “sleepy robot” or “whispering pirate”. Enter just the description.` },
      { id: 'witness-account1', description: `You saw “{#headline}” happen. Start the witness's story with the first thing they noticed was off. Write one sentence in the first person.` },
      { id: 'witness-account2', description: `The witness opens with “{!witness-account1}” Write one or two sentences in their voice about what happened next. End on the detail that would stick with them.` },
    ],
  },
  {
    tag: segmentTags.segment,
    id: 'crime-2',
    name: 'The Detective’s Strange Clue',
    topic: 'crime',
    lines: [
      { speaker: 'Host', content: `Detective {@detective} {@detective-lastname} is at the scene. Detective, what did your team find?` },
      { speaker: 'Detective', content: `A little more than we bargained for. We discovered that {!detective-info1}.` },
      { speaker: 'Host', content: `Did you see that coming?` },
      { speaker: 'Detective', content: `I've been doing this a long time and I've never seen {!detective-info2}.` },
      { speaker: 'Host', content: `Do you have anything that points to a motive?` },
      { speaker: 'Detective', content: `We found a note at the scene. It reads: “{!detective-note}”` },
      { speaker: 'Host', content: `We'll let you get back to the investigation, Detective.` },
    ],
    additionalDialogue: [
      [1, 'Cohost', `We should say that the detective is still at the scene. If you hear rustling, that's the team bagging evidence.`],
      [5, 'Cohost', `We have a copy in the studio. Someone here has already underlined that bit twice.`],
    ],
    prompts: [
      { id: 'detective-info1', description: `What unexpected fact did the detective uncover while investigating “{#headline}”? Finish “We discovered that ___.”` },
      { id: 'detective-info2', description: `Name a sight so strange even a veteran detective would remember it.\n\nFinish “I've never seen ___.”` },
      { id: 'detective-note', description: `The team investigating “{#headline}” found out that “{!detective-info1}”. Write a short note found at the scene that gives an odd clue about why it happened. The script supplies quotation marks.` },
    ],
  },
  {
    tag: segmentTags.segment,
    id: 'crime-3',
    name: 'The Criminologist’s Theory',
    topic: 'crime',
    lines: [
      { speaker: 'Host', content: `Criminologist {@criminologist} has been looking at the case. What's your first read on it?` },
      { speaker: 'Criminologist', content: `From what I've seen, it looks like {!criminologist-analysis1}.` },
      { speaker: 'Cohost', content: `What are you basing that on?` },
      { speaker: 'Criminologist', content: `The detail I keep coming back to is that {!criminologist-analysis2}.` },
      { speaker: 'Host', content: `So why would someone do this?` },
      { speaker: 'Criminologist', content: `My working theory is that {!criminologist-theory}.` },
      { speaker: 'Cohost', content: `We'll see if the investigation gets there, too.` },
    ],
    additionalDialogue: [
      [1, 'Host', `We've put the timeline up on screen. Tell us which part you think the investigators will want to go over again.`],
      [3, 'Cohost', `That's a detail I would have walked past.`],
    ],
    prompts: [
      { id: 'criminologist-analysis1', description: `Give a criminologist's first deduction about “{#headline}”.\n\nFinish “From what I've seen, it looks like ___.”` },
      { id: 'criminologist-analysis2', description: `The criminologist thinks “{!criminologist-analysis1}”. Invent a small, weird piece of evidence they take as proof.\n\nFinish “The detail I keep coming back to is that ___.”` },
      { id: 'criminologist-theory', description: `The clue is “{!criminologist-analysis2}”. Turn it into a theory about why someone would do what's described in “{#headline}”.\n\nFinish “My working theory is that ___.”` },
    ],
  },
  {
    tag: segmentTags.segment,
    id: 'crime-4',
    name: 'On-Air Confession',
    topic: 'crime',
    lines: [
      { speaker: 'Host', content: `{@criminal} has agreed to come on the air and take responsibility. So, {@criminal}, how did this get started?` },
      { speaker: 'Criminal', content: `It all started when {!criminal-reason}.` },
      { speaker: 'Cohost', content: `Is there anything you'd like to say to the people watching?` },
      { speaker: 'Criminal', content: `To everyone watching, I want to say: “{!criminal-message}”` },
      { speaker: 'Host', content: `If you could go back, would you do anything differently?` },
      { speaker: 'Criminal', content: `Honestly, {!criminal-regret}.` },
      { speaker: 'Cohost', content: `And on the advice of absolutely no one, that was {@criminal}.` },
    ],
    additionalDialogue: [
      [1, 'Host', `For the record, you called us. Our producer asked if you wanted a minute to think it over, and you said you'd had plenty of time.`],
      [3, 'Cohost', `You've certainly got their full attention now.`],
    ],
    prompts: [
      { id: 'criminal-reason', description: `The person behind “{#headline}” is telling their side of the story. Give them an oddly specific turning point.\n\nFinish “It all started when ___.”` },
      { id: 'criminal-message', description: `Write one line from the person behind “{#headline}” to the viewers. They finally have the mic and can use it to apologize, brag, or ask for something. The script supplies quotation marks.` },
      { id: 'criminal-regret', description: `The story began when “{!criminal-reason}”. The anchor asks, “If you could go back, would you do anything differently?” Answer in the first person.\n\nFinish “Honestly, ___.”` },
    ],
  },

  // ----------------- POLITICS -------------------------
  {
    tag: segmentTags.segment,
    id: 'campaignstrategist-1',
    name: 'A New National Security Plan',
    topic: 'politics',
    lines: [
      { speaker: 'Host', content: `We're live at the convention with campaign strategist {@campaignstrategist}. What's the big announcement?` },
      { speaker: 'campaignstrategist', content: `We've got a new plan to improve national security. We're starting with {!national-security-plan}.` },
      { speaker: 'Cohost', content: `{!host-exclamation}! And what's the campaign calling this?` },
      { speaker: 'campaignstrategist', content: `We're calling it “{!security-initiative-name}”.` },
      { speaker: 'Cohost', content: `Okay. How does that make us safer?` },
      { speaker: 'campaignstrategist', content: `{!security-initative-explanation}` },
      { speaker: 'Host', content: `We'll put the name up on screen so you can look that up for yourself.` },
    ],
    additionalDialogue: [
      [1, 'Host', `The delegates are still deciding whether to applaud. There's a slide coming up behind you that might help.`],
      [3, 'campaignstrategist', `We practiced saying it in unison on the campaign bus this morning.`],
    ],
    prompts: [
      { id: 'national-security-plan', description: `Invent a ridiculous national security measure for the campaign to announce.\n\nFinish “We're starting with ___.” Use an action ending in -ing, like “training squirrels”.` },
      { id: 'security-initiative-name', description: `The campaign's security plan starts with “{!national-security-plan}”. Give the plan a short name that would look good on a podium. The script supplies quotation marks.` },
      anchorExclamation,
      { id: 'security-initative-explanation', description: `The campaign's strategy is “{!national-security-plan}”. The anchor asks, “How does that make us safer?” Write one sentence of confidently flimsy logic in the strategist's voice.` },
    ],
  },
  {
    tag: segmentTags.segment,
    id: 'politician-1',
    name: 'A Campaign Promise',
    topic: 'politics',
    lines: [
      { speaker: 'Host', content: `{@politician} joins us from the campaign trail. What's your response to tonight's story?` },
      { speaker: 'Politician', content: `I'm glad you asked. We've just announced a plan to {!politician-plan}.` },
      { speaker: 'Cohost', content: `What's the first step?` },
      { speaker: 'Politician', content: `It starts with {!implementation-strategy}.` },
      { speaker: 'Cohost', content: `And what are voters telling you?` },
      { speaker: 'Politician', content: `According to our own polling, {!voter-response}.` },
      { speaker: 'Host', content: `The campaign was kind enough to do its own polling. Thank you, {@politician}.` },
    ],
    additionalDialogue: [
      [1, 'Host', `Our camera caught your campaign team handing out copies of the proposal. Some people are already on the last page.`],
      [3, 'Politician', `Page two has a bigger picture of the plan.`],
    ],
    prompts: [
      { id: 'politician-plan', description: `What does the politician promise to do in response to “{#headline}”? Finish “We've just announced a plan to ___.” Start with a verb.` },
      { id: 'implementation-strategy', description: `The politician wants to “{!politician-plan}”. Give the campaign an unusually specific first step.\n\nFinish “It starts with ___.” Use a noun or an action ending in -ing.` },
      { id: 'voter-response', description: `The campaign wants to “{!politician-plan}”. Invent one poll result that the campaign could brag about.\n\nFinish “According to our own polling, ___.”` },
    ],
  },
  {
    tag: segmentTags.segment,
    id: 'politicalcorrespondent-1',
    name: 'Live from a Divided Crowd',
    topic: 'politics',
    lines: [
      { speaker: 'Host', content: `Let's go live to {@politicalcorrespondent}. What's happening where you are?` },
      { speaker: 'politicalcorrespondent', content: `Well, {@host}, we're right in the middle of {!political-event}.` },
      { speaker: 'Host', content: `What's the mood there?` },
      { speaker: 'politicalcorrespondent', content: `It depends which side of the street you're on. Over here, people are saying {!public-reaction1}. Across the street, they're saying {!public-reaction2}.` },
      { speaker: 'Host', content: `Does anyone agree on what's going to happen next?` },
      { speaker: 'politicalcorrespondent', content: `The closest thing we have to a consensus is that {!expert-prediction}.` },
      { speaker: 'Host', content: `We'll check back in when somebody crosses the street.` },
    ],
    additionalDialogue: [
      [1, 'Cohost', `We can see people gathering on both sides of the street. The ones nearest your microphone seem especially keen to speak.`],
      [3, 'politicalcorrespondent', `I tried holding the microphone in the middle, but both sides thought I'd chosen the other.`],
    ],
    prompts: [
      { id: 'political-event', description: `Invent a political event happening because of “{#headline}”.\n\nFinish “We're right in the middle of ___.” Give it a name or a short description, like “a city council sing-off”.` },
      {
        groupId: 'political-reactions',
        subPrompts: [
          { id: 'public-reaction1', description: `A crowd is reacting to “{!political-event}”. Give one side an opinion they feel very strongly about.\n\nFinish “Over here, people are saying ___.”` },
          { id: 'public-reaction2', description: `At “{!political-event}”, one side says “{!public-reaction1}”. Make the other side disagree for a funny reason.\n\nFinish “Across the street, they're saying ___.”` },
        ],
      },
      { id: 'expert-prediction', description: `What do experts say will be the next development at “{!political-event}”? Finish “The closest thing we have to a consensus is that ___.”` },
    ],
  },
  {
    tag: segmentTags.segment,
    id: 'guestexpert-politics-1',
    name: 'An Expert’s Election Forecast',
    topic: 'politics',
    lines: [
      { speaker: 'Host', content: `We've asked {@guestexpert} to make sense of all this. What's everyone missing here?` },
      { speaker: 'guestexpert', content: `The way I see it, {!expert-opinion1}.` },
      { speaker: 'Host', content: `And what are you basing that on?` },
      { speaker: 'guestexpert', content: `Well, the data shows that {!expert-opinion2}.` },
      { speaker: 'Cohost', content: `And if you're running for office, what does that mean for you?` },
      { speaker: 'guestexpert', content: `I'd say it's likely that {!election-impact}.` },
      { speaker: 'Host', content: `We'll find out on election night.` },
    ],
    additionalDialogue: [
      [1, 'Cohost', `Our graphics team has pulled up the chart you sent. Could you point out the bit you want viewers to look at?`],
      [3, 'guestexpert', `The blue label is printed sideways.`],
    ],
    prompts: [
      { id: 'expert-opinion1', description: `Give a political expert's unexpected take on “{#headline}”.\n\nFinish “The way I see it, ___.”` },
      { id: 'expert-opinion2', description: `The expert's take is “{!expert-opinion1}”. Invent a statistic or finding they could cite as proof.\n\nFinish “Well, the data shows that ___.”` },
      { id: 'election-impact', description: `An expert's take on “{#headline}” is “{!expert-opinion1}”. What unlikely thing do they think will happen in the next election as a result? Finish “I'd say it's likely that ___.”` },
    ],
  },

  // ----------------- SPORTS -------------------------
  {
    tag: segmentTags.segment,
    id: 'analyst-1',
    name: 'The Team’s New Mascot',
    topic: 'sports',
    lines: [
      { speaker: 'Host', content: `{@analyst} is at the game for us. I hear the coach brought somebody new out onto the field?` },
      { speaker: 'Analyst', content: `That's right. The team has a new mascot. Meet {!mascot}.` },
      { speaker: 'Host', content: `{!host-exclamation}! How's that going over with the crowd?` },
      { speaker: 'Analyst', content: `I think they're sold. The fans have started {!fan-mascot-action}.` },
      { speaker: 'Cohost', content: `Sounds like the mascot has a fan club already.` },
    ],
    additionalDialogue: [
      [1, 'Cohost', `I can see the mascot heading for the student section. Is security following along for the mascot's sake or the students'?`],
      [3, 'Analyst', `They're starting a new chant already.`],
    ],
    prompts: [
      { id: 'mascot', description: `Invent a mascot for the team in “{#headline}”. Give it a name or a short description that fits “Meet ___.”` },
      { id: 'fan-mascot-action', description: `The new mascot is “{!mascot}”. Give the fans a very specific way of showing their support.\n\nFinish “The fans have started ___.” Use an action ending in -ing.` },
      anchorExclamation,
    ],
  },
  {
    tag: segmentTags.segment,
    id: 'coach-1',
    name: 'Coach Demonstrates a New Cheer',
    topic: 'sports',
    lines: [
      { speaker: 'Host', content: `Coach {@coach}, I hear you're trying something new to get the fans involved.` },
      { speaker: 'Coach', content: `Yes. It's a cheer. I call it “{!new-cheer-name}”.` },
      { speaker: 'Host', content: `What do people have to do?` },
      { speaker: 'Coach', content: `{!cheer-description}` },
      { speaker: 'Cohost', content: `Could you show us the short version?` },
      { speaker: 'Coach', content: `[Demonstrate the cheer.]` },
      { speaker: 'Host', content: `{!host-exclamation}! Hang on, I think I've got it.\n[Try the cheer.]` },
      { speaker: 'Cohost', content: `Thanks, Coach. We'll practice during the break.` },
    ],
    additionalDialogue: [
      [3, 'Coach', `We tried teaching the front row first, but they taught the back row a different version. Now they compete to see who's louder.`],
      [6, 'Cohost', `Here, I'll count you in.`],
    ],
    prompts: [
      { id: 'new-cheer-name', description: `Name a made-up stadium cheer. A few words will do. The script supplies quotation marks.` },
      { id: 'cheer-description', description: `The coach calls this cheer “{!new-cheer-name}”. Write one or two sentences in the coach's voice explaining what fans should chant or mime. Give the performers something they can do on the spot.` },
      anchorExclamation,
    ],
  },
  {
    tag: segmentTags.segment,
    id: 'player-1',
    name: 'A Player’s Nickname and Warm-Up',
    topic: 'sports',
    lines: [
      { speaker: 'Host', content: `We're here with {@player}, better known as {!player-nickname-1}. Mind if I call you that?` },
      { speaker: 'Player', content: `{!player-one-liner}! How'd you hear that name?` },
      { speaker: 'Cohost', content: `Word gets around. Apparently they call you {!player-nickname-1} because {!player-nickname-origin}.` },
      { speaker: 'Host', content: `{!cool-phrase}! So how did you get ready for the game?` },
      { speaker: 'Player', content: `First I {!preparation-1}.` },
      { speaker: 'Cohost', content: `Was that the whole routine?` },
      { speaker: 'Player', content: `That was the warm-up. I followed it up by {!preparation-2}.` },
      { speaker: 'Cohost', content: `Well, good luck doing all of that again next week.` },
      { speaker: 'Player', content: `{!player-one-liner}!` },
    ],
    additionalDialogue: [
      [2, 'Player', `My teammates put it on a spare jersey. I didn't realize they'd put a microphone in the locker room too.`],
      [6, 'Host', `Our producer wrote that down to ask if your teammates will admit trying it.`],
    ],
    prompts: [
      {
        groupId: 'nickname',
        subPrompts: [
          { id: 'player-nickname-1', description: `Give tonight's player, {@player}, a nickname fans could chant. Enter just the nickname.` },
          { id: 'player-nickname-origin', description: `Make up a surprising story behind the nickname “{!player-nickname-1}”. It should fit “Apparently they call you {!player-nickname-1} because ___.”` },
        ],
      },
      { id: 'player-one-liner', description: `Invent a short catchphrase an overconfident athlete could drop into any conversation. Leave off the exclamation mark.` },
      { id: 'cool-phrase', description: `Write a few words someone might say to sound cool on live TV. Leave off the exclamation mark.` },
      { id: 'preparation-1', description: `What's the first odd thing the athlete did to get ready for the game? Finish “First I ___.” Use the past tense, like “alphabetized my socks”.` },
      { id: 'preparation-2', description: `The athlete says “First I {!preparation-1}.” Give them a second step that takes this routine much too far.\n\nFinish “I followed it up by ___.” Use an action ending in -ing.` },
    ],
  },
  {
    tag: segmentTags.segment,
    id: 'fan-1',
    name: 'A Fan’s Favorite Plays',
    topic: 'sports',
    lines: [
      { speaker: 'Host', content: `We've got {@fan} with us from the stands. How are you liking the game?` },
      { speaker: 'Fan', content: `{!reaction}` },
      { speaker: 'Cohost', content: `What was your favorite moment?` },
      { speaker: 'Fan', content: `Hands down, it was when {!memorable-event-1}.` },
      { speaker: 'Cohost', content: `Oh, mine was {!memorable-event-2}. I've been waiting for this game for over {!time-amount}.` },
      { speaker: 'Fan', content: `Really? Name three players.` },
      { speaker: 'Cohost', content: `Easy. {!fake-name-1}, {!fake-name-2}, and, obviously, {!fake-name-3}.` },
      { speaker: 'Fan', content: `Wait. You know about {!fake-name-3}?` },
      { speaker: 'Cohost', content: `I was just about to ask you the same thing.` },
      { speaker: 'Host', content: `I'm going to give you two a minute.` },
    ],
    additionalDialogue: [
      [1, 'Fan', `Sorry if I'm shouting. The person in the seat next to me has been doing their own commentary for the entire game.`],
      [7, 'Host', `Our producer is looking up the roster. You two can settle this without us.`],
    ],
    prompts: [
      { id: 'reaction', description: `You're a fan at the game in “{#headline}”. The anchor asks, “How are you liking the game?” Answer in one sentence as someone with very strong feelings.` },
      { id: 'memorable-event-1', description: `Give the fan a moment from the game in “{#headline}” they'll be telling people about tomorrow.\n\nFinish “Hands down, it was when ___.”` },
      { id: 'memorable-event-2', description: `The fan's favorite moment was when “{!memorable-event-1}”. Give the cohost a different highlight they could be weirdly excited about.\n\nFinish “Oh, mine was ___.” Try starting with “when”.` },
      { id: 'time-amount', description: `Give any length of time, including the unit. For example, “six minutes” or “a decade”.` },
      { id: 'fake-name-1', description: `Make up a name that sounds almost like a real athlete's. Give us just the name.` },
      { id: 'fake-name-2', description: `Make up another athlete's name. The first one is “{!fake-name-1}”. Give us just the new name.` },
      { id: 'fake-name-3', description: `Make up one more athlete's name. It comes after “{!fake-name-1}” and “{!fake-name-2}”. Make this one especially memorable. Give us just the name.` },
    ],
  },

  // ----------------- CLOSINGS -------------------------
  {
    tag: segmentTags.closing,
    id: 'closing-1',
    name: 'A Final Thought and Statistic',
    topic: 'any',
    lines: [
      { speaker: 'Host', content: `Before we go, one last thought on tonight's story. {!host-story-description}` },
      { speaker: 'Cohost', content: `I guess we should've seen it coming. After all, {!cohost-statistic}.` },
      { speaker: 'Host', content: `On that note, good night from Telimpromptu News.` },
    ],
    additionalDialogue: [
      [0, 'Cohost', `We've heard both sides tonight.`],
      [1, 'Cohost', `Thanks for watching. We'll see you tomorrow.`],
      [2, 'Host', `Take care.`],
    ],
    prompts: [
      { id: 'host-story-description', description: `You're the anchor wrapping up “{#headline}”. Give your one-sentence verdict on the story, with all the gravity of a nightly news sign-off.` },
      { id: 'cohost-statistic', description: `The host wraps up with “{!host-story-description}” Give the cohost a fake statistic that makes that sound like an overreaction.\n\nFinish “After all, ___.”` },
    ],
  },
  {
    tag: segmentTags.closing,
    id: 'closing-2',
    name: 'Sign-Off with a Song Lyric',
    topic: 'any',
    lines: [
      { speaker: 'Host', content: `We've got time for one last word, {@cohost}.` },
      { speaker: 'Cohost', content: `To quote {!musical-artist}, “{!cohost-lyric}”` },
      { speaker: 'Host', content: `We'll leave you with that. Good night from Telimpromptu News.` },
    ],
    additionalDialogue: [
      [0, 'Host', `That's our show tonight.`],
      [1, 'Cohost', `Thanks for spending your evening with us.`],
    ],
    prompts: [
      {
        groupId: 'musical-reference',
        subPrompts: [
          { id: 'cohost-lyric', description: `Invent a lyric or a saying that sums up “{#headline}”. Give the cohost one short line. The script supplies quotation marks.` },
          { id: 'musical-artist', description: `The cohost is about to quote “{!cohost-lyric}”. Who's the funniest person or band they could credit for that line? Give the name only.` },
        ],
      },
    ],
  },
  {
    tag: segmentTags.closing,
    id: 'closing-mother',
    name: 'Mom Gets the Last Word',
    topic: 'any',
    lines: [
      { speaker: 'Host', content: `We've saved the last word for {#mother-of}'s mom. You're on the air, ma'am.` },
      { speaker: 'mother', content: `{!mother-greeting}` },
      { speaker: 'Cohost', content: `We're just about out of time. What was your favorite part of the story?` },
      { speaker: 'mother', content: `Oh, definitely when {!mothers-favorite-part}.` },
      { speaker: 'Host', content: `And what's the lesson here, if you had to pick one?` },
      { speaker: 'mother', content: `{!mother-moral}` },
    ],
    additionalDialogue: [
      [1, 'mother-child', `I'm glad you called.`],
      [5, 'Cohost', `Thanks for calling, and thanks to everyone watching at home.`],
      [5, 'Host', `That's our show. Good night from Telimpromptu News.`],
    ],
    prompts: [
      { id: 'mother-greeting', description: `Write one short, overly familiar greeting a parent might give when a stranger answers the phone.` },
      { id: 'mothers-favorite-part', description: `{#mother-of}'s mom has been following “{#headline}”. Pick a moment she'd take an unusual amount of delight in.\n\nFinish “Oh, definitely when ___.”` },
      { id: 'mother-moral', description: `Mom's favorite part of “{#headline}” was when “{!mothers-favorite-part}”. Write one sentence in her voice that turns that moment into a life lesson.` },
    ],
  },

  // ----------------- BYSTANDER AND EXPERT -------------------------
  {
    tag: segmentTags.segment,
    id: 'bystander-1',
    name: 'Bystander Shares Family Wisdom',
    topic: 'any',
    lines: [
      { speaker: 'Host', content: `{@bystander} {@bystander-lastname} was there when it happened. Where were you when you noticed something was wrong?` },
      { speaker: 'bystander', content: `I was just {!bystander-activity} when suddenly {!bystander-observation}.` },
      { speaker: 'Cohost', content: `What did you do?` },
      { speaker: 'bystander', content: `I immediately {!bystander-action}.` },
      { speaker: 'Host', content: `What made you think of doing that?` },
      { speaker: 'bystander', content: `I remembered what my {!relative-type} always told me. “{!family-wisdom}”` },
      { speaker: 'Cohost', content: `Well, wherever they are, I hope they're watching.` },
      { speaker: 'bystander', content: `They are. Hi!` },
    ],
    additionalDialogue: [
      [1, 'Cohost', `Our camera only got there after this happened. You're the first person we've talked to who saw it from the start.`],
      [6, 'Host', `Would you like to say hello on camera?`],
    ],
    prompts: [
      { id: 'bystander-activity', description: `Give someone a mundane or oddly specific thing to be doing when they're interrupted.\n\nFinish “I was just ___.” Use an action ending in -ing.` },
      { id: 'bystander-observation', description: `A bystander sees “{#headline}” unfold. What's the first thing they actually see happen? Finish “when suddenly ___.”` },
      { id: 'bystander-action', description: `The bystander saw this happen: “{!bystander-observation}”. Give them a well-meant, questionable response.\n\nFinish “I immediately ___.” Use the past tense.` },
      { id: 'relative-type', description: `Name a type of family member, like “uncle” or “second cousin”. Give the relation only.` },
      { id: 'family-wisdom', description: `The bystander reacted by saying “I immediately {!bystander-action}.” Write one piece of advice from their {!relative-type} that might explain why. The script supplies quotation marks.` },
    ],
  },
  {
    tag: segmentTags.segment,
    id: 'expert-specialized',
    name: 'Specialist Offers a Safety Warning',
    topic: 'any',
    lines: [
      { speaker: 'Host', content: `Joining us is {@expert} {@expert-lastname}, who specializes in {!expert-specialty}.` },
      { speaker: 'expert', content: `Yes, I've been waiting for a case like this for {!study-duration}.` },
      { speaker: 'Cohost', content: `Then I guess you're the person to ask. What should the folks at home know?` },
      { speaker: 'expert', content: `The one thing I'd tell them is this. {!expert-advice}` },
      { speaker: 'Host', content: `Are there any early warning signs?` },
      { speaker: 'expert', content: `If you notice {!warning-sign}, immediately {!emergency-action}.` },
      { speaker: 'Cohost', content: `And what can we do to stop it happening in the first place?` },
      { speaker: 'expert', content: `I recommend {!prevention-method}. That's what I do at home.` },
      { speaker: 'Host', content: `Well, you've given us something to think about tonight.` },
    ],
    additionalDialogue: [
      [1, 'Host', `You brought a whole stack of notes. Our desk only has room for the first three pages, so I've put the rest on my lap.`],
      [5, 'expert', `I tried to put that on a fridge magnet. We had to print it across two separate fridge magnets.`],
    ],
    prompts: [
      { id: 'expert-specialty', description: `Invent a niche field of study that might come in handy for “{#headline}”.\n\nFinish “who specializes in ___.”` },
      { id: 'study-duration', description: `Give a length of time, including the unit. For example, “four hours” or “thirty years”.` },
      { id: 'expert-advice', description: `An expert in “{!expert-specialty}” is covering “{#headline}”. In one sentence, give the audience advice only this kind of expert would think to give.` },
      { id: 'warning-sign', description: `Give the expert an early warning sign that “{#headline}” might happen again.\n\nFinish “If you notice ___”. Answer with something observable, like “all the clocks running backward”.` },
      { id: 'emergency-action', description: `The warning sign is “{!warning-sign}”. Give viewers one harmless but absurd thing to do if they spot it.\n\nFinish “If you notice {!warning-sign}, immediately ___.” Start with a verb.` },
      { id: 'prevention-method', description: `What bizarre precaution would the expert suggest to keep “{#headline}” from happening again? Finish “I recommend ___.” Use an action ending in -ing.` },
    ],
  },

  // ----------------- MORE SPORTS -------------------------
  {
    tag: segmentTags.segment,
    id: 'referee-1',
    name: 'Referee Defends a Bad Call',
    topic: 'sports',
    lines: [
      { speaker: 'Host', content: `We've got referee {@referee} {@referee-lastname} with us. Have you had time to look back at those calls?` },
      { speaker: 'referee', content: `I've been doing this for {!referee-experience}. I stand by every one of them.` },
      { speaker: 'Cohost', content: `Even the one where you called a {!controversial-call}?` },
      { speaker: 'referee', content: `Especially that one. The rulebook says {!made-up-rule}.` },
      { speaker: 'Host', content: `A few fans are saying {!fan-complaint}.` },
      { speaker: 'referee', content: `Well, from where I was standing, I saw {!referee-justification}.` },
      { speaker: 'Cohost', content: `All right. Explain why you {!referee-mistake}.` },
      { speaker: 'referee', content: `That was {!referee-explanation}. I'd do it again.` },
      { speaker: 'Host', content: `That's {@referee}, who stands by every call.` },
    ],
    additionalDialogue: [
      [1, 'Host', `We've frozen the replay at the moment you reached for your whistle. The player nearest you is already making a face.`],
      [5, 'referee', `If you play it back from my angle, you'll see there's a very good reason I'm pointing over there.`],
    ],
    prompts: [
      { id: 'referee-experience', description: `Give any length of time, including the unit. For example, “two weeks” or “half a century”.` },
      { id: 'controversial-call', description: `Invent a strange penalty or infraction for a referee to call.\n\nFinish “Even the one where you called a ___?” Leave off the article and question mark.` },
      { id: 'made-up-rule', description: `The referee called a {!controversial-call}. Invent a rule that could justify that call on a technicality.\n\nFinish “The rulebook says ___.”` },
      { id: 'fan-complaint', description: `The referee called a {!controversial-call}. Give angry fans a concrete objection to that call.\n\nFinish “A few fans are saying ___.”` },
      { id: 'referee-justification', description: `The fans say “{!fan-complaint}”. Give the referee something they claim to have seen that would counter that objection.\n\nFinish “From where I was standing, I saw ___.”` },
      { id: 'referee-mistake', description: `What's one unmistakable blunder a referee made during the game? Finish “Explain why you ___.” Use the past tense.` },
      { id: 'referee-explanation', description: `The referee is asked, “Explain why you {!referee-mistake}.” Give them a ridiculous way to pass that blunder off as intentional.\n\nFinish “That was ___.”` },
    ],
  },
  {
    tag: segmentTags.segment,
    id: 'commentator-1',
    name: 'The Call from the Broadcast Booth',
    topic: 'sports',
    lines: [
      { speaker: 'Host', content: `{@commentator} {@commentator-lastname} called tonight's game. What was it like in the booth?` },
      { speaker: 'commentator', content: `In {!commentator-years} years behind the mic, I've never seen anything like {!amazing-play}.` },
      { speaker: 'Cohost', content: `Can you take us back to that moment? What did you say on air?` },
      { speaker: 'commentator', content: `I believe my exact words were “{!memorable-call-out}”` },
      { speaker: 'Host', content: `Is that the kind of thing you come up with on the spot?` },
      { speaker: 'commentator', content: `Sometimes. When a play goes right, I usually go with “{!signature-catchphrase}”` },
      { speaker: 'Cohost', content: `And when it goes wrong?` },
      { speaker: 'commentator', content: `“{!disaster-catchphrase}”` },
      { speaker: 'Host', content: `You were ready for just about anything tonight.` },
    ],
    additionalDialogue: [
      [1, 'commentator', `My booth partner took their headphones off. For a second I thought they were angry, but it turned out I'd just shouted into both microphones.`],
      [5, 'Cohost', `The folks in the booth are giving you a thumbs up for that one right now, too.`],
    ],
    prompts: [
      { id: 'amazing-play', description: `Invent one unbelievable play for the game in “{#headline}”.\n\nFinish “I've never seen anything like ___.” Use a noun phrase, like “a bicycle kick from the bench”.` },
      { id: 'commentator-years', description: `Pick a number, any number. Give just the number, without a unit.` },
      { id: 'memorable-call-out', description: `The big play was “{!amazing-play}”. Write one short line the commentator shouts as it happens. The script supplies quotation marks.` },
      { id: 'signature-catchphrase', description: `Write a short, jubilant thing someone might shout when everything goes their way. The script supplies quotation marks.` },
      { id: 'disaster-catchphrase', description: `Write a short, memorable thing someone might blurt out when everything goes sideways. The script supplies quotation marks.` },
    ],
  },
  {
    tag: segmentTags.segment,
    id: 'sportscaster-1',
    name: 'Breaking News from the Field',
    topic: 'sports',
    lines: [
      { speaker: 'Host', content: `{@sportscaster} {@sportscaster-lastname} is down on the field. What's it like down there?` },
      { speaker: 'sportscaster', content: `The energy down here is {!energy-description}. The players are {!player-state}.` },
      { speaker: 'Cohost', content: `What's the latest from the teams?` },
      { speaker: 'sportscaster', content: `I just got word that {!breaking-sports-news}.` },
      { speaker: 'Host', content: `Do we have any numbers on that yet?` },
      { speaker: 'sportscaster', content: `We have two numbers so far. We're looking at {!fake-statistic-1} and {!fake-statistic-2}.` },
      { speaker: 'Cohost', content: `Has anything like this happened before?` },
      { speaker: 'sportscaster', content: `The last time we saw numbers like these was {!historical-comparison}.` },
      { speaker: 'Host', content: `We'll have somebody look that up. Thanks, {@sportscaster}.` },
    ],
    additionalDialogue: [
      [1, 'sportscaster', `The grounds crew have stopped what they're doing. One of them tried asking me for an update, and I asked if they'd heard anything first.`],
      [5, 'Cohost', `Our stats person is holding up a calculator. That's probably an invitation to continue.`],
    ],
    prompts: [
      { id: 'energy-description', description: `Give the sportscaster a vivid adjective or short description for the mood on the field.\n\nFinish “The energy down here is ___.”` },
      { id: 'player-state', description: `What's an odd thing the players are all doing right now? Finish “The players are ___.” Use an action ending in -ing.` },
      { id: 'breaking-sports-news', description: `Invent a late-breaking update for the game in “{#headline}”.\n\nFinish “I just got word that ___.”` },
      { id: 'fake-statistic-1', description: `The update is “{!breaking-sports-news}”. Give the sportscaster one absurd stat that helps explain it. Include what the number measures, like “36 overturned coin tosses”.` },
      { id: 'fake-statistic-2', description: `The first stat is “{!fake-statistic-1}”. Give the sportscaster a second, even stranger number from the same game. Include what it measures.` },
      { id: 'historical-comparison', description: `Name a time or occasion that sounds ridiculous as a historical reference.\n\nFinish “The last time we saw numbers like these was ___.”` },
    ],
  },
  {
    tag: segmentTags.segment,
    id: 'athlete-1',
    name: 'An Athlete’s Training Ritual',
    topic: 'sports',
    lines: [
      { speaker: 'Host', content: `{@athlete} {@athlete-lastname}, take us through a day of training. What does it look like for you?` },
      { speaker: 'athlete', content: `Every morning I {!morning-routine}.` },
      { speaker: 'Cohost', content: `And what are you eating to keep that up?` },
      { speaker: 'athlete', content: `I eat nothing but {!weird-diet}. That gives me {!diet-benefit}.` },
      { speaker: 'Host', content: `Is there one thing you'd credit for your success?` },
      { speaker: 'athlete', content: `The secret is {!success-secret}. My coach always says “{!coach-quote}”` },
      { speaker: 'Cohost', content: `What about right before the game? Any rituals?` },
      { speaker: 'athlete', content: `Before every game, I have to {!pre-game-ritual}. It's worked for {!ritual-duration}.` },
      { speaker: 'Cohost', content: `We'll let you get back to your routine.` },
    ],
    additionalDialogue: [
      [1, 'athlete', `My neighbor asked if I could do it a little later in the day. I invited them over to try it for themselves.`],
      [3, 'Cohost', `Our producer put out a plate for you backstage. I think we may need to make a quick swap.`],
    ],
    prompts: [
      { id: 'morning-routine', description: `Give an athlete one very specific thing they do as part of their training.\n\nFinish “Every morning I ___.” Start with a present-tense verb.` },
      { id: 'weird-diet', description: `Name a food someone would get sick of fast if it were all they ate.\n\nFinish “I eat nothing but ___.”` },
      { id: 'diet-benefit', description: `Give the athlete an absurd advantage they think they get from their diet.\n\nFinish “I eat nothing but {!weird-diet}. That gives me ___.”` },
      { id: 'success-secret', description: `Give the athlete an unusual secret to success.\n\nFinish “The secret is ___.” Use a noun or an action ending in -ing.` },
      { id: 'coach-quote', description: `The athlete's secret is “{!success-secret}”. Give their coach a motivational line that explains a lot about how they came up with that. The script supplies quotation marks.` },
      { id: 'pre-game-ritual', description: `Give the athlete a harmless, oddly precise ritual.\n\nFinish “Before every game, I have to ___.” Start with a verb.` },
      { id: 'ritual-duration', description: `Give any length of time, including the unit. For example, “eight seconds” or “a hundred years”.` },
    ],
  },

  // ----------------- MORE POLITICS -------------------------
  {
    tag: segmentTags.segment,
    id: 'voter-1',
    name: 'An Undecided Voter’s Advice',
    topic: 'politics',
    lines: [
      { speaker: 'Host', content: `We wanted to know what this looks like to voters. {@voter}, have you ever seen anything like tonight?` },
      { speaker: 'voter', content: `I've been voting for {!voting-duration}, and this is a first for me.` },
      { speaker: 'Cohost', content: `What's the issue you wish people were talking about?` },
      { speaker: 'voter', content: `{!top-issue}. I bring it up every chance I get.` },
      { speaker: 'Host', content: `Where do you go for your political news?` },
      { speaker: 'voter', content: `I get all my news from {!news-source}. They haven't steered me wrong yet.` },
      { speaker: 'Cohost', content: `What would you tell someone who hasn't made up their mind yet?` },
      { speaker: 'voter', content: `{!voting-advice}` },
      { speaker: 'Host', content: `And if any of the candidates are watching?` },
      { speaker: 'voter', content: `Then I hope they're listening. {!message-to-politicians}` },
    ],
    additionalDialogue: [
      [1, 'voter', `I was halfway to the door when I heard the news. I went back for my glasses so I could be sure I'd read it right.`],
      [5, 'Cohost', `Everyone at this desk gets a different version of the news sent to their phone. Maybe we should all subscribe to yours.`],
    ],
    prompts: [
      { id: 'voting-duration', description: `Give any length of time, including the unit. For example, “three days” or “forty years”.` },
      { id: 'top-issue', description: `Name an issue a voter following “{#headline}” might care about way more than anyone else. Give just the issue, like “more shade at bus stops”.` },
      { id: 'news-source', description: `Name an unlikely source for reliable political news.\n\nFinish “I get all my news from ___.”` },
      { id: 'voting-advice', description: `This voter's main issue is “{!top-issue}”. Give them one sentence of oddly specific advice for someone who hasn't decided how to vote.` },
      { id: 'message-to-politicians', description: `Write one short thing you'd say if you knew a politician was listening. Address them directly.` },
    ],
  },
  {
    tag: segmentTags.segment,
    id: 'pundit-1',
    name: 'The Pundit’s Big Prediction',
    topic: 'politics',
    lines: [
      { speaker: 'Host', content: `{@pundit} {@pundit-lastname} says they saw tonight's story coming. How far back are we talking?` },
      { speaker: 'pundit', content: `It's all in my book, “{!book-title}”, which came out {!book-timing}.` },
      { speaker: 'Cohost', content: `What tipped you off?` },
      { speaker: 'pundit', content: `The signs were there. {!political-signs}` },
      { speaker: 'Host', content: `Okay, so what happens next?` },
      { speaker: 'pundit', content: `Within {!prediction-timeframe}, we'll see {!bold-prediction}.` },
      { speaker: 'Cohost', content: `How often are you right about these things?` },
      { speaker: 'pundit', content: `My current success rate is {!past-predictions}%.` },
      { speaker: 'Host', content: `And if you're wrong this time?` },
      { speaker: 'pundit', content: `If I'm wrong, I'll {!if-wrong-promise}.` },
      { speaker: 'Cohost', content: `Good. We've got that on tape.` },
    ],
    additionalDialogue: [
      [1, 'pundit', `The publisher wanted to put my face on the cover. I made them leave room for a sticker that says I called it.`],
      [7, 'Cohost', `Could you show us the page in your book where you keep that tally?`],
    ],
    prompts: [
      { id: 'book-title', description: `Invent a title for a book that supposedly predicted “{#headline}”. The script supplies quotation marks.` },
      { id: 'book-timing', description: `Pick a time in the past, like “five minutes ago” or “in 1842”. It should fit “which came out ___.”` },
      { id: 'political-signs', description: `The pundit insists “{#headline}” was predictable. Write one sentence about an ordinary or irrelevant detail they took as a sign it was coming.` },
      { id: 'prediction-timeframe', description: `Give any length of time with the unit, like “eight business days”. It should fit “Within ___, we'll see…”` },
      { id: 'bold-prediction', description: `Make a bold prediction about what will follow “{#headline}” within {!prediction-timeframe}.\n\nFinish “Within {!prediction-timeframe}, we'll see ___.” Name an event or outcome.` },
      { id: 'past-predictions', description: `Pick a number for a percentage. Give just the number. The script adds the percent sign.` },
      { id: 'if-wrong-promise', description: `The pundit predicted “{!bold-prediction}”. What embarrassing promise would they make to prove they're certain? Finish “If I'm wrong, I'll ___.” Start with a verb.` },
    ],
  },
  {
    tag: segmentTags.segment,
    id: 'advisor-1',
    name: 'A Political Adviser’s Crisis Playbook',
    topic: 'politics',
    lines: [
      { speaker: 'Host', content: `{@advisor} {@advisor-lastname} has given political advice to {!advisee-type}. What have you learned from that work?` },
      { speaker: 'advisor', content: `In {!advisor-experience} years of doing this, it's always come down to {!political-strategy}.` },
      { speaker: 'Cohost', content: `So if someone called you for advice about tonight's story, what would you tell them?` },
      { speaker: 'advisor', content: `I'd tell them to {!strategic-advice}.` },
      { speaker: 'Host', content: `Has that sort of approach ever worked for you before?` },
      { speaker: 'advisor', content: `Back in {!past-year}, I helped {!past-client} when they were dealing with {!past-crisis}.` },
      { speaker: 'Cohost', content: `What did you do?` },
      { speaker: 'advisor', content: `We {!past-solution}. Their approval rating went up {!approval-increase}%.` },
      { speaker: 'Host', content: `And what's the lesson you took from that?` },
      { speaker: 'advisor', content: `In politics, {!political-wisdom}.` },
    ],
    additionalDialogue: [
      [1, 'advisor', `People often ask if I have a handbook. I do, but if I handed it out, they'd stop calling and I'd have to find another desk.`],
      [7, 'Cohost', `We've got the old poll and the new one side by side. The pollsters used a brighter shade of blue.`],
    ],
    prompts: [
      { id: 'advisee-type', description: `Give a group of people a political advisor might brag about advising.\n\nFinish “has given political advice to ___.”` },
      { id: 'advisor-experience', description: `Pick a number. Give just the number, without a unit.` },
      { id: 'political-strategy', description: `Give a political advisor one strange thing they swear is the key to their job.\n\nFinish “it's always come down to ___.” Use a noun or an action ending in -ing.` },
      { id: 'strategic-advice', description: `The advisor swears by “{!political-strategy}”. Give them one concrete recommendation for dealing with “{#headline}”.\n\nFinish “I'd tell them to ___.” Start with a verb.` },
      { id: 'past-year', description: `Pick a year. Enter only the year, like “1996”.` },
      { id: 'past-client', description: `Invent a past client for a political advisor.\n\nFinish “I helped ___.” A name and title will do.` },
      { id: 'past-crisis', description: `What was the political advisor's former client, {!past-client}, in trouble over? Finish “when they were dealing with ___.” Give a short name or description of the crisis.` },
      { id: 'past-solution', description: `The advisor's client was dealing with “{!past-crisis}”. Invent a bizarre fix they'd brag about today.\n\nFinish “We ___.” Use the past tense.` },
      { id: 'approval-increase', description: `Pick a number for a percentage increase. Give just the number. The script adds the percent sign.` },
      { id: 'political-wisdom', description: `The advisor says “We {!past-solution}.” Turn that fix into a rule for doing business in politics.\n\nFinish “In politics, ___.”` },
    ],
  },
  {
    tag: segmentTags.segment,
    id: 'lobbyist-1',
    name: 'The Lobbyist’s Proposed Law',
    topic: 'politics',
    lines: [
      { speaker: 'Host', content: `Joining us is {@lobbyist} {@lobbyist-lastname} from {!organization-name}. What stake does your group have in this story?` },
      { speaker: 'lobbyist', content: `It goes right to the heart of our mission to {!organization-mission}.` },
      { speaker: 'Cohost', content: `So what do you want lawmakers to do?` },
      { speaker: 'lobbyist', content: `We're asking them to pass a law that would {!proposed-law}.` },
      { speaker: 'Host', content: `How much influence would you say your group has?` },
      { speaker: 'lobbyist', content: `We're just regular citizens who happen to {!lobbyist-activity}.` },
      { speaker: 'Cohost', content: `Who's taking your meetings these days?` },
      { speaker: 'lobbyist', content: `Next week we're meeting with {!politician-target} to discuss {!meeting-topic}.` },
      { speaker: 'Host', content: `In case they're watching now, what would you like them to hear?` },
      { speaker: 'lobbyist', content: `Remember, {!lobbyist-message}.` },
    ],
    additionalDialogue: [
      [1, 'lobbyist', `We had so many people show up to our first meeting that the library asked us to move to the room with the folding chairs.`],
      [7, 'lobbyist', `I'm bringing a diagram. The last time I tried to explain it out loud, the meeting went straight through lunch.`],
    ],
    prompts: [
      { id: 'organization-name', description: `Invent the name of a group that might send a lobbyist to talk about “{#headline}”. Give its full name, including “the” if it needs it.` },
      { id: 'organization-mission', description: `The group is called “{!organization-name}”. What cause do they take extremely seriously? Finish “our mission to ___.” Start with a verb.` },
      { id: 'proposed-law', description: `The lobbyist's mission is to “{!organization-mission}”. Invent a law they'd propose after “{#headline}”.\n\nFinish “We're asking them to pass a law that would ___.” Start with a verb.` },
      { id: 'lobbyist-activity', description: `Give a lobbyist one suspiciously specific habit they'd insist is normal.\n\nFinish “We're just regular citizens who happen to ___.” Start with a verb.` },
      { id: 'politician-target', description: `Invent a politician. Give their title and name, like “Senator Terry Turnstile”.` },
      { id: 'meeting-topic', description: `The lobbyist wants a law that would “{!proposed-law}”. Name one surprisingly small detail they'd bring up in a meeting about it.\n\nFinish “Next week we're meeting with {!politician-target} to discuss ___.”` },
      { id: 'lobbyist-message', description: `The lobbyist wants to discuss “{!meeting-topic}” with {!politician-target}. Give them one line to deliver publicly before that meeting.\n\nFinish “Remember, ___.”` },
    ],
  },

  // ----------------- MORE CRIME -------------------------
  {
    tag: segmentTags.segment,
    id: 'prosecutor-1',
    name: 'The Prosecutor Presents Evidence',
    topic: 'crime',
    lines: [
      { speaker: 'Host', content: `Prosecutor {@prosecutor} {@prosecutor-lastname} is here with us. What charges are you considering?` },
      { speaker: 'prosecutor', content: `We're looking at {!charge-list}.` },
      { speaker: 'Cohost', content: `What have you got to back that up?` },
      { speaker: 'prosecutor', content: `We have {!evidence-type} that clearly shows {!evidence-claim}.` },
      { speaker: 'Host', content: `Was there anything at the scene itself?` },
      { speaker: 'prosecutor', content: `I can tell you we recovered {!key-evidence}.` },
      { speaker: 'Cohost', content: `When do you expect to be in court?` },
      { speaker: 'prosecutor', content: `Within {!trial-timeline}, if the judge's calendar allows.` },
      { speaker: 'Host', content: `Anything the community should take away from this?` },
      { speaker: 'prosecutor', content: `{!prosecutor-message}` },
    ],
    additionalDialogue: [
      [1, 'Host', `We have the filing here in the studio. Our legal correspondent flagged the second page and asked me to read it twice.`],
      [5, 'prosecutor', `We had to ask for a second evidence bag to get it closed.`],
    ],
    prompts: [
      { id: 'charge-list', description: `Invent one or two oddly specific charges someone could face over “{#headline}”.\n\nFinish “We're looking at ___.”` },
      { id: 'evidence-type', description: `Name one piece of evidence a prosecutor could hold up in court. Make it an object or record.\n\nFinish “We have ___ that clearly shows…”` },
      { id: 'evidence-claim', description: `The prosecutor is considering “{!charge-list}” and has “{!evidence-type}” as evidence. What do they insist it proves? Finish “We have {!evidence-type} that clearly shows ___.”` },
      { id: 'key-evidence', description: `Name something oddly specific the prosecutor could say was found at the scene of “{#headline}”.\n\nFinish “I can tell you we recovered ___.”` },
      { id: 'trial-timeline', description: `Give any length of time, including the unit. For example, “forty-five seconds” or “six months”.` },
      { id: 'prosecutor-message', description: `The prosecutor says investigators recovered “{!key-evidence}”. Give them one stern sentence warning the public against a repeat of “{#headline}”.` },
    ],
  },
  {
    tag: segmentTags.segment,
    id: 'defense-1',
    name: 'The Defense Presents an Alibi',
    topic: 'crime',
    lines: [
      { speaker: 'Host', content: `Now to defense attorney {@defense} {@defense-lastname}. What's your client's side of the story?` },
      { speaker: 'defense', content: `My client is {!innocence-claim}, {@host}. What actually happened is {!alternative-theory}.` },
      { speaker: 'Cohost', content: `How do you explain the evidence?` },
      { speaker: 'defense', content: `That evidence is {!evidence-dismissal}. A proper investigation would show {!counter-evidence}.` },
      { speaker: 'Host', content: `Where was your client when it happened?` },
      { speaker: 'defense', content: `My client was {!alibi-claim} with {!alibi-witness}.` },
      { speaker: 'Cohost', content: `And what's the argument you're going to make at trial?` },
      { speaker: 'defense', content: `We're going to prove that {!defense-strategy}.` },
      { speaker: 'Host', content: `One last thing for the folks watching at home?` },
      { speaker: 'defense', content: `Just remember, {!legal-principle}.` },
    ],
    additionalDialogue: [
      [1, 'Host', `We've heard a few accounts tonight. Your office sent over a timeline with a different start time, so we've put that up on the screen.`],
      [5, 'defense', `We asked them to write everything down that same night before speaking to anyone else.`],
    ],
    prompts: [
      { id: 'innocence-claim', description: `Give the defense attorney a flattering description of their client.\n\nFinish “My client is ___, {@host}.” Use an adjective or noun phrase.` },
      { id: 'alternative-theory', description: `Come up with the defense's alternative explanation for “{#headline}”.\n\nFinish “What actually happened is ___.” Try starting with “that”.` },
      { id: 'evidence-dismissal', description: `Give the defense a quick way to dismiss the evidence in “{#headline}”.\n\nFinish “That evidence is ___.” Use an adjective or noun phrase.` },
      { id: 'counter-evidence', description: `The defense's version of the story is “{!alternative-theory}”. Invent something an investigator could find that would back it up.\n\nFinish “A proper investigation would show ___.”` },
      { id: 'alibi-claim', description: `Give the client something oddly specific they were supposedly doing when “{#headline}” happened.\n\nFinish “My client was ___.” Use an action ending in -ing.` },
      { id: 'alibi-witness', description: `The client says they were “{!alibi-claim}”. Who would be the funniest person to vouch for that? Finish “My client was {!alibi-claim} with ___.”` },
      { id: 'defense-strategy', description: `How could a defense attorney turn the alibi “My client was {!alibi-claim} with {!alibi-witness}” into an argument that they're innocent? Finish “We're going to prove that ___.”` },
      { id: 'legal-principle', description: `Invent a legal principle someone could deliver with absolute conviction.\n\nFinish “Just remember, ___.”` },
    ],
  },
];

const whoseMom: PromptObject = {
  id: 'whose-mom',
  description: "Whose mom is calling?",
  type: 'player',
};

const expandedSegments: Segment[] = drafts.map(({ additionalDialogue, ...segment }) => {
  const hasMother = segment.lines.some(({ speaker }) => speaker === 'mother');
  const usePlayerChoice = (text: string) => text.replace(/\{#mother-of\}/g, '{!whose-mom}');
  const lines = segment.lines.flatMap((line, index) => [
    line,
    ...additionalDialogue
      .filter(([afterTurn]) => afterTurn === index)
      .map(([, speaker, content]) => ({ speaker, content })),
  ]);

  return {
    ...segment,
    id: `${segment.id}-v2`,
    lines: hasMother
      ? lines.map(line => ({ ...line, content: usePlayerChoice(line.content) }))
      : lines,
    prompts: hasMother
      ? [whoseMom, ...segment.prompts.map(prompt => ({
        ...prompt,
        description: prompt.id === 'mother-greeting'
          ? 'Write a short greeting from a parent who thinks they are on a private call.'
          : usePlayerChoice(prompt.description ?? ''),
      }))]
      : segment.prompts,
  };
});

const weatherSegments: Segment[] = [
  {
    tag: segmentTags.segment,
    id: 'weather-forecast',
    name: 'The Five-Day Forecast',
    topic: 'weather',
    lines: [
      { speaker: 'Host', content: `Let's bring in meteorologist {@meteorologist} {@meteorologist-lastname}. I think your weather map is trying to tell us something.` },
      { speaker: 'meteorologist', content: `If you look just west of downtown, you'll see {!weather-map-symbol}. That's new. I had to draw it myself.` },
      { speaker: 'Cohost', content: `Is that in the official forecast now?` },
      { speaker: 'meteorologist', content: `It will be as soon as they send me a matching magnet. In the meantime, here's what to expect this afternoon.` },
      { speaker: 'meteorologist', content: `{!weather-afternoon-forecast}` },
      { speaker: 'Host', content: `People are getting ready to leave work. What's the one thing they should do?` },
      { speaker: 'meteorologist', content: `{!weather-forecast-advice}` },
      { speaker: 'Cohost', content: `That's one day down. We'll have the other four as soon as we get the magnets off the break room fridge.` },
    ],
    prompts: [
      { id: 'weather-map-symbol', description: `Invent an odd symbol for a weather map about “{#headline}”. Finish “Just west of downtown, you'll see ___.”` },
      { id: 'weather-afternoon-forecast', description: `Give a one-sentence afternoon forecast that takes “{#headline}” one step further. Say what will happen and where.` },
      { id: 'weather-forecast-advice', description: `The afternoon forecast says “{!weather-afternoon-forecast}” Give commuters one surprisingly specific instruction.` },
    ],
  },
  {
    tag: segmentTags.segment,
    id: 'weather-storm-chase',
    name: 'Live from the Storm Chase',
    topic: 'weather',
    lines: [
      { speaker: 'Cohost', content: `We sent storm chaser {@stormchaser} {@stormchaser-lastname} to get a closer look at “{#headline}”. Where did you end up?` },
      { speaker: 'stormchaser', content: `I'm reporting live from {!weather-chase-location}. They asked me to keep the door shut behind me.` },
      { speaker: 'Host', content: `What's happening out there?` },
      { speaker: 'stormchaser', content: `About thirty seconds ago I saw {!weather-chase-sighting}. Our camera operator is still trying to get a shot of it.` },
      { speaker: 'Cohost', content: `How are you keeping the camera dry?` },
      { speaker: 'stormchaser', content: `With {!weather-chase-equipment}. I paid for it myself, so if anyone finds the receipt, please keep it dry.` },
      { speaker: 'Host', content: `We've got time for one last update before we lose your signal.` },
      { speaker: 'stormchaser', content: `{!weather-chase-signoff}` },
    ],
    prompts: [
      { id: 'weather-chase-location', description: `Name a place a storm chaser could get stuck while covering “{#headline}”. Finish “I'm reporting live from ___.”` },
      { id: 'weather-chase-sighting', description: `What odd sight might a storm chaser spot while covering “{#headline}”? Finish “About thirty seconds ago I saw ___.”` },
      { id: 'weather-chase-equipment', description: `Name a makeshift piece of gear a storm chaser is using to protect a TV camera. Finish “With ___.”` },
      { id: 'weather-chase-signoff', description: `Write the storm chaser's urgent final update from “{!weather-chase-location}”. Give them one short line to say before the signal cuts.` },
    ],
  },
];

// Rooms created without a script snapshot still look up their original IDs.
export const legacySegments: Segment[] = [
  ...drafts.map(({ additionalDialogue, ...segment }) => segment),
  ...expandedSegments, hostOpinionOpening, ...weatherSegments, ...legacyAwardsShowSegments,
];
